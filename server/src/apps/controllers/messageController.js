// src/apps/controllers/messageController.js
import { User } from '../models/User.js';
import { Message } from '../models/Message.js';
import { Room } from '../models/Room.js';
import { checkRoomAccess } from '../lib/roomAccess.js';
import { asyncHandler, AppError } from '../middlewares/errorHandler.js';

/**
 * GET /api/chat/room/:roomId/messages
 * Lấy lịch sử tin nhắn của room với phân trang
 */
export const getMessagesByRoomId = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const user = req.user;

  if (!roomId) {
    throw new AppError('roomId is required', 400, 'MISSING_ROOM_ID');
  }

  const room = await Room.findOne({ roomCode: roomId });
  if (!room) {
    throw new AppError('Room not found', 404, 'ROOM_NOT_FOUND');
  }

  const userId = user.userId || user._id;
  const isParticipant = room.participants.some((p) => p.userId === userId);

  if (!isParticipant) {
    const { allowed } = checkRoomAccess(roomId, user);
    if (!allowed) {
      throw new AppError('You do not have access to this room', 403, 'ACCESS_DENIED');
    }
  }

  const page = parseInt(req.query.page) || 1;
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);
  const skip = (page - 1) * limit;

  const [messages, totalMessages] = await Promise.all([
    Message.find({ roomCode: roomId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('senderId', 'username role')
      .lean(),

    Message.countDocuments({ roomCode: roomId }),
  ]);

  const guestParticipant = room.participants.find((p) => p.isGuest === true);

  const messagesData = messages.map((msg) => {
    if (msg.senderId === null && guestParticipant) {
      return {
        ...msg,
        senderId: {
          _id: guestParticipant.userId,
          username: guestParticipant.username,
          role: guestParticipant.role,
        },
      };
    }
    return msg;
  });

  const totalPages = Math.ceil(totalMessages / limit);

  return res.status(200).json({
    success: true,
    data: {
      messages: messagesData.reverse(),
      pagination: {
        page,
        limit,
        total: totalMessages,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    },
  });
});

/**
 * POST /api/chat/room/:roomId/messages
 * Tạo tin nhắn mới
 */
export const createMessage = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const { content, type, imageUrl } = req.body;
  const { user } = req;

  console.log('🔍 Debug createMessage:');
  console.log('  - req.user:', user);
  console.log('  - user.userId:', user?.userId);
  console.log('  - user._id:', user?._id);

  if (!user) {
    throw new AppError('User not authenticated. Please login first.', 401, 'NOT_AUTHENTICATED');
  }

  const userId = user.userId || user._id;

  if (!userId) {
    throw new AppError('User ID not found in token', 401, 'MISSING_USER_ID');
  }

  if (!roomId || !content) {
    throw new AppError('roomId and content are required', 400, 'MISSING_FIELDS');
  }

  const room = await Room.findOne({ roomCode: roomId });
  if (!room) {
    throw new AppError('Room not found', 404, 'ROOM_NOT_FOUND');
  }

  const isParticipant = room.participants.some((p) => p.userId === userId);

  if (!isParticipant) {
    throw new AppError('You are not a participant of this room', 403, 'NOT_PARTICIPANT');
  }

  const message = await Message.create({
    roomCode: roomId,
    senderId: userId,
    content,
    type,
    imageUrl,
    isSeen: false,
  });

  await Room.findOneAndUpdate(
    { roomCode: roomId },
    {
      lastMessage: type === 'image' ? '[image]' : content,
      lastUpdated: Date.now(),
    },
  );

  console.log('✅ Message created with senderId:', message.senderId);

  await message.populate('senderId', 'username role');

  let senderData;
  if (message.senderId && message.senderId._id) {
    senderData = {
      userId: message.senderId._id,
      username: message.senderId.username,
      role: message.senderId.role,
    };
  } else {
    console.warn('⚠️ Sender not found in database, using fallback data');
    senderData = {
      userId: userId,
      username: user.username || 'Unknown User',
      role: user.role || 'User',
    };
  }

  try {
    console.log('🚩 [REST] ENTER NOTIFY BLOCK for room', roomId);

    const io = req.app.get('io');
    console.log('🧪 [REST] io exists =', !!io);

    console.log(
      '👥 [REST] Room participants (for notify):',
      room.participants.map((p) => ({
        userId: p.userId,
        role: p.role,
      })),
    );

    for (const participant of room.participants) {
      const recipientId = participant.userId;

      if (recipientId === userId) continue;

      const sockets = onlineUsers.get(recipientId);

      if (!sockets || sockets.size === 0) {
        console.log(`🔵 [REST] User ${recipientId} offline → trigger PUSH/EMAIL mock`);

        const preview80 = content.length > 80 ? content.slice(0, 77) + '...' : content;

        await sendPushNotification({
          recipientId,
          title: 'Tin nhắn mới',
          message: preview80,
          data: {
            roomCode: roomId,
            messageId: message._id.toString(),
            senderId: userId,
          },
        });

        await sendEmailNotification({
          recipientId,
          title: `Tin nhắn mới từ ${senderData.username}`,
          message: content,
          data: {
            roomCode: roomId,
            messageId: message._id.toString(),
            senderId: userId,
          },
        });

        continue;
      }

      let isViewing = false;
      for (const socketId of sockets) {
        if (activeRooms.has(socketId) && activeRooms.get(socketId).has(roomId)) {
          isViewing = true;
          break;
        }
      }

      if (isViewing) {
        console.log(
          `👁️ [REST] User ${recipientId} đang xem room ${roomId} → không gửi notification`,
        );
        continue;
      }

      if (io) {
        io.to(`user:${recipientId}`).emit('new_message_notification', {
          roomCode: roomId,
          messageId: message._id.toString(),
          sender: {
            userId: senderData.userId,
            username: senderData.username,
            role: senderData.role,
          },
          preview: content.length > 50 ? content.slice(0, 47) + '...' : content,
          timestamp: message.createdAt,
        });

        console.log(
          `🔔 [REST] In-app notification sent to user ${recipientId} (${sockets.size} tab(s))`,
        );
      } else {
        console.warn('⚠️ [REST] io not found on app when sending notification');
      }
    }
  } catch (notifyErr) {
    console.error('❌ [REST] Error sending notification:', notifyErr);
  }

  return res.status(201).json({
    success: true,
    message: 'Message created successfully',
    data: {
      ...message.toObject(),
      senderId: userId,
      sender: senderData,
    },
  });
});

export const markMessagesAsSeen = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const { messageIds } = req.body;
  const user = req.user;
  const userId = user.userId || user._id;

  if (!roomId || !messageIds || !Array.isArray(messageIds)) {
    throw new AppError('roomId and messageIds array are required', 400, 'MISSING_FIELDS');
  }

  const room = await Room.findOne({ roomCode: roomId });
  if (!room) {
    throw new AppError('Room not found', 404, 'ROOM_NOT_FOUND');
  }

  const isParticipant = room.participants.some((p) => p.userId === userId);

  if (!isParticipant) {
    throw new AppError('You are not a participant of this room', 403, 'NOT_PARTICIPANT');
  }

  const result = await Message.updateMany(
    {
      _id: { $in: messageIds },
      roomCode: roomId,
      senderId: { $ne: userId },
    },
    {
      $addToSet: {
        seenBy: {
          userId: userId,
          seenAt: new Date(),
        },
      },
    },
  );

  const updatedMessages = await Message.find({
    _id: { $in: messageIds },
    roomCode: roomId,
  });

  const fullySeenMessageIds = [];

  for (const msg of updatedMessages) {
    const participantIds = room.participants
      .filter((p) => p.userId.toString() !== msg.senderId.toString())
      .map((p) => p.userId.toString());

    const seenByIds = msg.seenBy.map((s) => s.userId.toString());
    const allSeen = participantIds.every((pId) => seenByIds.includes(pId));

    if (allSeen && !msg.isSeen) {
      fullySeenMessageIds.push(msg._id);
    }
  }

  if (fullySeenMessageIds.length > 0) {
    await Message.updateMany({ _id: { $in: fullySeenMessageIds } }, { isSeen: true });
  }

  console.log(`✔✔ ${result.modifiedCount} messages marked as seen by ${user.username || userId}`);

  return res.status(200).json({
    success: true,
    message: 'Messages marked as seen',
    data: {
      updatedCount: result.modifiedCount,
      messageIds,
      fullySeenMessageIds,
      seenBy: {
        userId,
        username: user.username,
        seenAt: new Date(),
      },
    },
  });
});

export const getUnreadCount = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const user = req.user;
  const userId = user.userId || user._id;

  const room = await Room.findOne({ roomCode: roomId });
  if (!room) {
    throw new AppError('Room not found', 404, 'ROOM_NOT_FOUND');
  }

  const isParticipant = room.participants.some((p) => p.userId === userId);

  if (!isParticipant) {
    throw new AppError('You are not a participant of this room', 403, 'NOT_PARTICIPANT');
  }

  const unreadCount = await Message.countDocuments({
    roomCode: roomId,
    senderId: { $ne: userId },
    'seenBy.userId': { $ne: userId },
  });

  const lastUnreadMessage = await Message.findOne({
    roomCode: roomId,
    senderId: { $ne: userId },
    'seenBy.userId': { $ne: userId },
  })
    .sort({ createdAt: -1 })
    .populate('senderId', 'username role')
    .lean();

  return res.status(200).json({
    success: true,
    data: {
      roomCode: roomId,
      unreadCount,
      lastUnreadMessage: lastUnreadMessage
        ? {
            messageId: lastUnreadMessage._id,
            content:
              lastUnreadMessage.content.substring(0, 50) +
              (lastUnreadMessage.content.length > 50 ? '...' : ''),
            sender: {
              userId: lastUnreadMessage.senderId._id,
              username: lastUnreadMessage.senderId.username,
              role: lastUnreadMessage.senderId.role,
            },
            timestamp: lastUnreadMessage.createdAt,
          }
        : null,
    },
  });
});

export const markRead = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const user = req.user;
  const userId = user.userId || user._id;

  if (!roomId) {
    throw new AppError('roomId is required', 400, 'MISSING_ROOM_ID');
  }

  const room = await Room.findOne({ roomCode: roomId });
  if (!room) {
    throw new AppError('Room not found', 404, 'ROOM_NOT_FOUND');
  }

  const isParticipant = room.participants.some((p) => p.userId === userId);

  if (!isParticipant) {
    throw new AppError('You are not a participant of this room', 403, 'NOT_PARTICIPANT');
  }

  const messagesToSee = await Message.find({
    roomCode: roomId,
    senderId: { $ne: userId },
    'seenBy.userId': { $ne: userId },
  }).select('_id senderId seenBy');

  if (messagesToSee.length === 0) {
    return res.status(200).json({
      success: true,
      message: 'No new messages to mark as seen',
      data: {
        updatedCount: 0,
        messageIds: [],
        fullySeenMessageIds: [],
      },
    });
  }

  const messageIds = messagesToSee.map((m) => m._id);

  const result = await Message.updateMany(
    {
      _id: { $in: messageIds },
      roomCode: roomId,
    },
    {
      $addToSet: {
        seenBy: {
          userId: userId,
          seenAt: new Date(),
        },
      },
    },
  );

  const updatedMessages = await Message.find({
    _id: { $in: messageIds },
    roomCode: roomId,
  });

  const fullySeenMessageIds = [];

  for (const msg of updatedMessages) {
    const participantIds = room.participants
      .filter((p) => p.userId.toString() !== msg.senderId.toString())
      .map((p) => p.userId.toString());

    const seenByIds = msg.seenBy.map((s) => s.userId.toString());
    const allSeen = participantIds.every((pId) => seenByIds.includes(pId));

    if (allSeen && !msg.isSeen) {
      fullySeenMessageIds.push(msg._id);
    }
  }

  if (fullySeenMessageIds.length > 0) {
    await Message.updateMany({ _id: { $in: fullySeenMessageIds } }, { isSeen: true });
  }

  return res.status(200).json({
    success: true,
    message: 'All messages marked as seen',
    data: {
      updatedCount: result.modifiedCount,
      messageIds,
      fullySeenMessageIds,
      seenBy: {
        userId,
        username: user.username,
        seenAt: new Date(),
      },
    },
  });
});

export const getMessageEditHistory = asyncHandler(async (req, res) => {
  const { messageId, roomCode } = req.params;
  const user = req.user;

  if (!messageId) {
    throw new AppError('messageId is required', 400, 'MISSING_MESSAGE_ID');
  }

  const message = await Message.findById(messageId)
    .populate('senderId', 'name role')
    .populate('editHistory.editedBy', 'name role');

  if (!message) {
    throw new AppError('Message not found', 404, 'MESSAGE_NOT_FOUND');
  }

  const room = await Room.findOne({ roomCode: message.roomCode });
  if (!room) {
    throw new AppError('Room not found', 404, 'ROOM_NOT_FOUND');
  }

  const userId = user.userId || user._id;
  const isParticipant = room.participants.some((p) => p?.userId?.toString() === userId?.toString());

  if (!isParticipant && user.role !== 'host') {
    throw new AppError('You do not have access to this message history', 403, 'ACCESS_DENIED');
  }

  const historyData = message.editHistory.map((h) => ({
    content: h.content,
    editedAt: h.editedAt,
    editedBy: h.editedBy
      ? {
          userId: h.editedBy._id,
          username: h.editedBy.username,
          role: h.editedBy.role,
        }
      : null,
  }));

  const currentVersion = {
    content: message.content,
    editedAt: message.editedAt || message.createdAt,
    editedBy: {
      userId: message.senderId._id,
      username: message.senderId.username,
      role: message.senderId.role,
    },
    isCurrent: true,
  };

  return res.status(200).json({
    success: true,
    data: {
      messageId: message._id,
      originalContent:
        message.editHistory.length > 0 ? message.editHistory[0].content : message.content,
      currentContent: message.content,
      isEdited: message.isEdited,
      totalEdits: message.editHistory.length,
      history: [...historyData, currentVersion],
      createdAt: message.createdAt,
    },
  });
});
