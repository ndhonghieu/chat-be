// server.js
import http from 'http';
import dotenv from 'dotenv';
import app from './app.js';
import { connectDB } from './config/db.js';
import { initSocketServer } from './config/socket.js';
import { connectRedis } from './config/redis.js';
import { logger } from './apps/lib/logger.js';
import { initRateLimiters } from './apps/middlewares/rateLimit.js';

// Load environment variables
dotenv.config();

// Create HTTP server
const server = http.createServer(app);
const PORT = process.env.PORT || 4000;

const startServer = async () => {
  await connectDB();

  let redisReady = false;
  try {
    await connectRedis();
    redisReady = true;
  } catch (err) {
    logger.warn('Redis unavailable, rate limiting disabled', { error: err.message });
  }

  if (redisReady) {
    try {
      initRateLimiters();
      logger.info('Rate limiters initialized');
    } catch (err) {
      logger.warn('Rate limiters init failed', { error: err.message });
    }
  }

  await initSocketServer(server, app);
  server.listen(PORT, () => {
    console.log(`🚀 Server is running on port ${PORT}`);
    console.log(`🔌 Socket.IO is ready with JWT authentication`);
    console.log(`📡 Listening at http://localhost:${PORT}`);
  });
};

startServer();

export default server;
