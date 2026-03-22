import { createClient } from 'redis';
import { env } from './env.js';
import { logger } from '../apps/lib/logger.js';

export const redisClient = createClient({
  url: env.REDIS_URL,
  socket: {
    reconnectStrategy: (retries) => {
      if (retries > 3) {
        // ← Sau 3 lần thử, dừng reconnect
        console.warn('Redis reconnect failed, giving up');
        return false;
      }
      return Math.min(retries * 1000, 3000);
    },
  },
});

redisClient.on('connect', () => {
  logger.info('Redis connected successfully');
});

redisClient.on('error', (err) => {
  logger.error('Redis error', {
    error: err,
  });
});

export const connectRedis = async () => {
  if (!env.REDIS_URL) {
    logger.warn('REDIS_URL not set, skipping Redis connection');
    return;
  }
  try {
    await redisClient.connect();
    logger.info('Redis connection established');
  } catch (error) {
    logger.warn('Redis connection failed, continuing without Redis', {
      error: error.message,
    });
  }
};
