// routes/chatRoutes.js
import express from 'express';
import { authenticate } from '../apps/middlewares/auth.js';
import { getMessagesByRoomId, createMessage } from '../apps/controllers/messageController.js';
import { createRoom, getRoomInfo, getUserRooms } from '../apps/controllers/chatController.js';

const router = express.Router();

// ========================================
// ROOM ROUTES - CHỈ ĐỌC/TẠO, KHÔNG JOIN
// ========================================
// POST /api/chat/room - Tạo room mới (chỉ Tenant)
router.post('/room', authenticate, createRoom);

// GET /api/chat/rooms - Lấy danh sách rooms của user
router.get('/rooms', authenticate, getUserRooms);

// GET /api/chat/room/:roomId - Lấy thông tin room (sau khi join qua Socket)
router.get('/room/:roomId', authenticate, getRoomInfo);

// ========================================
// MESSAGE ROUTES
// ========================================
// GET /api/chat/room/:roomId/messages - Lấy lịch sử tin nhắn
router.get('/room/:roomId/messages', authenticate, getMessagesByRoomId);

// POST /api/chat/room/:roomId/messages - Tạo tin nhắn (optional, nên dùng Socket)
router.post('/room/:roomId/messages', authenticate, createMessage);

export default router;
