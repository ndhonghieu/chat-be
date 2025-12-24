import express from 'express';
import { authenticate } from '../apps/middlewares/auth.js';
import {
  getMessagesByRoomId,
  createMessage,
  markMessagesAsSeen,
  getUnreadCount,
  markRead,
  getMessageEditHistory,
} from '../apps/controllers/messageController.js';
import {
  createRoom,
  getRoomInfo,
  getUserConversations,
  countUnseenAll,
} from '../apps/controllers/chatController.js';
import { getRateLimiters } from '../apps/middlewares/rateLimit.js';

const router = express.Router();

/**
 * Helper wrapper để lấy limiter runtime
 */
const withLimiter = (limiterName) => (req, res, next) => {
  const limiters = getRateLimiters();
  return limiters[limiterName](req, res, next);
};

// POST /api/chat/room - Tạo room mới
router.post('/room', authenticate, withLimiter('createRoomLimiter'), createRoom);

// GET /api/chat/room/:roomId - Lấy thông tin room (sau khi join qua Socket)
router.get('/room/:roomId', authenticate, getRoomInfo);

// GET /api/chat/conversations/:userId - Lấy danh sách conversations/rooms của user
router.get('/conversations/:userId', authenticate, getUserConversations);

// GET /api/chat/room/:roomId/messages - Lấy lịch sử tin nhắn
router.get('/room/:roomId/messages', authenticate, withLimiter('getMessagesLimiter'), getMessagesByRoomId);

// POST /api/chat/room/:roomId/messages - Tạo tin nhắn (optional, nên dùng Socket)
router.post('/room/:roomId/messages', authenticate, withLimiter('createMessageLimiter'), createMessage);

// PUT /api/chat/room/:roomId/messages/seen - Mark messages as seen (REST API)
router.put('/room/:roomId/messages/seen', authenticate, markMessagesAsSeen);

// GET /api/chat/room/:roomId/unread-count - Get unread count for a single room
router.get('/room/:roomId/unread-count', authenticate, getUnreadCount);

// GET /api/chat/unseen/total/:userId - Tổng số tin chưa đọc trên tất cả phòng (bắt buộc JWT)
router.get('/unseen/total/:userId', authenticate, countUnseenAll);

// POST /api/chat/messages/read/:roomId - Mark all messages in a room as seen (kept as GET in current codebase)
router.get('/messages/read/:roomId', authenticate, markRead);

// GET /api/chat/room/:roomCode/messages/:messageId/history
router.get('/room/:roomCode/messages/:messageId/history', authenticate, getMessageEditHistory);

export default router;
