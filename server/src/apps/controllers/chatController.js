import mongoose from 'mongoose';
import { Room } from '../models/Room.js';
import { User } from '../models/User.js';
import { Message } from '../models/Message.js';
import { checkRoomAccess } from '../lib/roomAccess.js';

/**
 * POST /api/chat/room
 * Tạo room mới
 */
export const createRoom = async (req, res) => {
  try {
    const { participants = [] } = req.body || {};
    const { user } = req;
    const { role, userId } = user;
    let invitedUsers = [];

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
    const staffOnly = await User.find({ role: 'Staff' });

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
      role: 'Staff',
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
          id: assignedStaff._id,
          username: assignedStaff.username,
          status: assignedStaff.status,
        }
        : null,
    );

    switch (role) {
      case 'User':
        newParticipants.push({
          userId: user.userId,
          name: user.name,
          role: user.role,
          isGuest: user.isGuest
        });
        if (assignedStaff) {
          newParticipants.push({
            userId: assignedStaff._id,
            name: assignedStaff.name,
            role: 'Staff',
          });
          message = `Room created and staff (${assignedStaff.name}) assigned successfully`;
        } else {
          message = 'Room created, waiting for available staff';
        }
        break;
      case 'Staff':
        invitedUsers = await User.find({
          _id: { $in: participants },
          role: { $in: ['User', 'Host', 'Manager'] },
        });

        if (invitedUsers.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'No valid user to add to the room',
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
      case 'Host':
        newParticipants.push(user);
        invitedUsers = await User.find({
          _id: { $in: participants },
          role: { $in: ['User', 'Staff', 'Manager'] },
        });

        if (invitedUsers.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'No valid user to add to the room',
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
      case 'Manager':
        invitedUsers = await User.find({
          _id: { $in: participants },
          role: { $in: ['User', 'Host', 'Staff'] },
        });

        if (invitedUsers.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'No valid user to add to the room',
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

    // Validate roomId
    if (!roomId) {
      return res.status(400).json({
        success: false,
        message: 'roomId is required',
      });
    }

    // Tìm room
    const room = await Room.findOne({ roomCode: roomId })

    if (!room) {
      return res.status(404).json({
        success: false,
        message: 'Room not found',
      });
    }

    // Kiểm tra quyền truy cập
    const hasAccess = checkRoomAccess(roomId, user)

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
        name: room.createdBy.name,
        role: room.createdBy.role,
      }
      : null;

    // ✅ Xử lý participants với null check
    const participantsData = room.participants
      // .filter((p) => p.userId && p.userId._id) // Lọc bỏ participant không hợp lệ
      .map((p) => ({
        userId: p.userId,
        name: p.name,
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
 * GET /api/chat/conversations/:userId (route mới theo yêu cầu)
 * Lấy danh sách conversations của user
 */
export const getUserConversations = async (req, res) => {
  try {
    const user = req.user;
    const currentUserId = user.userId || user._id;

    // ✅ FIX: Validate và convert userId properly
    // let targetUserId;

    // if (req.params.userId) {
    //   // Route: /api/chat/conversations/:userId
    //   try {
    //     targetUserId = new mongoose.Types.ObjectId(req.params.userId);
    //   } catch (error) {
    //     return res.status(400).json({
    //       success: false,
    //       message: 'Invalid userId format',
    //     });
    //   }
    // } else {
    //   // Route: /api/chat/rooms (lấy từ req.user)
    //   targetUserId = mongoose.Types.ObjectId.isValid(currentUserId)
    //     ? new mongoose.Types.ObjectId(currentUserId)
    //     : currentUserId;
    // }

    // // Authorization check
    // const currentUserIdStr = currentUserId.toString
    //   ? currentUserId.toString()
    //   : String(currentUserId);
    // const targetUserIdStr = targetUserId.toString ? targetUserId.toString() : String(targetUserId);

    // if (targetUserIdStr !== currentUserIdStr) {
    //   // Chỉ host/staff mới được xem conversations của người khác
    //   if (!['Host', 'Staff'].includes(user.role)) {
    //     return res.status(403).json({
    //       success: false,
    //       message: 'You do not have permission to view these conversations',
    //     });
    //   }
    // }

    const targetUserId = req.params.userId || user.userId;

    if (targetUserId !== user.userId && !['Host', 'Staff'].includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to view these conversations',
      });
    }

    const role = user.role;

    // ✅ FIX: Use targetUserId consistently
    // const userObjectId = mongoose.Types.ObjectId.isValid(targetUserId)
    //   ? targetUserId
    //   : new mongoose.Types.ObjectId(targetUserId);

    if (!role || !['Host', 'Staff', 'User', 'Manager'].includes(role)) {
      return res.status(403).json({
        success: false,
        message: 'Invalid user role',
      });
    }

    // Query logic dựa trên role
    // let query;
    // if (role === 'Host') {
    //   query = {}; // Host xem tất cả rooms
    // } else {
    //   query = {
    //     'participants.userId': userObjectId,
    //   };
    // }

    const query =
      user.role === 'Host'
        ? {}
        : { 'participants.userId': targetUserId };

    const rooms = await Room.find(query)
      .sort({ updatedAt: -1 });

    const conversations = await Promise.all(
      rooms.map(async (room) => {
        const participantCount = room.participants.length;

        // Xác định loại chat
        let chatType = 'unknown';
        if (participantCount === 1) chatType = 'waiting';
        else if (participantCount === 2) chatType = '1-1';
        else if (participantCount === 3) chatType = 'group';

        // ✅ unseenCount: Đếm tin nhắn chưa đọc
        const unseenCount = await Message.countDocuments({
          roomCode: room.roomCode,
          senderId: { $ne: targetUserId },
          'seenBy.userId': { $ne: targetUserId },
        });

        // Tìm guest participant trong room
        const guestParticipant = room.participants.find(
          (p) => p.isGuest === true
        );

        // ✅ lastMessage: Lấy tin nhắn cuối cùng với đầy đủ thông tin
        const lastMessage = await Message.findOne({
          roomCode: room.roomCode,
        })
          .sort({ createdAt: -1 })
          .populate('senderId', 'username role avatar')
          .lean();

        // Format lastMessage response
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
                username: lastMessage.senderId.name,
                role: lastMessage.senderId.role,
                avatar: lastMessage.senderId.avatar || null,
              }
              : guestParticipant
                ? {
                  userId: guestParticipant.userId,
                  username: guestParticipant.name,
                  role: guestParticipant.role || 'User',
                  avatar: guestParticipant.avatar || null,
                }
                : {
                  username: 'System',
                  username: 'System',
                  role: 'System',
                },
            timestamp: lastMessage.createdAt,
            isSeen: lastMessage.isSeen || false,
          }
          : null;

        // Format participants (fix typo "nsme" -> "name")
        const participants = room.participants
          .filter((p) => p.userId && p.userId._id)
          .map((p) => ({
            userId: p.userId._id,
            username: p.userId.username,
            name: p.userId.name, // ✅ Fixed typo
            role: p.role,
            avatar: p.userId.avatar || null,
          }));

        return {
          roomCode: room.roomCode,
          chatType,
          status: room.status || 'active',
          participantCount,
          participants: room.participants,
          lastMessage: lastMessageData, // ✅ Improved format
          unseenCount, // ✅ Renamed from unreadCount
          createdBy: room.createdBy,
          createdAt: room.createdAt,
          updatedAt: room.updatedAt,
        };
      }),
    );

    // sor theo lastMessage.createAt
    conversations.sort((a, b) => {
      const timeA = a.lastMessage?.timestamp?.getTime() || 0;
      const timeB = b.lastMessage?.timestamp?.getTime() || 0;
      return timeB - timeA;
    });

    return res.status(200).json({
      success: true,
      message: 'Conversations retrieved successfully',
      data: {
        userId: targetUserIdStr, // ✅ FIX: Use the string version
        conversations,
        total: conversations.length,
        totalUnseen: conversations.reduce((sum, conv) => sum + conv.unseenCount, 0), // ✅ Added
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

/**
 * GET /api/chat/unseen/total/:userId
 * Đếm tổng số tin nhắn chưa đọc trên tất cả các phòng của user
 * Yêu cầu: Authorization: Bearer <token>
 * - Nếu requester là host/staff thì có thể xem tổng của user khác
 * - Nếu requester là tenant thì chỉ được xem tổng của chính họ
 */
export const countUnseenAll = async (req, res) => {
  try {
    const { userId: paramUserId } = req.params;
    const tokenUserId = req.user && (req.user.userId || req.user._id);
    const requesterRole = req.user && req.user.role;

    if (!tokenUserId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    if (!paramUserId) {
      return res.status(400).json({ success: false, message: 'userId param is required' });
    }

    // Nếu requester không phải host/staff thì chỉ cho phép xem chính họ
    if (tokenUserId !== paramUserId && !['host', 'staff'].includes(requesterRole)) {
      return res.status(403).json({ success: false, message: 'Forbidden: token user mismatch' });
    }

    // Lấy tất cả roomCodes mà user tham gia
    const rooms = await Room.find({ 'participants.userId': paramUserId }, { roomCode: 1 }).lean();
    const roomCodes = rooms.map((r) => r.roomCode).filter(Boolean);

    if (!roomCodes || roomCodes.length === 0) {
      return res.status(200).json({ success: true, totalUnseen: 0 });
    }

    // Đếm messages chưa seen: sender != user && seenBy.userId không chứa user
    const totalUnseen = await Message.countDocuments({
      roomCode: { $in: roomCodes },
      senderId: { $ne: paramUserId },
      'seenBy.userId': { $ne: paramUserId },
    });

    return res.status(200).json({ success: true, totalUnseen });
  } catch (error) {
    console.error('❌ Error countUnseenAll:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while counting unseen messages',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};
