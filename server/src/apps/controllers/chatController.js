import { Room } from '../models/Room.js';
import { User } from '../models/User.js';
import { Message } from '../models/Message.js';
import { checkRoomAccess } from '../lib/roomAccess.js';
import { asyncHandler, AppError } from '../middlewares/errorHandler.js';
import { logger } from '../lib/logger.js';

/**
 * POST /api/chat/room
 * Tạo room mới
 */
export const createRoom = asyncHandler(async (req, res) => {
  const { participants = [] } = req.body || {};
  const { user } = req;
  const { role, userId } = user;
  let invitedUsers = [];

  if (!user) {
    throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');
  }

  logger.info('Create room request', {
    userId: user?.userId,
    username: user?.name,
    role: user?.role,
    participantsCount: participants.length,
  });

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);

  let newParticipants = [];
  let message = '';

  const availableStaff = await User.find({
    role: 'Staff',
    status: 'available',
    workday: { $gte: startOfDay, $lte: endOfDay },
  });

  const assignedStaff = availableStaff.length > 0 ? availableStaff[0] : null;
  if (assignedStaff) {
    logger.info('Staff assigned to room', {
      staffId: assignedStaff._id,
      staffName: assignedStaff.name,
    });
  }

  switch (role) {
    case 'User':
      newParticipants.push({
        userId: user.userId,
        username: user.name,
        role: user.role,
        isGuest: user.isGuest,
      });
      if (assignedStaff) {
        newParticipants.push({
          userId: assignedStaff._id,
          username: assignedStaff.username,
          role: 'Staff',
        });
        message = `Room created and staff (${assignedStaff.name}) assigned successfully`;
      } else {
        message = 'Room created, waiting for available staff';
      }
      break;

    case 'Staff':
    case 'Manager':
    case 'Host': {
      invitedUsers = await User.find({
        _id: { $in: participants },
        role:
          role === 'Staff'
            ? { $in: ['User', 'Host', 'Manager'] }
            : role === 'Host'
              ? { $in: ['User', 'Staff', 'Manager'] }
              : { $in: ['User', 'Host', 'Staff'] },
      });

      if (!invitedUsers.length) {
        throw new AppError('No valid user to add to the room', 400, 'INVALID_PARTICIPANTS');
      }

      invitedUsers.forEach((u) => {
        newParticipants.push({
          userId: u._id,
          username: u.username,
          role: u.role,
        });
      });

      newParticipants.push({
        userId,
        username: user.name,
        role: user.role,
        isGuest: user.isGuest,
      });

      message = `Room created with ${invitedUsers.length} participant(s) added.`;
      break;
    }

    default:
      throw new AppError('Unsupported role for creating room', 400, 'UNSUPPORTED_ROLE');
  }

  if (newParticipants.length === 0) {
    throw new AppError(
      'Invalid request or unsupported role for creating room',
      400,
      'INVALID_REQUEST',
    );
  }

  if (newParticipants.length > 4) {
    throw new AppError('Room cannot have more than 4 participants', 400, 'ROOM_FULL');
  }

  const roomCode = `ROOM-${Date.now()}`;
  const room = await Room.create({
    roomCode,
    participants: newParticipants,
    createdBy: userId || newParticipants[0].userId,
    status: assignedStaff ? 'active' : 'waiting',
  });

  logger.info('Room created successfully', {
    roomCode,
    createdBy: userId,
    status: assignedStaff ? 'active' : 'waiting',
    participants: newParticipants.map(p => ({
      userId: p.userId,
      role: p.role,
    })),
  });

  const SYSTEM_USER_ID = '000000000000000000000000';

  if (assignedStaff) {
    await User.updateOne({ _id: assignedStaff._id }, { status: 'busy' });
  }

  const responseData = { room };
  await Message.create({
    roomCode,
    senderId: SYSTEM_USER_ID,
    content: message,
    type: 'text',
  });

  logger.debug('System message created for room', {
    roomCode,
    content: message,
  });

  room.lastMessage = message;
  await room.save();

  return res.status(201).json({
    success: true,
    message,
    data: responseData,
  });
});

/**
 * GET /api/chat/room/:roomId
 * Lấy thông tin chi tiết của room
 */
export const getRoomInfo = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const user = req.user;

  if (!roomId) {
    throw new AppError('roomId is required', 400, 'MISSING_ROOM_ID');
  }

  logger.info('Get room info request', {
    roomCode: roomId,
    requesterId: user?.userId,
    role: user?.role,
  });

  const room = await Room.findOne({ roomCode: roomId });

  if (!room) {
    throw new AppError('Room not found', 404, 'ROOM_NOT_FOUND');
  }

  const hasAccess = checkRoomAccess(roomId, user);

  if (!hasAccess) {
    logger.warn('Room access denied', {
      roomCode: roomId,
      userId: user.userId,
      role: user.role,
    });
    throw new AppError('You do not have access to this room', 403, 'ACCESS_DENIED');
  }


  const participantCount = room.participants.length;
  const roles = room.participants.map((p) => p.role);

  const hasHost = roles.includes('host');
  const hasStaff = roles.includes('staff');
  const hasTenant = roles.includes('tenant');

  let chatType = 'unknown';
  let status = 'active';

  if (participantCount === 1 && hasTenant) {
    chatType = 'waiting';
    status = 'waiting_for_staff';
  } else if (participantCount === 2 && hasTenant && hasStaff) {
    chatType = '1-1';
    status = 'active';
  } else if (participantCount === 3 && hasTenant && hasStaff && hasHost) {
    chatType = 'group';
    status = 'host_supporting';
  } else if (participantCount === 2 && hasHost) {
    chatType = '1-1-with-host';
  } else {
    chatType = 'custom';
  }

  const createdByData = room.createdBy
    ? {
      userId: room.createdBy._id,
      name: room.createdBy.name,
      role: room.createdBy.role,
    }
    : null;

  const participantsData = room.participants.map((p) => ({
    userId: p.userId,
    username: p.username,
    role: p.role,
    avatar: p.userId.avatar || null,
  }));

  logger.debug('Room info retrieved', {
    roomCode: room.roomCode,
    participantCount,
    chatType,
    status,
  });

  return res.status(200).json({
    success: true,
    data: {
      roomCode: room.roomCode,
      chatType,
      status,
      participantCount,
      maxParticipants: 3,
      isFull: participantCount >= 3,
      hasHost,
      hasStaff,
      hasTenant,
      participants: participantsData,
      createdBy: createdByData,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
    },
  });
});

/**
 * GET /api/chat/conversations/:userId
 * Lấy danh sách conversations của user
 */
export const getUserConversations = asyncHandler(async (req, res) => {
  const user = req.user;

  const targetUserId = req.params.userId || user.userId;

  if (targetUserId !== user.userId && !['Host', 'Staff'].includes(user.role)) {
    throw new AppError(
      'You do not have permission to view these conversations',
      403,
      'PERMISSION_DENIED',
    );
  }

  logger.info('Get user conversations', {
    targetUserId,
    requesterId: user.userId,
    role: user.role,
  });

  const role = user.role;

  if (!role || !['Host', 'Staff', 'User', 'Manager'].includes(role)) {
    throw new AppError('Invalid user role', 403, 'INVALID_ROLE');
  }

  const query = user.role === 'Host' ? {} : { 'participants.userId': targetUserId };

  const rooms = await Room.find(query).sort({ updatedAt: -1 });

  logger.debug('Conversations fetched', {
    userId: targetUserId,
    totalRooms: rooms.length,
  });

  const conversations = await Promise.all(
    rooms.map(async (room) => {
      const participantCount = room.participants.length;

      let chatType = 'unknown';
      if (participantCount === 1) chatType = 'waiting';
      else if (participantCount === 2) chatType = '1-1';
      else if (participantCount === 3) chatType = 'group';

      const unseenCount = await Message.countDocuments({
        roomCode: room.roomCode,
        senderId: { $ne: targetUserId },
        seenBy: {
          $not: {
            $elemMatch: { userId: targetUserId },
          },
        },
      });

      const guestParticipant = room.participants.find((p) => p.isGuest === true);

      const lastMessage = await Message.findOne({
        roomCode: room.roomCode,
      })
        .sort({ createdAt: -1 })
        .populate('senderId', 'username role avatar')
        .lean();

      const lastMessageData = lastMessage
        ? {
          messageId: lastMessage._id,
          content: lastMessage.content,
          contentPreview:
            lastMessage.content.length > 100
              ? lastMessage.content.substring(0, 97) + '...'
              : lastMessage.content,
          type: lastMessage.type || 'text',
          sender: lastMessage.senderId
            ? {
              userId: lastMessage.senderId._id,
              username: lastMessage.senderId.username,
              role: lastMessage.senderId.role,
              avatar: lastMessage.senderId.avatar || null,
            }
            : guestParticipant
              ? {
                userId: guestParticipant.userId,
                username: guestParticipant.username,
                role: guestParticipant.role || 'User',
                avatar: guestParticipant.avatar || null,
              }
              : {
                username: 'System',
                role: 'System',
                avatar: null,
              },
          timestamp: lastMessage.createdAt,
          isSeen: lastMessage.isSeen || false,
          isDeleted: lastMessage.isDeleted || false,
        }
        : null;

      return {
        roomCode: room.roomCode,
        chatType,
        status: room.status || 'active',
        participantCount,
        participants: room.participants,
        lastMessage: lastMessageData,
        unseenCount,
        createdBy: room.createdBy,
        createdAt: room.createdAt,
        updatedAt: room.updatedAt,
      };
    }),
  );

  logger.info('Conversations response ready', {
    userId: targetUserId,
    totalConversations: conversations.length,
    totalUnseen: conversations.reduce((sum, c) => sum + c.unseenCount, 0),
  });

  conversations.sort((a, b) => {
    const timeA = a.lastMessage?.timestamp?.getTime() || 0;
    const timeB = b.lastMessage?.timestamp?.getTime() || 0;
    return timeB - timeA;
  });

  return res.status(200).json({
    success: true,
    message: 'Conversations retrieved successfully',
    data: {
      userId: targetUserId,
      conversations,
      total: conversations.length,
      totalUnseen: conversations.reduce((sum, conv) => sum + conv.unseenCount, 0),
    },
  });
});

/**
 * GET /api/chat/unseen/total/:userId
 * Đếm tổng số tin nhắn chưa đọc
 */
export const countUnseenAll = asyncHandler(async (req, res) => {
  const { userId: paramUserId } = req.params;
  const tokenUserId = req.user && (req.user.userId || req.user._id);
  const requesterRole = req.user && req.user.role;

  logger.info('Count unseen messages request', {
    paramUserId,
    requesterId: tokenUserId,
    role: requesterRole,
  });

  if (!tokenUserId) {
    throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');
  }

  if (!paramUserId) {
    throw new AppError('userId param is required', 400, 'MISSING_USER_ID');
  }

  if (tokenUserId !== paramUserId && !['host', 'staff'].includes(requesterRole)) {
    throw new AppError('Forbidden: token user mismatch', 403, 'FORBIDDEN');
  }

  const rooms = await Room.find({ 'participants.userId': paramUserId }, { roomCode: 1 }).lean();
  const roomCodes = rooms.map((r) => r.roomCode).filter(Boolean);

  if (!roomCodes || roomCodes.length === 0) {
    logger.debug('No rooms found for unseen count', { userId: paramUserId });
    return res.status(200).json({ success: true, totalUnseen: 0 });
  }

  const totalUnseen = await Message.countDocuments({
    roomCode: { $in: roomCodes },
    senderId: { $ne: paramUserId },
    'seenBy.userId': { $nin: paramUserId },
  });

  logger.info('Total unseen messages counted', {
    userId: paramUserId,
    totalUnseen,
  });

  return res.status(200).json({ success: true, totalUnseen });
});
