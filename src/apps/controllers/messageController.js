import { asyncHandler } from '../middlewares/errorHandler.js';
import { ApiError } from '../lib/ApiError.js';
import { ApiResponse } from '../lib/ApiResponse.js';
import { Room } from '../models/Room.js';
import {
  getMessagesService,
  createMessageService,
  markMessagesAsSeenService,
  markAllAsSeenService,
  getRoomUnreadCountService,
  getMessageEditHistoryService,
  searchMessagesService,
} from '../services/message.service.js';

/**
 * GET /api/chat/room/:roomId/messages
 */
export const getMessagesByRoomId = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const { user } = req;

  if (!roomId) throw ApiError.missingFields(['roomId']);

  const userId = user.userId || user._id;

  const data = await getMessagesService({
    roomCode: roomId,
    userId,
    role: user.role,
    cursor: req.query.cursor,
    limit: req.query.limit,
  });

  return ApiResponse.ok(res, data);
});

/**
 * POST /api/chat/room/:roomId/messages
 */
export const createMessage = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const { content, type = 'text', imageUrl } = req.body;
  const { user } = req;

  if (!user) throw ApiError.unauthorized();

  const userId = user.userId || user._id;
  if (!userId) throw ApiError.missingUserId();
  if (!roomId || !content) throw ApiError.missingFields(['roomId', 'content']);

  const io = req.app.get('io');

  const data = await createMessageService({
    roomCode: roomId,
    userId,
    user,
    content,
    type,
    imageUrl,
    io,
  });

  return ApiResponse.created(res, data, 'Message created successfully');
});

/**
 * POST /api/chat/room/:roomId/messages/seen
 */
export const markMessagesAsSeen = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const { messageIds } = req.body;
  const { user } = req;

  if (!roomId || !messageIds || !Array.isArray(messageIds)) {
    throw ApiError.missingFields(['roomId', 'messageIds']);
  }

  const userId = user.userId || user._id;

  const result = await markMessagesAsSeenService({
    roomCode: roomId,
    messageIds,
    userId,
    userName: user.name || user.username,
  });

  return ApiResponse.ok(res, { ...result, messageIds }, 'Messages marked as seen');
});

/**
 * PUT /api/chat/room/:roomId/messages/read-all
 */
export const markRead = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const { user } = req;
  const userId = user.userId || user._id;

  const result = await markAllAsSeenService({
    roomCode: roomId,
    userId,
    userName: user.name || user.username,
  });

  return ApiResponse.ok(res, result, 'All messages marked as seen');
});

/**
 * GET /api/chat/room/:roomId/unread
 */
export const getUnreadCount = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const { user } = req;
  const userId = user.userId || user._id;

  const data = await getRoomUnreadCountService({ roomCode: roomId, userId });

  return ApiResponse.ok(res, data);
});

/**
 * GET /api/chat/room/:roomCode/messages/:messageId/history
 */
export const getMessageEditHistory = asyncHandler(async (req, res) => {
  const { messageId } = req.params;
  const { user } = req;
  const userId = user.userId || user._id;

  const data = await getMessageEditHistoryService({
    messageId,
    userId,
    role: user.role,
  });

  return ApiResponse.ok(res, data);
});

/**
 * GET /api/chat/room/:roomId/messages/search
 */
export const searchMessages = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const { keyword, limit } = req.query;
  const { user } = req;

  if (!roomId) throw ApiError.missingFields(['roomId']);
  if (!keyword?.trim()) return ApiResponse.ok(res, { messages: [], total: 0 });

  const userId = user.userId || user._id;

  const data = await searchMessagesService({
    roomCode: roomId,
    userId,
    role: user.role,
    keyword,
    limit,
  });

  return ApiResponse.ok(res, data);
});
