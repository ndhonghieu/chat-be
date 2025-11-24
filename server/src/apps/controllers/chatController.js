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
    const { participants = [] } = req.body || {};
    const { user } = req;
    const { role, userId } = user;

    if (!user) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    // ==========================
    // 🔍 DEBUG USER / STAFF (THÊM MỚI)
    // ==========================
    const totalUsers = await User.countDocuments({});
    const staffOnly = await User.find({ role: 'staff' });

    console.log('👤 Total users in THIS DB =', totalUsers);
    console.log(
      '👤 Staff records in THIS DB =',
      staffOnly.map((s) => ({
        id: s._id.toString(),
        username: s.username,
        status: s.status,
      })),
    );

    // Khởi tạo biến logic (GIỮ NGUYÊN)
    let newParticipants = [];
    let message = '';

    const availableStaff = await User.find({
      role: 'staff',
      status: 'available',
      workday: { $gte: startOfDay, $lte: endOfDay },
    });

    const assignedStaff = availableStaff.length > 0 ? availableStaff[0] : null;

    // Log thêm về availableStaff & assignedStaff (THÊM MỚI)
    console.log('👔 availableStaff length =', availableStaff.length);
    console.log(
      '👔 availableStaff list =',
      availableStaff.map((s) => ({
        id: s._id.toString(),
        username: s.username,
        status: s.status,
        workday: s.workday,
      })),
    );
    console.log(
      '👔 assignedStaff =',
      assignedStaff
        ? {
            id: assignedStaff._id.toString(),
            username: assignedStaff.username,
            status: assignedStaff.status,
          }
        : null,
    );

    switch (role) {
      case 'tenant':
        newParticipants.push(user);
        if (assignedStaff) {
          newParticipants.push({
            userId: assignedStaff._id,
            name: assignedStaff.name,
            role: 'staff',
          });
          message = `Room created and staff (${assignedStaff.name}) assigned successfully`;
        } else {
          message = 'Room created, waiting for available staff';
        }
        break;
      case 'staff':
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
          newParticipants.push({
            userId: u._id,
            name: u.name,
            role: u.role,
          });
        });

        newParticipants.push(user);
        message = `Room created with ${invitedUsers.length} participant(s) added.`;
        break;
      case 'host':
        newParticipants.push(user);
        if (assignedStaff) {
          newParticipants.push({
            userId: assignedStaff._id,
            name: assignedStaff.name,
            role: 'staff',
          });
          message = `Room created and staff (${assignedStaff.name}) assigned successfully`;
        } else {
          message = 'Room created, waiting for available staff';
        }
        break;
      default:
        return res
          .status(400)
          .json({ success: false, message: 'Unsupported role for creating room' });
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

    const SYSTEM_USER_ID = new mongoose.Types.ObjectId('000000000000000000000000');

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
    room.lastMessage = message;
    await room.save();

    return res.status(201).json({
      success: true,
      message,
      data: responseData,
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
      .populate('participants.userId', 'username name email role avatar')
      .populate('createdBy', 'username name email role');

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
          name: room.createdBy.name,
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
        name: p.userId.name,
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
      .populate('participants.userId', 'username name email role')
      .populate('createdBy', 'username name email role')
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
          .populate('senderId', 'username name role')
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
                  name: lastMessage.senderId?.name || 'Unknown',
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
              nsme: p.userId.name,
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

/**
 * GET /api/chat/conversations/:userId
 * Lấy danh sách tất cả các phòng chat của người dùng với lastMessage và unseenCount
 */
export const getUserConversations = async (req, res) => {
  try {
    const { userId } = req.params;
    const currentUser = req.user;
    const currentUserId = currentUser.userId || currentUser._id;

    // Validation
    if (!userId) {
      return res.status(400).json({
        success: false,
        message: 'userId is required',
      });
    }

    // Authorization: Chỉ cho phép user xem conversations của chính mình
    // Hoặc host/staff có thể xem của người khác
    if (
      userId.toString() !== currentUserId.toString() &&
      !['host', 'staff'].includes(currentUser.role)
    ) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to view these conversations',
      });
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);

    // Tìm tất cả rooms mà user tham gia
    const rooms = await Room.find({
      'participants.userId': userObjectId,
    })
      .populate('participants.userId', 'username name email role avatar')
      .populate('createdBy', 'username name email role')
      .sort({ updatedAt: -1 })
      .lean();

    // Xử lý từng room để lấy lastMessage và unseenCount
    const conversations = await Promise.all(
      rooms.map(async (room) => {
        const roomCode = room.roomCode;

        // 1. Lấy tin nhắn cuối cùng
        const lastMessage = await Message.findOne({
          roomCode,
        })
          .sort({ createdAt: -1 })
          .populate('senderId', 'username name role avatar')
          .lean();

        // 2. Đếm số tin nhắn chưa đọc (unseenCount)
        // Tin nhắn chưa đọc = tin nhắn không phải do user gửi + user chưa có trong seenBy
        const unseenCount = await Message.countDocuments({
          roomCode,
          senderId: { $ne: userObjectId },
          'seenBy.userId': { $ne: userObjectId },
        });

        // 3. Xác định loại chat
        const participantCount = room.participants.length;
        const roles = room.participants.map((p) => p.role);

        let chatType = 'unknown';
        if (participantCount === 1) chatType = 'waiting';
        else if (participantCount === 2) chatType = '1-1';
        else if (participantCount === 3) chatType = 'group';

        // 4. Lấy thông tin participants (loại bỏ những participant không hợp lệ)
        const participants = room.participants
          .filter((p) => p.userId && p.userId._id)
          .map((p) => ({
            userId: p.userId._id,
            username: p.userId.username,
            name: p.userId.name,
            role: p.role,
            avatar: p.userId.avatar || null,
          }));

        // 5. Format lastMessage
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
                    name: lastMessage.senderId.name,
                    role: lastMessage.senderId.role,
                    avatar: lastMessage.senderId.avatar || null,
                  }
                : null,
              timestamp: lastMessage.createdAt,
              isSeen: lastMessage.isSeen || false,
            }
          : null;

        return {
          roomCode,
          chatType,
          status: room.status || 'active',
          participantCount,
          participants,
          lastMessage: lastMessageData,
          unseenCount,
          createdBy: room.createdBy
            ? {
                userId: room.createdBy._id,
                username: room.createdBy.username,
                name: room.createdBy.name,
                role: room.createdBy.role,
              }
            : null,
          createdAt: room.createdAt,
          updatedAt: room.updatedAt,
        };
      }),
    );

    // Sắp xếp: Rooms có tin nhắn chưa đọc lên đầu, sau đó theo thời gian cập nhật
    conversations.sort((a, b) => {
      if (a.unseenCount > 0 && b.unseenCount === 0) return -1;
      if (a.unseenCount === 0 && b.unseenCount > 0) return 1;
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    });

    return res.status(200).json({
      success: true,
      message: 'Conversations retrieved successfully',
      data: {
        userId,
        conversations,
        total: conversations.length,
        totalUnseen: conversations.reduce((sum, conv) => sum + conv.unseenCount, 0),
      },
    });
  } catch (error) {
    console.error('❌ Error getting user conversations:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while fetching conversations',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};
