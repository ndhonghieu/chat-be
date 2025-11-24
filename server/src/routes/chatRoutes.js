import express from 'express';
import { authenticate } from '../apps/middlewares/auth.js';
import {
  getMessagesByRoomId,
  createMessage,
  markMessagesAsSeen,
  getUnreadCount,
  markAllMessagesAsSeen,
} from '../apps/controllers/messageController.js';
import {
  createRoom,
  getRoomInfo,
  getUserRooms,
  getUserConversations,
} from '../apps/controllers/chatController.js';
import { authOrGuest } from '../apps/middlewares/authOrGuest.js';

const router = express.Router();

// POST /api/chat/room - Tạo room mới
router.post('/room', authOrGuest, createRoom);

// GET /api/chat/rooms - Lấy danh sách rooms của user
router.get('/rooms/:userId', authOrGuest, getUserRooms);

// GET /api/chat/room/:roomId - Lấy thông tin room (sau khi join qua Socket)
router.get('/room/:roomId', authOrGuest, getRoomInfo);

// GET /api/chat/conversations/:userId
router.get('/conversations/:userId', authOrGuest, getUserConversations);

// GET /api/chat/room/:roomId/messages - Lấy lịch sử tin nhắn
router.get('/room/:roomId/messages', authOrGuest, getMessagesByRoomId);

// POST /api/chat/room/:roomId/messages - Tạo tin nhắn (optional, nên dùng Socket)
router.post('/room/:roomId/messages', authOrGuest, createMessage);

// PUT /api/chat/room/:roomId/messages/seen Mark messages as seen (REST API)
router.put('/room/:roomId/messages/seen', authenticate, markMessagesAsSeen);

// GET /api/chat/room/:roomId/unread-count Get unread count
router.get('/room/:roomId/unread-count', authenticate, getUnreadCount);

// POST /api/chat/messages/read/:roomId
router.get('/messages/read/:roomId', authOrGuest, markAllMessagesAsSeen);

export default router;
