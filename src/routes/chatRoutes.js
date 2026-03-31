// routes/chatRoutes.js
import express from 'express';
import { authenticate } from '../apps/middlewares/auth.js';
import {
  getMessagesByRoomId,
  createMessage,
  markMessagesAsSeen,
  getUnreadCount,
  markRead,
  getMessageEditHistory,
  searchMessages,
} from '../apps/controllers/messageController.js';
import {
  createRoom,
  getRoomInfo,
  getUserConversations,
  countUnseenAll,
  getQueueRooms,
  acceptRoom,
  inviteParticipant,
  softDeleteRoom,
  archiveRoom,
  unarchiveRoom,
  restoreDeletedRoom,
} from '../apps/controllers/chatController.js';
import { getRateLimiters } from '../apps/middlewares/rateLimit.js';

const router = express.Router();

/**
 * Helper wrapper để lấy limiter runtime, handle gracefully
 */
const withLimiter = (limiterName) => (req, res, next) => {
  try {
    const limiters = getRateLimiters();
    return limiters[limiterName](req, res, next);
  } catch {
    return next(); // ← bypass nếu chưa init
  }
};

// POST /api/chat/room - Tạo room mới
router.post('/room', authenticate, withLimiter('createRoomLimiter'), createRoom);

// GET /api/chat/room/:roomId - Lấy thông tin room (sau khi join qua Socket)
router.get('/room/:roomId', authenticate, getRoomInfo);

// GET /api/chat/conversations - Lấy danh sách conversations/rooms của user
router.get('/conversations', authenticate, getUserConversations);

// GET /api/chat/room/:roomId/messages - Lấy lịch sử tin nhắn
router.get(
  '/room/:roomId/messages',
  authenticate,
  withLimiter('getMessagesLimiter'),
  getMessagesByRoomId,
);

// POST /api/chat/room/:roomId/messages - Tạo tin nhắn (optional, nên dùng Socket)
router.post(
  '/room/:roomId/messages',
  authenticate,
  withLimiter('createMessageLimiter'),
  createMessage,
);

// PUT /api/chat/room/:roomId/messages/seen - Mark messages as seen (REST API)
router.put('/room/:roomId/messages/seen', authenticate, markMessagesAsSeen);

// GET /api/chat/room/:roomId/unread-count - Get unread count for a single room
router.get('/room/:roomId/unread-count', authenticate, getUnreadCount);

// GET /api/chat/unseen/total/:userId - Tổng số tin chưa đọc trên tất cả phòng (bắt buộc JWT)
router.get('/unseen/total/:userId', authenticate, countUnseenAll);

// POST /api/chat/messages/read/:roomId - Mark all messages in a room as seen (kept as GET in current codebase)
router.put('/messages/read/:roomId', authenticate, markRead);

// GET /api/chat/room/:roomCode/messages/:messageId/history
router.get('/room/:roomCode/messages/:messageId/history', authenticate, getMessageEditHistory);

router.get('/queue', authenticate, getQueueRooms);
// accept room request by tenant and join room
router.post('/room/:roomCode/accept', authenticate, acceptRoom);
// staff or manager invivte manage or host to room has staff and tenant
router.post('/room/:roomCode/invite', authenticate, inviteParticipant);

router.delete('/room/:roomCode', authenticate, softDeleteRoom);
router.put('/room/:roomCode/archive', authenticate, archiveRoom);
router.put('/room/:roomCode/unarchive', authenticate, unarchiveRoom);
router.put('/room/:roomCode/restore', authenticate, restoreDeletedRoom);
router.get('/room/:roomId/messages/search', authenticate, searchMessages);

export default router;
