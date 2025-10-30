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
    const isParticipant = room.participants.some(
      (p) => p.userId.toString() === user.userId || p.userId.toString() === user._id,
    );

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
        messages: messages.reverse(), // Đảo ngược để cũ nhất lên đầu (giống chat UI)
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

    // Validate
    if (!roomId || !content) {
      return res.status(400).json({
        success: false,
        message: 'roomId and content are required',
      });
    }

    // Check room exists
    const room = await Room.findOne({ roomCode: roomId });
    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    // Check user in room
    const isParticipant = room.participants.some(
      (p) => p.userId.toString() === user.userId.toString(),
    );

    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: 'You are not a participant of this room',
      });
    }

    // Create message
    const message = await Message.create({
      roomId,
      senderId: user.userId,
      content,
      type,
      imageUrl,
      isSeen: false,
    });

    // Populate sender info
    await message.populate('senderId', 'username email role');

    return res.status(201).json({
      success: true,
      message: 'Message created successfully',
      data: message,
    });
  } catch (error) {
    console.error('❌ Error creating message:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while creating message',
    });
  }
};
