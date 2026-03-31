import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { Room } from '../models/Room.js';
import { ApiError } from '../lib/ApiError.js';
import { logger } from '../lib/logger.js';
import { notifyNewMessage } from './notify.service.js';

const isFullySeen = (msg, participantIds) => {
  const seenByIds = msg.seenBy.map((s) => s.userId.toString());
  return participantIds.every((pId) => seenByIds.includes(pId.toString()));
};

const updateFullySeen = async (messageIds) => {
  if (!messageIds.length) return;
  await Message.updateMany({ _id: { $in: messageIds } }, { $set: { isSeen: true } });
};

export const getMessagesService = async ({ roomCode, userId, role, cursor, limit }) => {
  const room = await Room.findOne({ roomCode }).lean();
  if (!room) throw ApiError.roomNotFound();

  const isParticipant = room.participants.some((p) => p.userId === userId);
  if (!isParticipant && role !== 'Host') {
    logger.warn('Messages access denied', { roomCode, userId, role });
    throw ApiError.accessDenied();
  }

  const limitNum = Math.min(parseInt(limit) || 20, 100);

  const query = { roomCode };
  if (cursor) {
    const cursorMsg = await Message.findById(cursor).lean();
    if (cursorMsg) {
      query.createdAt = { $lt: cursorMsg.createdAt };
    }
  }

  logger.info('Fetching messages', { roomCode, userId, limit: limitNum, cursor });

  const avatarMap = Object.fromEntries(room.participants.map((p) => [p.userId, p.avatar || null]));

  const participantIds = room.participants.map((p) => p.userId);
  const usersData = await User.find({ _id: { $in: participantIds } }, { lastSeen: 1 }).lean();
  const lastSeenMap = Object.fromEntries(usersData.map((u) => [u._id, u.lastSeen || null]));

  const messages = await Message.find(query)
    .sort({ createdAt: -1 })
    .limit(limitNum)
    .populate('senderId', 'username name role avatar')
    .lean();

  const guestParticipant = room.participants.find((p) => p.isGuest);

  const messagesData = messages.map((msg) => {
    const senderAvatar = avatarMap[msg.senderId?._id || msg.senderId] || null;
    if (!msg.senderId && guestParticipant) {
      return {
        ...msg,
        senderId: {
          _id: guestParticipant.userId,
          username: guestParticipant.username,
          name: guestParticipant.name,
          role: guestParticipant.role,
          avatar: avatarMap[guestParticipant.userId] || null,
        },
      };
    }
    return { ...msg, senderId: { ...msg.senderId, avatar: senderAvatar } };
  });

  const ordered = messagesData.reverse();
  const nextCursor =
    messages.length === limitNum ? messages[messages.length - 1]._id.toString() : null;

  logger.debug('Messages fetched', {
    roomCode,
    returned: ordered.length,
    hasNextPage: !!nextCursor,
  });

  return {
    messages: ordered,
    participants: room.participants.map((p) => ({
      ...p,
      lastSeen: lastSeenMap[p.userId] || null,
    })),
    pagination: {
      limit: limitNum,
      hasNextPage: !!nextCursor,
      nextCursor,
    },
    pinnedMessages: room.pinnedMessages || [],
  };
};

export const createMessageService = async ({
  roomCode,
  userId,
  user,
  content,
  type,
  imageUrl,
  io,
}) => {
  const room = await Room.findOne({ roomCode }).lean();
  if (!room) throw ApiError.roomNotFound();

  const isParticipant = room.participants.some((p) => p.userId === userId);
  if (!isParticipant) throw ApiError.notParticipant();

  logger.info('Create message request', { roomCode, senderId: userId, type });

  const message = await Message.create({
    roomCode,
    senderId: userId,
    content,
    type,
    imageUrl: type === 'image' ? imageUrl : null,
    isSeen: false,
  });

  await Room.updateOne(
    { roomCode },
    {
      $set: {
        lastMessage: {
          content: type === 'image' ? '[image]' : content,
          senderId: userId,
          type,
          sentAt: new Date(),
        },
      },
    },
  );

  await message.populate('senderId', 'username name role');

  const senderData = message.senderId?._id
    ? {
        userId: message.senderId._id,
        username: message.senderId.username,
        name: message.senderId.name,
        role: message.senderId.role,
      }
    : {
        userId,
        username: user.username || user.name || 'Unknown',
        name: user.name || 'Unknown',
        role: user.role || 'User',
      };

  logger.info('Message created', {
    messageId: message._id,
    roomCode,
    senderId: userId,
    type,
  });

  await notifyNewMessage({
    io,
    room,
    message: { ...message.toObject(), sender: senderData },
    senderId: userId,
    content,
  });

  return {
    ...message.toObject(),
    senderId: userId,
    sender: senderData,
  };
};

export const markMessagesAsSeenService = async ({ roomCode, messageIds, userId, userName }) => {
  const room = await Room.findOne({ roomCode }).lean();
  if (!room) throw ApiError.roomNotFound();

  const isParticipant = room.participants.some((p) => p.userId === userId);
  if (!isParticipant) throw ApiError.notParticipant();

  const result = await Message.updateMany(
    {
      _id: { $in: messageIds },
      roomCode,
      senderId: { $ne: userId },
    },
    { $addToSet: { seenBy: { userId, seenAt: new Date() } } },
  );

  const updatedMessages = await Message.find({ _id: { $in: messageIds }, roomCode }).lean();

  const fullySeenMessageIds = [];
  for (const msg of updatedMessages) {
    const participantIds = room.participants
      .filter((p) => p.userId.toString() !== msg.senderId?.toString())
      .map((p) => p.userId);

    if (isFullySeen(msg, participantIds) && !msg.isSeen) {
      fullySeenMessageIds.push(msg._id);
    }
  }

  await updateFullySeen(fullySeenMessageIds);

  logger.debug('Messages seen update result', {
    roomCode,
    modifiedCount: result.modifiedCount,
    fullySeenCount: fullySeenMessageIds.length,
  });

  return {
    updatedCount: result.modifiedCount,
    fullySeenMessageIds,
    seenBy: { userId, name: userName, seenAt: new Date() },
  };
};

export const markAllAsSeenService = async ({ roomCode, userId, userName }) => {
  const room = await Room.findOne({ roomCode }).lean();
  if (!room) throw ApiError.roomNotFound();

  const isParticipant = room.participants.some((p) => p.userId === userId);
  if (!isParticipant) throw ApiError.notParticipant();

  const unseenMessages = await Message.find({
    roomCode,
    senderId: { $ne: userId },
    'seenBy.userId': { $ne: userId },
  })
    .select('_id')
    .lean();

  if (!unseenMessages.length) {
    logger.debug('No unread messages to mark', { roomCode, userId });
    return { updatedCount: 0, messageIds: [], fullySeenMessageIds: [] };
  }

  const messageIds = unseenMessages.map((m) => m._id);
  return markMessagesAsSeenService({ roomCode, messageIds, userId, userName });
};

export const getRoomUnreadCountService = async ({ roomCode, userId }) => {
  const room = await Room.findOne({ roomCode }).lean();
  if (!room) throw ApiError.roomNotFound();

  const isParticipant = room.participants.some((p) => p.userId === userId);
  if (!isParticipant) throw ApiError.notParticipant();

  const [unreadCount, lastUnread] = await Promise.all([
    Message.countDocuments({
      roomCode,
      senderId: { $ne: userId },
      'seenBy.userId': { $ne: userId },
    }),
    Message.findOne({
      roomCode,
      senderId: { $ne: userId },
      'seenBy.userId': { $ne: userId },
    })
      .sort({ createdAt: -1 })
      .populate('senderId', 'username name role')
      .lean(),
  ]);

  logger.debug('Unread count calculated', { roomCode, userId, unreadCount });

  return {
    roomCode,
    unreadCount,
    lastUnreadMessage: lastUnread
      ? {
          messageId: lastUnread._id,
          content:
            lastUnread.content?.substring(0, 50) + (lastUnread.content?.length > 50 ? '...' : ''),
          sender: lastUnread.senderId
            ? {
                userId: lastUnread.senderId._id,
                username: lastUnread.senderId.username,
                name: lastUnread.senderId.name,
                role: lastUnread.senderId.role,
              }
            : null,
          timestamp: lastUnread.createdAt,
        }
      : null,
  };
};

export const getMessageEditHistoryService = async ({ messageId, userId, role }) => {
  const message = await Message.findById(messageId)
    .populate('senderId', 'name username role')
    .populate('editHistory.editedBy', 'name username role')
    .lean();

  if (!message) throw ApiError.messageNotFound();

  const room = await Room.findOne({ roomCode: message.roomCode }).lean();
  if (!room) throw ApiError.roomNotFound();

  const isParticipant = room.participants.some((p) => p.userId?.toString() === userId?.toString());
  if (!isParticipant && role !== 'Host') {
    logger.warn('Edit history access denied', { messageId, userId, role });
    throw ApiError.accessDenied();
  }

  logger.info('Get message edit history', { messageId, userId });

  const history = message.editHistory.map((h) => ({
    content: h.content,
    editedAt: h.editedAt,
    editedBy: h.editedBy
      ? {
          userId: h.editedBy._id,
          username: h.editedBy.username,
          name: h.editedBy.name,
          role: h.editedBy.role,
        }
      : null,
  }));

  return {
    messageId: message._id,
    originalContent:
      message.editHistory.length > 0 ? message.editHistory[0].content : message.content,
    currentContent: message.content,
    isEdited: message.isEdited,
    totalEdits: message.editHistory.length,
    history: [
      ...history,
      {
        content: message.content,
        editedAt: message.editedAt || message.createdAt,
        editedBy: message.senderId
          ? {
              userId: message.senderId._id,
              username: message.senderId.username,
              name: message.senderId.name,
              role: message.senderId.role,
            }
          : null,
        isCurrent: true,
      },
    ],
    createdAt: message.createdAt,
  };
};

export const searchMessagesService = async ({ roomCode, userId, role, keyword, limit = 20 }) => {
  const room = await Room.findOne({ roomCode }).lean();
  if (!room) throw ApiError.roomNotFound();

  const isParticipant = room.participants.some((p) => p.userId === userId);
  if (!isParticipant && role !== 'Host') throw ApiError.accessDenied();

  if (!keyword?.trim()) return { messages: [], total: 0 };

  const limitNum = Math.min(parseInt(limit) || 20, 50);

  const messages = await Message.find({
    roomCode,
    type: 'text',
    isDeleted: { $ne: true },
    content: { $regex: keyword.trim(), $options: 'i' },
  })
    .sort({ createdAt: -1 })
    .limit(limitNum)
    .populate('senderId', 'username name role avatar')
    .lean();

  const avatarMap = Object.fromEntries(room.participants.map((p) => [p.userId, p.avatar || null]));

  const results = messages.map((msg) => ({
    ...msg,
    senderId: {
      ...msg.senderId,
      avatar: avatarMap[msg.senderId?._id || msg.senderId] || null,
    },
  }));

  logger.info('Search messages', { roomCode, userId, keyword, found: results.length });

  return { messages: results.reverse(), total: results.length };
};
