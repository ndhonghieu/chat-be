// src/apps/controllers/messageController.js
import { User } from '../models/User.js';
import { Message } from '../models/Message.js';
import { Room } from '../models/Room.js';

/**
 * GET /api/chat/room/:roomId/messages
 * Lấy lịch sử tin nhắn của room với phân trang
 */
export const getMessagesByRoomId = async (req, res) => {
  try {
    const { roomId } = req.params;
    const user = req.user; // Từ authenticate middleware

    // ========================================
    // 1. VALIDATE ROOM ID
    // ========================================
    if (!roomId) {
      return res.status(400).json({
        success: false,
        message: 'roomId is required',
      });
    }

    // ========================================
    // 2. CHECK ROOM TỒN TẠI
    // ========================================
    const room = await Room.findOne({ roomCode: roomId });
    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    // ========================================
    // 3. CHECK USER CÓ QUYỀN TRUY CẬP ROOM
    // ========================================
    const userId = user.userId || user._id; // ← Support cả 2 format
    const isParticipant = room.participants.some((p) => p.userId.toString() === userId.toString());

    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this room',
      });
    }

    // ========================================
    // 4. PAGINATION PARAMETERS
    // ========================================
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 100); // Max 100
    const skip = (page - 1) * limit;

    // ========================================
    // 5. QUERY MESSAGES VỚI PAGINATION
    // ========================================
    const [messages, totalMessages] = await Promise.all([
      Message.find({ roomId })
        .sort({ createdAt: -1 }) // Mới nhất trước
        .skip(skip)
        .limit(limit)
        .populate('senderId', 'username email role') // Populate sender info
        .lean(), // Convert to plain JS object (faster)

      Message.countDocuments({ roomId }), // Đếm tổng messages
    ]);

    // ✅ FIX: Xử lý messages với senderId null
    const messagesData = messages.map((msg) => {
      if (msg.senderId && msg.senderId._id) {
        return msg;
      } else {
        // Fallback nếu sender không tồn tại
        return {
          ...msg,
          senderId: {
            _id: msg.senderId,
            username: 'Unknown User',
            email: 'unknown@example.com',
            role: 'tenant',
          },
        };
      }
    });

    // ========================================
    // 6. CALCULATE PAGINATION INFO
    // ========================================
    const totalPages = Math.ceil(totalMessages / limit);
    const hasNextPage = page < totalPages;
    const hasPrevPage = page > 1;

    // ========================================
    // 7. RETURN RESPONSE
    // ========================================
    return res.status(200).json({
      success: true,
      data: {
        messages: messagesData.reverse(), // Đảo ngược để cũ nhất lên đầu (giống chat UI)
        pagination: {
          page,
          limit,
          total: totalMessages,
          totalPages,
          hasNextPage,
          hasPrevPage,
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
    const { content, type = 'text', imageUrl } = req.body;
    const user = req.user;

    // ========================================
    // ✅ DEBUG LOG - Kiểm tra user object
    // ========================================
    console.log('🔍 Debug createMessage:');
    console.log('  - req.user:', user);
    console.log('  - user.userId:', user?.userId);
    console.log('  - user._id:', user?._id);

    // ========================================
    // ✅ VALIDATE USER
    // ========================================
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

    // ========================================
    // VALIDATE INPUT
    // ========================================
    if (!roomId || !content) {
      return res.status(400).json({
        success: false,
        message: 'roomId and content are required',
      });
    }

    // ========================================
    // CHECK ROOM EXISTS
    // ========================================
    const room = await Room.findOne({ roomCode: roomId });
    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    // ========================================
    // CHECK USER IN ROOM
    // ========================================
    const isParticipant = room.participants.some((p) => p.userId.toString() === userId.toString());

    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: 'You are not a participant of this room',
      });
    }

    // ========================================
    // ✅ CREATE MESSAGE với senderId
    // ========================================
    const message = await Message.create({
      roomId,
      senderId: userId, // ← Đảm bảo userId không null
      content,
      type,
      imageUrl,
      isSeen: false,
    });
    // UPDATE CONVERSATION
    await Room.findOneAndUpdate(
      { roomCode: roomId },
      {
        lastMessage: type === "image" ? "[image]" : content,
        lastUpdated: Date.now(),
      }
    );
    console.log('✅ Message created with senderId:', message.senderId);

    // ========================================
    // ✅ FIX: POPULATE SENDER INFO VỚI NULL CHECK
    // ========================================
    await message.populate('senderId', 'username email role');

    // Kiểm tra nếu populate không tìm thấy user
    let senderData;
    if (message.senderId && message.senderId._id) {
      senderData = {
        userId: message.senderId._id,
        username: message.senderId.username,
        email: message.senderId.email,
        role: message.senderId.role,
      };
    } else {
      // Fallback nếu user không tồn tại trong DB
      console.warn('⚠️ Sender not found in database, using fallback data');
      senderData = {
        userId: userId,
        username: user.username || 'Unknown User',
        email: user.email || 'unknown@example.com',
        role: user.role || 'tenant',
      };
    }

    return res.status(201).json({
      success: true,
      message: 'Message created successfully',
      data: {
        messageId: message._id,
        roomId: message.roomId,
        content: message.content,
        type: message.type,
        imageUrl: message.imageUrl,
        sender: senderData,
        isSeen: message.isSeen,
        createdAt: message.createdAt,
        updatedAt: message.updatedAt,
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
