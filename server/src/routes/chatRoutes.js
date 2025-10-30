// routes/chatRoutes.js
import express from 'express';
import { authenticate } from '../apps/middlewares/auth.js';
import { getMessagesByRoomId, createMessage } from '../apps/controllers/messageController.js';
import { createRoom } from '../apps/controllers/chatController.js';

const router = express.Router();

// ========================================
// ROOM ROUTES
// ========================================
// POST /api/chat/room - Tạo room mới
router.post('/room', authenticate, createRoom);

// ========================================
// MESSAGE ROUTES
// ========================================
// GET /api/chat/room/:roomId/messages - Lấy lịch sử tin nhắn
router.get('/room/:roomId/messages', authenticate, getMessagesByRoomId);

// POST /api/chat/room/:roomId/messages - Tạo tin nhắn (optional, có thể dùng Socket)
router.post('/room/:roomId/messages', authenticate, createMessage);

// ========================================
// FUTURE ROUTES (có thể thêm sau)
// ========================================
// GET /api/chat/rooms - Lấy danh sách rooms của user
// PUT /api/chat/room/:roomId/seen - Mark messages as seen
// DELETE /api/chat/room/:roomId/messages/:messageId - Xóa tin nhắn

export default router;
