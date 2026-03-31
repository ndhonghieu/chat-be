// config/socket.js
import { Server } from 'socket.io';
import { env } from './env.js';
import { redisClient } from './redis.js';
import { createAdapter } from '@socket.io/redis-adapter';
import { socketAuthMiddleware } from '../apps/middlewares/socketAuth.js';
import { registerChatEvents } from '../apps/sockets/index.js';
import { logger } from '../apps/lib/logger.js';

/**
 * Khởi tạo và cấu hình Socket.IO server
 * @param {HttpServer} httpServer - HTTP server instance
 * @returns {Server} Socket.IO server instance
 */
export const initSocketServer = async (httpServer, app) => {
  // ========================================
  // 1. CREATE SOCKET.IO SERVER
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

  logger.info('Socket.IO server created', {
    corsOrigin: process.env.CLIENT_URL || '*',
  });
  app.set('io', io);

  // ========================================
  // 2. SETUP REDIS ADAPTER (OPTIONAL)
  // ========================================
  try {
    const pubClient = redisClient.duplicate();
    const subClient = redisClient.duplicate();

    // ← Thêm error handler cho cả 2 client
    pubClient.on('error', (err) => {
      logger.error('Socket.IO Redis pubClient error', { error: err.message });
    });
    subClient.on('error', (err) => {
      logger.error('Socket.IO Redis subClient error', { error: err.message });
    });

    await Promise.all([pubClient.connect(), subClient.connect()]);

    io.adapter(createAdapter(pubClient, subClient));

    logger.info('Socket.IO Redis adapter connected successfully');
  } catch (error) {
    logger.warn('Socket.IO Redis adapter failed, fallback to memory adapter', {
      message: error.message,
    });
  }

  // ========================================
  // 3. APPLY JWT AUTH MIDDLEWARE
  // ========================================
  io.use(socketAuthMiddleware);
  logger.info('Socket.IO JWT authentication middleware applied');

  // ========================================
  // 4. REGISTER SOCKET EVENTS
  // ========================================
  registerChatEvents(io);
  logger.info('Socket.IO chat events registered');

  // ========================================
  // 5. CONNECTION ERROR HANDLER
  // ========================================
  io.engine.on('connection_error', (err) => {
    logger.error('Socket.IO connection error', {
      message: err.message,
      context: err.context,
      code: err.code,
    });
  });

  logger.info('Socket.IO initialized successfully');

  return io;
};
