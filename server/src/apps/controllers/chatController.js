import { asyncHandler } from '../middlewares/errorHandler.js';
import { ApiError } from '../lib/ApiError.js';
import { ApiResponse } from '../lib/ApiResponse.js';
import {
  createRoomService,
  getUserConversationsService,
  getRoomInfoService,
  countUnseenService,
  getWaitingRoomsService,
  acceptRoomService,
  inviteParticipantService,
  softDeleteRoomService,
  archiveRoomService,
  unarchiveRoomService,
  restoreDeletedRoomService,
} from '../services/room.service.js';
import { User } from '../models/User.js';

/**
 * POST /api/chat/room
 */
export const createRoom = asyncHandler(async (req, res) => {
  const { participants = [], branchId, avatarMap = {} } = req.body || {};
  const { user } = req;

  if (!user) throw ApiError.unauthorized();

  const io = req.app.get('io');
  const result = await createRoomService({ participants, user, io, branchId, avatarMap });

  return result.isExisting
    ? ApiResponse.ok(
        res,
        {
          room: result.room,
          initialMessage: result.initialMessage,
          isExisting: true,
        },
        result.message,
      )
    : ApiResponse.created(
        res,
        {
          room: result.room,
          initialMessage: result.initialMessage,
          isExisting: false,
        },
        result.message,
      );
});

/**
 * GET /api/chat/room/:roomId
 */
export const getRoomInfo = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const { user } = req;

  if (!roomId) throw ApiError.missingFields(['roomId']);

  const data = await getRoomInfoService({
    roomCode: roomId,
    userId: user.userId,
    role: user.role,
  });

  return ApiResponse.ok(res, data);
});

/**
 * GET /api/chat/conversations
 */
export const getUserConversations = asyncHandler(async (req, res) => {
  const { user } = req;
  const filter = req.query.filter || 'active';

  const data = await getUserConversationsService({
    userId: user.userId,
    role: user.role,
    filter,
  });

  return ApiResponse.ok(res, { userId: user.userId, ...data });
});

/**
 * GET /api/chat/unseen/total/:userId
 */
export const countUnseenAll = asyncHandler(async (req, res) => {
  const { userId: paramUserId } = req.params;
  const tokenUserId = req.user?.userId || req.user?._id;

  if (!tokenUserId) throw ApiError.unauthorized();
  if (!paramUserId) throw ApiError.missingFields(['userId']);

  if (tokenUserId !== paramUserId && !['Host', 'Staff'].includes(req.user?.role)) {
    throw ApiError.forbidden();
  }

  const totalUnseen = await countUnseenService({ userId: paramUserId });

  return ApiResponse.ok(res, { totalUnseen });
});

/**
 * GET /api/chat/queue — Staff xem danh sách phòng đang chờ
 */
export const getQueueRooms = asyncHandler(async (req, res) => {
  const { user } = req;

  if (user.role !== 'Staff') throw ApiError.staffOnly();

  // branchId của Staff lưu trong User model
  const staffUser = await User.findById(user.userId).lean();
  const branchIds = staffUser?.branchId
    ? Array.isArray(staffUser.branchId)
      ? staffUser.branchId
      : [staffUser.branchId]
    : [];

  const rooms = await getWaitingRoomsService({ branchIds });

  return ApiResponse.ok(res, { rooms, total: rooms.length });
});

/**
 * POST /api/chat/room/:roomCode/accept — Staff accept phòng waiting
 */
export const acceptRoom = asyncHandler(async (req, res) => {
  const { roomCode } = req.params;
  const { user } = req;

  if (!roomCode) throw ApiError.missingFields(['roomCode']);

  const room = await acceptRoomService({ roomCode, user });

  const io = req.app.get('io');
  if (io) {
    io.to(roomCode).emit('room_accepted', {
      roomCode,
      staff: { userId: user.userId, name: user.name, role: 'Staff' },
      timestamp: new Date(),
    });
    io.emit('queue_room_taken', { roomCode });
  }

  return ApiResponse.ok(res, { room }, 'Room accepted successfully');
});

export const inviteParticipant = asyncHandler(async (req, res) => {
  const { roomCode } = req.params;
  const { participantIds } = req.body;

  // ← destructure room + systemMessages từ service
  const { room, systemMessages } = await inviteParticipantService({
    roomCode,
    participantIds,
    user: req.user,
  });

  const io = req.app.get('io');
  if (io) {
    // Emit room_updated cho tất cả participants
    for (const participant of room.participants) {
      io.to(`user:${participant.userId}`).emit('room_updated', {
        roomCode,
        participants: room.participants,
        updatedBy: { userId: req.user.userId, name: req.user.name },
      });
    }

    // ← Emit system messages dùng data vừa tạo, không query lại
    for (const sysMsg of systemMessages) {
      const normalizedMsg = {
        messageId: sysMsg._id.toString(),
        _id: sysMsg._id.toString(),
        roomCode,
        senderId: 'system',
        content: sysMsg.content,
        type: 'system',
        timestamp: sysMsg.createdAt,
        createdAt: sysMsg.createdAt,
      };
      for (const participant of room.participants) {
        io.to(`user:${participant.userId}`).emit('new_message', normalizedMsg);
      }
    }

    // Notify người được mời
    for (const participantId of participantIds) {
      io.to(`user:${participantId}`).emit('room_invited', {
        roomCode,
        invitedBy: { userId: req.user.userId, name: req.user.name },
        participants: room.participants,
      });
    }
  }

  return ApiResponse.ok(res, { room }, 'Invited successfully');
});

export const softDeleteRoom = asyncHandler(async (req, res) => {
  const { roomCode } = req.params;
  const userId = req.user.userId;
  const result = await softDeleteRoomService({ roomCode, userId });
  return ApiResponse.ok(res, result, 'Room deleted');
});

export const archiveRoom = asyncHandler(async (req, res) => {
  const { roomCode } = req.params;
  const userId = req.user.userId;
  const result = await archiveRoomService({ roomCode, userId });
  return ApiResponse.ok(res, result, 'Room archived');
});

export const unarchiveRoom = asyncHandler(async (req, res) => {
  const { roomCode } = req.params;
  const userId = req.user.userId;
  await unarchiveRoomService({ roomCode, userId });
  return ApiResponse.ok(res, { success: true }, 'Room unarchived');
});

export const restoreDeletedRoom = asyncHandler(async (req, res) => {
  const { roomCode } = req.params;
  const userId = req.user.userId;
  await restoreDeletedRoomService({ roomCode, userId });
  return ApiResponse.ok(res, { success: true }, 'Room restored');
});
