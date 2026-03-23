import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import { redisClient } from '../../config/redis.js';
import { logger } from '../lib/logger.js';

const createRedisLimiter = ({ windowMs, max, message, prefix }) => {
  const config = {
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?.userId || ipKeyGenerator(req),
    message,
  };

  // Chỉ tạo RedisStore khi client đang thực sự open
  if (redisClient.isOpen) {
    try {
      config.store = new RedisStore({
        prefix,
        sendCommand: (...args) => redisClient.sendCommand(args),
      });
    } catch (err) {
      logger.warn(`RedisStore init failed for ${prefix}, falling back to memory store`, {
        error: err.message,
      });
    }
  } else {
    logger.warn(`Redis not available, using memory store for ${prefix}`);
  }

  return rateLimit(config);
};

export default createRedisLimiter;
