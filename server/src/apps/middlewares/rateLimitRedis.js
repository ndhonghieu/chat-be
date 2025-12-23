import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import { redisClient } from '../../config/redis.js';

/**
 * Helper tạo Redis Rate Limiter
 */
const createRedisLimiter = ({ windowMs, max, message }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,

    keyGenerator: (req) => req.user?.userId || ipKeyGenerator(req),

    store: new RedisStore({
      sendCommand: (...args) => redisClient.sendCommand(args),
    }),

    message,
  });

export default createRedisLimiter;