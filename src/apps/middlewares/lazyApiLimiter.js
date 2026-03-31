import { getRateLimiters } from './rateLimit.js';
import { logger } from '../lib/logger.js';

export const lazyApiLimiter = (req, res, next) => {
  try {
    const { apiLimiter } = getRateLimiters();
    return apiLimiter(req, res, next);
  } catch (error) {
    // Redis chưa sẵn sàng → bypass
    logger.warn('API rate limiter skipped', {
      reason: error.message,
      path: req.path,
      ip: req.ip,
    });

    return next();
  }
};
