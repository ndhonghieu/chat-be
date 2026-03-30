import { createClient } from 'redis';
import { env } from './env.js';
import { logger } from '../apps/lib/logger.js';

export const redisClient = createClient({
  url: env.REDIS_URL,
  socket: {
    reconnectStrategy: (retries) => {
      if (retries > 10) {
        logger.warn('Redis reconnect failed after 10 retries, giving up');
        return false;
      }
      return Math.min(retries * 1000, 5000);
    },
    connectTimeout: 5000,
  },
});

redisClient.on('end', () => {
  logger.warn('Redis connection ended');
});

redisClient.on('reconnecting', () => {
  logger.info('Redis reconnecting...');
});

redisClient.on('connect', () => {
  logger.info('Redis connected successfully');
});

redisClient.on('error', (err) => {
  logger.error('Redis error', { error: err });
});

process.on('uncaughtException', (err) => {
  if (err.code === 'ECONNRESET' || err.code === 'EHOSTUNREACH') {
    logger.error('Uncaught Redis connection error, ignoring', { error: err.message });
    return;
  }
  logger.error('Uncaught exception', { error: err });
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled rejection', { error: reason?.message || reason });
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
