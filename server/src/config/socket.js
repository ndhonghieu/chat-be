// config/socket.js
// CHỈ CHỨA CẤU HÌNH - KHÔNG CHỨA LOGIC XỬ LÝ

import { Server } from 'socket.io';
import { env } from './env.js';
import { createClient } from 'redis';
import { createAdapter } from '@socket.io/redis-adapter';
import { socketAuthMiddleware } from '../src/apps/middlewares/socketAuth.js';
import { registerChatEvents } from '../src/apps/sockets/chatSocket.js'; // ← THÊM DÒNG NÀY

/**
 * Khởi tạo và cấu hình Socket.IO server
 * @param {HttpServer} httpServer - HTTP server instance
 * @returns {Server} Socket.IO server instance
 */
export const initSocketServer = async (httpServer) => {
  // ========================================
  // 1. TẠO SOCKET.IO SERVER VỚI CORS CONFIG
  // ========================================
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || '*',
      credentials: true,
      methods: ['GET', 'POST'],
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // ========================================
  // 2. SETUP REDIS ADAPTER (Optional)
  // ========================================
  try {
    const pubClient = createClient({ url: env.REDIS_URL });
    const subClient = pubClient.duplicate();

    await Promise.all([pubClient.connect(), subClient.connect()]);
    io.adapter(createAdapter(pubClient, subClient));
    console.log('✅ Redis adapter connected');
  } catch (error) {
    console.warn('⚠️ Redis adapter failed, using memory adapter:', error.message);
  }

  // ========================================
  // 3. APPLY JWT AUTHENTICATION MIDDLEWARE
  // ========================================
  io.use(socketAuthMiddleware);

  // ========================================
  // 4. REGISTER SOCKET EVENT HANDLERS
  // ========================================
  registerChatEvents(io); // ← THÊM DÒNG NÀY

  // ========================================
  // 5. CONNECTION ERROR HANDLER
  // ========================================
  io.engine.on('connection_error', (err) => {
    console.log('❌ Connection error:', err.message);
    console.log('Context:', err.context);
  });

  console.log('🔌 Socket.IO initialized with JWT authentication');

  return io;
};
