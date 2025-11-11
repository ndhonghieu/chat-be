// src/apps/controllers/chatController.js
import mongoose from 'mongoose';
import { Room } from '../models/Room.js';
import { User } from '../models/User.js';
import { Message } from '../models/Message.js';

/**
 * POST /api/chat/room
 * Tạo room mới
 */
export const createRoom = async (req, res) => {
  try {
    const { participants = [] } = req.body;
    const { userId, role, isGuest } = req.user || {};

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    // Khởi tạo biến logic
    let newParticipants = [];
    let assignedStaff = null;
    let message = '';
    let availableStaff = [];

    // TENANT
    if (role === 'tenant' && userId && !isGuest) {
      availableStaff = await User.find({
        role: 'staff',
        status: 'available',
        workday: { $gte: startOfDay, $lte: endOfDay },
      });

      assignedStaff = availableStaff.length > 0 ? availableStaff[0] : null;

      newParticipants.push({
        userId: new mongoose.Types.ObjectId(userId),
        role: 'tenant',
      });

      if (assignedStaff) {
        newParticipants.push({ userId: assignedStaff._id, role: 'staff' });
        message = `Room created and staff (${assignedStaff.name}) assigned successfully`;
      } else {
        message = 'Room created, waiting for available staff';
      }
    }
    // GUEST
    else if (role === 'tenant' && isGuest) {
      const randomUserId = new mongoose.Types.ObjectId();
      newParticipants.push({
        userId: randomUserId,
        role: 'tenant',
        isGuest: true,
      });

      availableStaff = await User.find({
        role: 'staff',
        status: 'available',
        workday: { $gte: startOfDay, $lte: endOfDay },
      });

      if (availableStaff.length > 0) {
        assignedStaff = availableStaff[0];
        newParticipants.push({ userId: assignedStaff._id, role: 'staff' });
        message = `Guest room created and staff (${assignedStaff.name}) assigned successfully`;
      } else {
        message = 'Guest room created, waiting for available staff';
      }
    }
    // STAFF
    else if (role === 'staff') {
      const invitedUsers = await User.find({
        _id: { $in: participants },
        role: { $in: ['tenant', 'host'] },
      });

      if (invitedUsers.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'No valid tenant or host to add to the room',
        });
      }

      invitedUsers.forEach((u) => {
        newParticipants.push({ userId: u._id, role: u.role });
      });

      newParticipants.push({ userId: new mongoose.Types.ObjectId(userId), role: 'staff' });
      message = `Room created with ${invitedUsers.length} participant(s) added.`;
    }
    // HOST
    else if (role === 'host') {
      availableStaff = await User.find({
        role: 'staff',
        status: 'available',
        workday: { $gte: startOfDay, $lte: endOfDay },
      });

      newParticipants.push({ userId: new mongoose.Types.ObjectId(userId), role: 'host' });

      if (availableStaff.length > 0) {
        assignedStaff = availableStaff[0];
        newParticipants.push({ userId: assignedStaff._id, role: 'staff' });
        message = `Room created and staff (${assignedStaff.name}) assigned successfully`;
      } else {
        message = 'Room created, waiting for available staff';
      }
    }

    if (newParticipants.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid request or unsupported role for creating room',
      });
    }

    if (newParticipants.length > 3) {
      return res.status(400).json({
        success: false,
        message: 'Room cannot have more than 3 participants',
      });
    }

    const roomCode = `ROOM-${Date.now()}`;
    const room = await Room.create({
      roomCode,
      participants: newParticipants,
      createdBy: userId || newParticipants[0].userId,
      status: assignedStaff ? 'active' : 'waiting',
    });

    if (assignedStaff) {
      await User.updateOne({ _id: assignedStaff._id }, { status: 'busy' });
    }

    return res.status(201).json({
      success: true,
      message,
      data: room,
    });
  } catch (err) {
    console.error('❌ Error creating room:', err);
    res.status(500).json({
      success: false,
      message: 'Server error creating room',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined,
    });
  }
};

/**
 * GET /api/chat/room/:roomId
 * Lấy thông tin chi tiết của room
 * Note: Staff/Host tự động được thêm vào room khi join qua Socket
 */
export const getRoomInfo = async (req, res) => {
  try {
    const { roomId } = req.params;
    const user = req.user;
    const userId = user.userId || user._id;

    // Validate roomId
    if (!roomId) {
      return res.status(400).json({
        success: false,
        message: 'roomId is required',
      });
    }

    // Tìm room
    const room = await Room.findOne({ roomCode: roomId })
      .populate('participants.userId', 'username email role avatar')
      .populate('createdBy', 'username email role');

    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    // ✅ Kiểm tra quyền truy cập theo role
    const isParticipant = room.participants.some(
      (p) => p.userId && p.userId._id && p.userId._id.toString() === userId.toString(),
    );

    // Logic phân quyền:
    // - Host: Có quyền xem mọi room
    // - Staff: Có quyền xem mọi room (để có thể join hỗ trợ)
    // - Tenant: Chỉ được xem room mình tham gia
    const hasAccess = user.role === 'host' || user.role === 'staff' || isParticipant;

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this room',
      });
    }

    // ========================================
    // ✅ PHÂN TÍCH TRẠNG THÁI ROOM
    // ========================================
    const participantCount = room.participants.length;
    const roles = room.participants.map((p) => p.role);

    // Kiểm tra có các role nào trong room
    const hasHost = roles.includes('host');
    const hasStaff = roles.includes('staff');
    const hasTenant = roles.includes('tenant');

    // Xác định loại chat
    let chatType = 'unknown';
    let status = 'active';

    if (participantCount === 1 && hasTenant) {
      chatType = 'waiting';
      status = 'waiting_for_staff'; // Tenant đang chờ Staff
    } else if (participantCount === 2 && hasTenant && hasStaff) {
      chatType = '1-1'; // Tenant - Staff
      status = 'active'; // Có thể cần host nếu có vấn đề
    } else if (participantCount === 3 && hasTenant && hasStaff && hasHost) {
      chatType = 'group'; // Tenant - Staff - Host
      status = 'host_supporting'; // Host đang hỗ trợ
    } else if (participantCount === 2 && hasHost) {
      chatType = '1-1-with-host';
    } else {
      chatType = 'custom';
    }

    // ✅ Xử lý createdBy null
    const createdByData = room.createdBy
      ? {
        userId: room.createdBy._id,
        username: room.createdBy.username,
        email: room.createdBy.email,
        role: room.createdBy.role,
      }
      : null;

    // ✅ Xử lý participants với null check
    const participantsData = room.participants
      .filter((p) => p.userId && p.userId._id) // Lọc bỏ participant không hợp lệ
      .map((p) => ({
        userId: p.userId._id,
        username: p.userId.username,
        email: p.userId.email,
        role: p.role,
        avatar: p.userId.avatar || null,
      }));

    // Trả về thông tin đầy đủ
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
  } catch (error) {
    console.error('❌ Error getting room info:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while fetching room info',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

/**
 * GET /api/chat/rooms
 * Lấy danh sách rooms của user hiện tại
 */
export const getUserRooms = async (req, res) => {
  try {
    const user = req.user;
    const userId = user.userId || user._id;
    const role = user.role;
    const userObjectId = new mongoose.Types.ObjectId(userId);

    if (!role || !['host', 'staff', 'tenant'].includes(role)) {
      return res.status(403).json({
        success: false,
        message: 'Invalid user role',
      });
    }

    let query;
    if (role === 'host') {
      query = {};
    } else {
      query = {
        'participants.userId': userObjectId,
      };
    }

    const rooms = await Room.find(query)
      .populate('participants.userId', 'username email role')
      .populate('createdBy', 'username email role')
      .sort({ updatedAt: -1 });

    const roomsData = await Promise.all(
      rooms.map(async (room) => {
        const participantCount = room.participants.length;

        let chatType = 'unknown';
        if (participantCount === 1) chatType = 'waiting';
        else if (participantCount === 2) chatType = '1-1';
        else if (participantCount === 3) chatType = 'group';

        // ✅ FIX: Đếm unread dựa vào seenBy
        const unreadCount = await Message.countDocuments({
          roomCode: room.roomCode,
          senderId: { $ne: userObjectId },
          'seenBy.userId': { $ne: userObjectId },
        });

        const lastMessage = await Message.findOne({
          roomCode: room.roomCode,
        })
          .sort({ createdAt: -1 })
          .populate('senderId', 'username role')
          .lean();

        return {
          roomCode: room.roomCode,
          chatType,
          participantCount,
          unreadCount,
          lastMessage: lastMessage
            ? {
              content:
                lastMessage.content.substring(0, 50) +
                (lastMessage.content.length > 50 ? '...' : ''),
              sender: {
                username: lastMessage.senderId?.username || 'Unknown',
                role: lastMessage.senderId?.role || 'tenant',
              },
              timestamp: lastMessage.createdAt,
            }
            : null,
          participants: room.participants
            .filter((p) => p.userId && p.userId._id)
            .map((p) => ({
              userId: p.userId._id,
              username: p.userId.username,
              role: p.role,
            })),
          createdAt: room.createdAt,
          updatedAt: room.updatedAt,
        };
      }),
    );

    return res.status(200).json({
      success: true,
      data: {
        rooms: roomsData,
        total: roomsData.length,
      },
    });
  } catch (error) {
    console.error('❌ Error getting user rooms:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while fetching rooms',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};
