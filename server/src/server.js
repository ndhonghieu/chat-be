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

// Connect to MongoDB
await connectDB();

// Connect to Redis
await connectRedis();

// Initialize Socket.IO with authentication
await initSocketServer(server);
initRateLimiters();

// Start server
const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
});

export default server;
