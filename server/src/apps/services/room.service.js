import { Room } from '../models/Room.js';
import { User } from '../models/User.js';
import { Message } from '../models/Message.js';
import { ApiError } from '../lib/ApiError.js';
import { logger } from '../lib/logger.js';
import { onlineUsers } from '../sockets/chatSocket.js';

const MAX_PARTICIPANTS = 4;
const SYSTEM_USER_ID = '000000000000000000000000';

const ROLE_PERMISSIONS = {
  Staff: ['Tenant', 'Host', 'Manager'],
  Host: ['Tenant', 'Staff', 'Manager'],
  Manager: ['Tenant', 'Host', 'Staff'],
  Tenant: [],
};

const findAvailableStaff = async (branchId) => {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);

  const query = {
    role: 'Staff',
    status: 'available',
    workday: { $gte: startOfDay, $lte: endOfDay },
    ...(branchId && { branchId }), // ✅ filter theo branch nếu có
  };

  const staff = await User.find(query).lean();
  return staff[0] || null;
};

const findExistingRoom = async (participantIds) => {
  return Room.findOne({
    status: { $ne: 'closed' },
    $and: participantIds.map((id) => ({
      participants: { $elemMatch: { userId: id } },
    })),
    $expr: { $eq: [{ $size: '$participants' }, participantIds.length] },
  }).lean();
};

const createSystemMessage = async (roomCode, content) => {
  return Message.create({
    roomCode,
    senderId: SYSTEM_USER_ID,
    content,
    type: 'system',
  });
};

export const createRoomService = async ({ participants, user, io, branchId, avatarMap }) => {
  const { role, userId } = user;

  let newParticipants = [];
  let systemMessage = '';
  let assignedStaff = null;

  switch (role) {
    case 'Tenant': {
      // ✅ Tenant chỉ được có 1 room active tại 1 thời điểm
      const existingTenantRoom = await Room.findOne({
        status: { $in: ['waiting', 'active'] },
        'participants.userId': userId,
        'participants.role': 'Tenant',
      }).lean();

      if (existingTenantRoom) {
        const lastMsg = await Message.findOne({ roomCode: existingTenantRoom.roomCode })
          .sort({ createdAt: -1 })
          .lean();

        logger.info('Existing tenant room returned', {
          roomCode: existingTenantRoom.roomCode,
          userId,
        });

        return {
          room: existingTenantRoom,
          initialMessage: lastMsg,
          isExisting: true,
          message: 'You already have an active room',
        };
      }

      newParticipants.push({
        userId,
        name: user.name || user.username || 'Unknown',
        role: 'Tenant',
        isGuest: user.isGuest || false,
      });

      assignedStaff = await findAvailableStaff(branchId);

      if (assignedStaff) {
        logger.info('Staff assigned to room', {
          staffId: assignedStaff._id,
          staffName: assignedStaff.name,
        });
        newParticipants.push({
          userId: assignedStaff._id.toString(),
          name: assignedStaff.name,
          role: 'Staff',
        });
        systemMessage = `Room created and staff (${assignedStaff.name}) assigned successfully`;
      } else {
        systemMessage = 'Room created, waiting for available staff';
      }
      break;
    }

    case 'Staff':
    case 'Manager':
    case 'Host': {
      const allowedRoles = ROLE_PERMISSIONS[role];

      const invitedUsers = await User.find({
        _id: { $in: participants },
        role: { $in: allowedRoles },
      }).lean();

      if (!invitedUsers.length) throw ApiError.invalidParticipants();

      invitedUsers.forEach((u) => {
        newParticipants.push({
          userId: u._id.toString(),
          name: u.name || u.username || 'Unknown',
          role: u.role,
          avatar: avatarMap[u._id.toString()] || null,
        });
      });

      newParticipants.push({
        userId,
        name: user.name || user.username || 'Unknown',
        role,
        isGuest: user.isGuest || false,
        avatar: avatarMap[userId] || null,
      });

      const names = invitedUsers.map((u) => u.name || u.username || 'Unknown').join(', ');
      systemMessage = `Room created with ${invitedUsers.length} participant(s) added with ${names}.`;
      break;
    }

    default:
      throw ApiError.unsupportedRole(role);
  }

  if (!newParticipants.length) throw ApiError.invalidParticipants();
  if (newParticipants.length > MAX_PARTICIPANTS) throw ApiError.roomFull();

  const participantIds = newParticipants.map((p) => p.userId);
  const existingRoom = await findExistingRoom(participantIds);

  if (existingRoom) {
    const lastMsg = await Message.findOne({ roomCode: existingRoom.roomCode })
      .sort({ createdAt: -1 })
      .lean();

    logger.info('Duplicate room found, returning existing', {
      roomCode: existingRoom.roomCode,
    });

    return {
      room: existingRoom,
      initialMessage: lastMsg,
      isExisting: true,
      message: 'Room already exists',
    };
  }

  const roomCode = `ROOM-${Date.now()}`;
  const room = await Room.create({
    roomCode,
    participants: newParticipants,
    createdBy: userId,
    status: role === 'Tenant' && !assignedStaff ? 'waiting' : 'active',
    branchId: branchId || null,
  });

  logger.info('Room created successfully', {
    roomCode,
    createdBy: userId,
    status: room.status,
    participantCount: newParticipants.length,
  });

  if (assignedStaff) {
    await User.updateOne({ _id: assignedStaff._id }, { $set: { status: 'busy' } });
  }

  const initialMessage = await createSystemMessage(roomCode, systemMessage);

  await Room.updateOne(
    { roomCode },
    {
      $set: {
        lastMessage: {
          content: systemMessage,
          senderId: SYSTEM_USER_ID,
          type: 'text',
          sentAt: new Date(),
        },
      },
    },
  );

  // ✅ Notify tất cả Staff online nếu Tenant tạo room waiting
  if (role === 'Tenant' && !assignedStaff && io) {
    // Emit đến tất cả Staff online
    for (const [staffUserId, socketIds] of onlineUsers) {
      const staffUser = await User.findOne({ _id: staffUserId, role: 'Staff' }).lean();
      if (staffUser) {
        io.to(`user:${staffUserId}`).emit('new_room_request', {
          roomCode,
          tenant: {
            userId,
            name: user.name,
            isGuest: user.isGuest || false,
          },
          createdAt: room.createdAt,
        });
      }
    }
  }

  return {
    room: room.toObject(),
    initialMessage: initialMessage.toObject(),
    isExisting: false,
    message: systemMessage,
  };
};

export const getUserConversationsService = async ({ userId, role, filter = 'active' }) => {
  if (!['Host', 'Staff', 'Tenant', 'Manager'].includes(role)) {
    throw ApiError.forbidden('Invalid user role');
  }

  // ← filter theo tab
  const participantFilter =
    filter === 'archived'
      ? { userId, isLeave: { $ne: true }, isArchived: true, isDeleted: { $ne: true } }
      : { userId, isLeave: { $ne: true }, isArchived: { $ne: true }, isDeleted: { $ne: true } };

  const query = { participants: { $elemMatch: participantFilter } };
  const rooms = await Room.find(query).sort({ updatedAt: -1 }).lean();
  logger.debug('Conversations fetched', {
    userId,
    totalRooms: rooms.length,
    filter,
  });

  if (!rooms.length) return { conversations: [], total: 0, totalUnseen: 0 };

  const roomCodes = rooms.map((r) => r.roomCode);

  const messageStats = await Message.aggregate([
    { $match: { roomCode: { $in: roomCodes } } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$roomCode',
        lastMessage: { $first: '$$ROOT' },
        unseenCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $ne: ['$senderId', userId] },
                  { $not: [{ $in: [userId, '$seenBy.userId'] }] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);

  const statsMap = new Map(messageStats.map((s) => [s._id, s]));

  const conversations = rooms.map((room) => {
    const stats = statsMap.get(room.roomCode) || { lastMessage: null, unseenCount: 0 };
    const participantCount = room.participants.filter((p) => !p.isLeave).length;

    let chatType = 'unknown';
    if (participantCount === 1) chatType = 'waiting';
    else if (participantCount === 2) chatType = '1-1';
    else chatType = 'group';

    const lastMsg = stats.lastMessage;

    return {
      roomCode: room.roomCode,
      chatType,
      status: room.status || 'active',
      participantCount,
      participants: room.participants,
      lastMessage: lastMsg
        ? {
            messageId: lastMsg._id,
            content: lastMsg.content,
            contentPreview:
              lastMsg.content?.length > 100
                ? lastMsg.content.substring(0, 97) + '...'
                : lastMsg.content,
            type: lastMsg.type || 'text',
            senderId: lastMsg.senderId,
            timestamp: lastMsg.createdAt,
            isSeen: lastMsg.isSeen || false,
          }
        : null,
      unseenCount: stats.unseenCount,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
    };
  });

  conversations.sort((a, b) => {
    const timeA = a.lastMessage?.timestamp ? new Date(a.lastMessage.timestamp).getTime() : 0;
    const timeB = b.lastMessage?.timestamp ? new Date(b.lastMessage.timestamp).getTime() : 0;
    return timeB - timeA;
  });

  return {
    conversations,
    total: conversations.length,
    totalUnseen: conversations.reduce((sum, c) => sum + c.unseenCount, 0),
  };
};

export const getRoomInfoService = async ({ roomCode, userId, role }) => {
  const room = await Room.findOne({ roomCode }).lean();
  if (!room) throw ApiError.roomNotFound();

  const isParticipant = room.participants.some((p) => p.userId === userId);
  if (!isParticipant && role !== 'Host') {
    logger.warn('Room access denied', { roomCode, userId, role });
    throw ApiError.accessDenied();
  }
  const roles = room.participants.map((p) => p.role);
  const participantCount = room.participants.length;

  let chatType = 'unknown';
  if (participantCount === 1) chatType = 'waiting';
  else if (participantCount === 2) chatType = '1-1';
  else chatType = 'group';

  return {
    roomCode: room.roomCode,
    chatType,
    status: room.status,
    participantCount,
    maxParticipants: MAX_PARTICIPANTS,
    isFull: participantCount >= MAX_PARTICIPANTS,
    hasHost: roles.includes('Host'),
    hasStaff: roles.includes('Staff'),
    hasTenant: roles.includes('User'),
    hasManager: roles.includes('Manager'),
    participants: room.participants.map((p) => ({
      userId: p.userId,
      name: p.name,
      role: p.role,
      isGuest: p.isGuest,
    })),
    createdBy: room.createdBy,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };
};

export const countUnseenService = async ({ userId }) => {
  const rooms = await Room.find({ 'participants.userId': userId }, { roomCode: 1 }).lean();
  const roomCodes = rooms.map((r) => r.roomCode);

  if (!roomCodes.length) return 0;

  const total = await Message.countDocuments({
    roomCode: { $in: roomCodes },
    senderId: { $ne: userId },
    'seenBy.userId': { $nin: [userId] },
  });
  logger.info('Unseen messages counted', { userId, totalUnseen: total });
  return total;
};

export const getWaitingRoomsService = async ({ branchIds = [] }) => {
  const query = {
    status: 'waiting',
    ...(branchIds.length && { branchId: { $in: branchIds } }),
  };
  const rooms = await Room.find(query).sort({ createdAt: -1 }).lean();

  return rooms.map((room) => ({
    roomCode: room.roomCode,
    status: room.status,
    participants: room.participants,
    createdAt: room.createdAt,
  }));
};

export const acceptRoomService = async ({ roomCode, user }) => {
  const { userId, role, name } = user;

  if (role !== 'Staff') throw ApiError.staffOnly();

  const room = await Room.findOne({ roomCode, status: 'waiting' });
  if (!room) throw ApiError.roomAlreadyAccepted();

  const staffInRoom = room.participants.some((p) => p.role === 'Staff');
  if (staffInRoom) throw ApiError.staffAlreadyAssigned();

  await Room.updateOne(
    { roomCode },
    {
      $push: {
        participants: { userId, name, role: 'Staff', isGuest: false, isLeave: false },
      },
      $set: { status: 'active' },
    },
  );

  await User.updateOne({ _id: userId }, { $set: { status: 'busy' } });

  logger.info('Room accepted by staff', {
    roomCode,
    staffId: userId,
    staffName: name,
  });

  return Room.findOne({ roomCode }).lean();
};

export const inviteParticipantService = async ({ roomCode, participantIds, user }) => {
  const { role, userId } = user;

  const room = await Room.findOne({ roomCode });
  if (!room) throw ApiError.roomNotFound();

  const isParticipant = room.participants.some((p) => p.userId === userId);
  if (!isParticipant) throw ApiError.accessDenied();

  // Staff chỉ mời Manager, Manager chỉ mời Host
  const allowedRoles = role === 'Staff' ? ['Manager'] : role === 'Manager' ? ['Host'] : [];
  if (!allowedRoles.length) throw ApiError.accessDenied();

  const activeCount = room.participants.filter((p) => !p.isLeave).length;
  if (activeCount + participantIds.length > MAX_PARTICIPANTS) throw ApiError.roomFull();

  const invitedUsers = await User.find({
    _id: { $in: participantIds },
    role: { $in: allowedRoles },
  }).lean();

  if (!invitedUsers.length) throw ApiError.invalidParticipants();

  for (const u of invitedUsers) {
    const alreadyIn = room.participants.some((p) => p.userId === u._id.toString());
    if (alreadyIn) {
      await Room.updateOne(
        { roomCode, 'participants.userId': u._id.toString() },
        { $set: { 'participants.$.isLeave': false } },
      );
    } else {
      await Room.updateOne(
        { roomCode },
        {
          $push: {
            participants: {
              userId: u._id.toString(),
              name: u.name || u.username || 'Unknown',
              role: u.role,
              isGuest: false,
              isLeave: false,
            },
          },
        },
      );
    }
  }

  const inviterName = user.name || user.username || 'Unknown';
  const createdSystemMessages = [];

  for (const u of invitedUsers) {
    const inviteeName = u.name || u.username || 'Unknown';
    const sysMsg = await Message.create({
      roomCode,
      senderId: SYSTEM_USER_ID,
      content: `${inviterName} đã thêm ${inviteeName} vào đoạn chat`,
      type: 'system',
    });
    createdSystemMessages.push(sysMsg.toObject());
  }

  const updatedRoom = await Room.findOne({ roomCode }).lean();
  return { room: updatedRoom, systemMessages: createdSystemMessages };
};

export const softDeleteRoomService = async ({ roomCode, userId }) => {
  const room = await Room.findOne({ roomCode }).lean();
  if (!room) throw ApiError.roomNotFound();

  const isParticipant = room.participants.some((p) => p.userId === userId);
  if (!isParticipant) throw ApiError.accessDenied();

  await Room.updateOne(
    { roomCode, 'participants.userId': userId },
    { $set: { 'participants.$.isDeleted': true } },
  );

  return { success: true };
};

export const archiveRoomService = async ({ roomCode, userId }) => {
  const room = await Room.findOne({ roomCode }).lean();
  if (!room) throw ApiError.roomNotFound();

  const isParticipant = room.participants.some((p) => p.userId === userId);
  if (!isParticipant) throw ApiError.accessDenied();

  await Room.updateOne(
    { roomCode, 'participants.userId': userId },
    { $set: { 'participants.$.isArchived': true } },
  );

  return { success: true };
};

export const unarchiveRoomService = async ({ roomCode, userId }) => {
  const room = await Room.findOne({ roomCode }).lean();
  if (!room) throw ApiError.roomNotFound();

  await Room.updateOne(
    { roomCode, 'participants.userId': userId },
    { $set: { 'participants.$.isArchived': false } },
  );
  return { success: true };
};

export const restoreDeletedRoomService = async ({ roomCode, userId }) => {
  const room = await Room.findOne({ roomCode }).lean();
  if (!room) throw ApiError.roomNotFound();

  await Room.updateOne(
    { roomCode, 'participants.userId': userId },
    { $set: { 'participants.$.isDeleted': false } },
  );
  return { success: true };
};
