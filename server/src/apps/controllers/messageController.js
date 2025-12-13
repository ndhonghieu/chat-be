// src/apps/controllers/messageController.js
import { User } from '../models/User.js';
import { Message } from '../models/Message.js';
import { Room } from '../models/Room.js';
import mongoose from 'mongoose';

/**
 * GET /api/chat/room/:roomId/messages
 * Lấy lịch sử tin nhắn của room với phân trang
 */
export const getMessagesByRoomId = async (req, res) => {
  try {
    const { roomId } = req.params;
    const user = req.user;

    if (!roomId) {
      return res.status(400).json({
        success: false,
        message: 'roomId is required',
      });
    }

    const room = await Room.findOne({ roomCode: roomId });
    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    const userId = user.userId || user._id;
    const isParticipant = room.participants.some(
      (p) => p?.userId?.toString() === userId?.toString(),
    );

    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this room',
      });
    }

    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const skip = (page - 1) * limit;

    const [messages, totalMessages] = await Promise.all([
      Message.find({ roomCode: roomId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('senderId', 'name role')
        .lean(),

      Message.countDocuments({ roomCode: roomId }),
    ]);

    // Tìm guest participant trong room
    const guestParticipant = room.participants.find((p) => p.isGuest === true);

    const messagesData = messages.map((msg) => {
      if (msg.senderId === null) {
        return {
          ...msg,
          senderId: {
            _id: guestParticipant.userId,
            name: guestParticipant.name,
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
  } catch (error) {
    console.error('❌ Error getting messages:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while fetching messages',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

/**
 * POST /api/chat/room/:roomId/messages
 * Tạo tin nhắn mới (Optional - nếu muốn dùng REST thay vì Socket)
 */
export const createMessage = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { content, type, imageUrl } = req.body;
    const user = req.user;

    // ========================================
    // ✅ DEBUG LOG - Kiểm tra user object
    // ========================================
    console.log('🔍 Debug createMessage:');
    console.log('  - req.user:', user);
    console.log('  - user.userId:', user?.userId);
    console.log('  - user._id:', user?._id);

    // VALIDATE USER
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User not authenticated. Please login first.',
      });
    }

    // Support cả user.userId và user._id
    const userId = user.userId || user._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'User ID not found in token',
      });
    }

    // VALIDATE INPUT
    if (!roomId || !content) {
      return res.status(400).json({
        success: false,
        message: 'roomId and content are required',
      });
    }

    // CHECK ROOM EXISTS
    const room = await Room.findOne({ roomCode: roomId });
    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    // CHECK USER IN ROOM
    const isParticipant = room.participants.some((p) => p.userId.toString() === userId.toString());

    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: 'You are not a participant of this room',
      });
    }

    // CREATE MESSAGE với senderId
    const message = await Message.create({
      roomCode: roomId, // ← Đổi thành roomCode
      senderId: userId,
      content,
      type,
      imageUrl,
      isSeen: false,
    });
    // UPDATE CONVERSATION
    await Room.findOneAndUpdate(
      { roomCode: roomId },
      {
        lastMessage: type === 'image' ? '[image]' : content,
        lastUpdated: Date.now(),
      },
    );
    console.log('✅ Message created with senderId:', message.senderId);

    // POPULATE SENDER INFO VỚI NULL CHECK
    await message.populate('senderId', 'name role');

    // Kiểm tra nếu populate không tìm thấy user
    let senderData;
    if (message.senderId && message.senderId._id) {
      senderData = {
        userId: message.senderId._id,
        name: message.senderId.name,
        role: message.senderId.role,
      };
    } else {
      // Fallback nếu user không tồn tại trong DB
      console.warn('⚠️ Sender not found in database, using fallback data');
      senderData = {
        userId: userId,
        name: user.name || 'Unknown User',
        role: user.role || 'tenant',
      };
    }
    try {
      console.log('🚩 [REST] ENTER NOTIFY BLOCK for room', roomId);

      const io = req.app.get('io'); // <- rất quan trọng: server.js phải set
      console.log('🧪 [REST] io exists =', !!io);

      console.log(
        '👥 [REST] Room participants (for notify):',
        room.participants.map((p) => ({
          userId: p.userId?.toString ? p.userId.toString() : p.userId,
          role: p.role,
        })),
      );

      for (const participant of room.participants) {
        const recipientId = participant.userId.toString();

        // Bỏ qua người gửi
        if (recipientId === userId.toString()) continue;

        const sockets = onlineUsers.get(recipientId);

        // CASE 1: OFFLINE → PUSH + EMAIL (MOCK)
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
            title: `Tin nhắn mới từ ${senderData.name}`,
            message: content,
            data: {
              roomCode: roomId,
              messageId: message._id.toString(),
              senderId: userId,
            },
          });

          continue; // sang participant khác
        }

        // CASE 2: ONLINE nhưng đang mở đúng room → không notify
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

        // CASE 3: ONLINE nhưng không mở room → gửi in-app notification
        if (io) {
          io.to(`user:${recipientId}`).emit('new_message_notification', {
            roomCode: roomId,
            messageId: message._id.toString(),
            sender: {
              userId: senderData.userId.toString(),
              name: senderData.name,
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
  } catch (error) {
    console.error('❌ Error creating message:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while creating message',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

export const markMessagesAsSeen = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { messageIds } = req.body;
    const user = req.user;
    const userId = user.userId || user._id;
    const userObjectId = new mongoose.Types.ObjectId(userId);

    if (!roomId || !messageIds || !Array.isArray(messageIds)) {
      return res.status(400).json({
        success: false,
        message: 'roomId and messageIds array are required',
      });
    }

    const room = await Room.findOne({ roomCode: roomId });
    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    const isParticipant = room.participants.some((p) => p.userId.toString() === userId.toString());

    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: 'You are not a participant of this room',
      });
    }

    // ✅ CHỈ THÊM VÀO seenBy
    const result = await Message.updateMany(
      {
        _id: { $in: messageIds },
        roomCode: roomId,
        senderId: { $ne: userObjectId },
      },
      {
        $addToSet: {
          seenBy: {
            userId: userObjectId,
            seenAt: new Date(),
          },
        },
      },
    );

    // ✅ CHECK TẤT CẢ ĐÃ SEEN CHƯA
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

    console.log(`✔✔ ${result.modifiedCount} messages marked as seen by ${user.name || userId}`);

    return res.status(200).json({
      success: true,
      message: 'Messages marked as seen',
      data: {
        updatedCount: result.modifiedCount,
        messageIds,
        fullySeenMessageIds,
        seenBy: {
          userId,
          name: user.name,
          seenAt: new Date(),
        },
      },
    });
  } catch (error) {
    console.error('❌ Error marking messages as seen:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while marking messages as seen',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

export const getUnreadCount = async (req, res) => {
  try {
    const { roomId } = req.params;
    const user = req.user;
    const userId = user.userId || user._id;
    const userObjectId = new mongoose.Types.ObjectId(userId);

    const room = await Room.findOne({ roomCode: roomId });
    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    const isParticipant = room.participants.some((p) => p.userId.toString() === userId.toString());

    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: 'You are not a participant of this room',
      });
    }

    // ✅ Count dựa vào seenBy
    const unreadCount = await Message.countDocuments({
      roomCode: roomId,
      senderId: { $ne: userObjectId },
      'seenBy.userId': { $ne: userObjectId },
    });

    const lastUnreadMessage = await Message.findOne({
      roomCode: roomId,
      senderId: { $ne: userObjectId },
      'seenBy.userId': { $ne: userObjectId },
    })
      .sort({ createdAt: -1 })
      .populate('senderId', 'name role')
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
                name: lastUnreadMessage.senderId.name,
                role: lastUnreadMessage.senderId.role,
              },
              timestamp: lastUnreadMessage.createdAt,
            }
          : null,
      },
    });
  } catch (error) {
    console.error('❌ Error getting unread count:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while getting unread count',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

export const markRead = async (req, res) => {
  try {
    const { roomId } = req.params;
    const user = req.user;
    const userId = user.userId || user._id;
    const userObjectId = new mongoose.Types.ObjectId(userId);

    if (!roomId) {
      return res.status(400).json({
        success: false,
        message: 'roomId is required',
      });
    }

    // Kiểm tra room tồn tại
    const room = await Room.findOne({ roomCode: roomId });
    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    // Kiểm tra user trong room
    const isParticipant = room.participants.some((p) => p.userId.toString() === userId.toString());

    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: 'You are not a participant of this room',
      });
    }

    // Lấy message chưa được user này seen
    const messagesToSee = await Message.find({
      roomCode: roomId,
      senderId: { $ne: userObjectId },
      'seenBy.userId': { $ne: userObjectId },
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

    // Update seenBy
    const result = await Message.updateMany(
      {
        _id: { $in: messageIds },
        roomCode: roomId,
      },
      {
        $addToSet: {
          seenBy: {
            userId: userObjectId,
            seenAt: new Date(),
          },
        },
      },
    );

    // Lấy lại messages để tính fullySeen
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
          name: user.name,
          seenAt: new Date(),
        },
      },
    });
  } catch (error) {
    console.error('❌ Error marking all messages as seen:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while marking messages as seen',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

/**
 * GET /api/chat/room/:roomCode/messages/:messageId/history
 * Lấy lịch sử chỉnh sửa của một message
 */
export const getMessageEditHistory = async (req, res) => {
  try {
    const { messageId, roomCode } = req.params;
    const user = req.user;

    if (!messageId) {
      return res.status(400).json({
        success: false,
        message: 'messageId is required',
      });
    }

    const message = await Message.findById(messageId)
      .populate('senderId', 'name role')
      .populate('editHistory.editedBy', 'name role');

    if (!message) {
      return res.status(404).json({
        success: false,
        message: 'Message not found',
      });
    }

    // Kiểm tra quyền
    const room = await Room.findOne({ roomCode: message.roomCode });
    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    const userId = user.userId || user._id;
    const isParticipant = room.participants.some(
      (p) => p?.userId?.toString() === userId?.toString(),
    );

    if (!isParticipant && user.role !== 'host') {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this message history',
      });
    }

    const historyData = message.editHistory.map((h) => ({
      content: h.content,
      editedAt: h.editedAt,
      editedBy: h.editedBy
        ? {
            userId: h.editedBy._id,
            name: h.editedBy.name,
            role: h.editedBy.role,
          }
        : null,
    }));

    const currentVersion = {
      content: message.content,
      editedAt: message.editedAt || message.createdAt,
      editedBy: {
        userId: message.senderId._id,
        name: message.senderId.name,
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
  } catch (error) {
    console.error('❌ Error getting message edit history:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while fetching edit history',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};
