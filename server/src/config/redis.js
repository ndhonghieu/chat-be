import { createClient } from 'redis';
import { env } from './env.js';
import { logger } from '../apps/lib/logger.js';

export const redisClient = createClient({
  url: env.REDIS_URL,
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
  try {
    await redisClient.connect();
    logger.info('Redis connection established');
  } catch (error) {
    logger.error('Redis connection failed', {
      error,
    });
    throw error;
  }
};