import { logger } from '../lib/logger.js';

const WINDOW_MS = 5000; // 5 giây
const MAX_MESSAGES = 5; // tối đa 5 tin / 5 giây

// userId → { count, resetAt }
const rateLimitMap = new Map();

export const checkMessageRateLimit = (userId) => {
  const now = Date.now();
  const record = rateLimitMap.get(userId);

  if (!record || now > record.resetAt) {
    // Reset window
    rateLimitMap.set(userId, {
      count: 1,
      resetAt: now + WINDOW_MS,
    });
    return { allowed: true };
  }

  if (record.count >= MAX_MESSAGES) {
    const retryAfter = Math.ceil((record.resetAt - now) / 1000);
    logger.warn('Socket rate limit exceeded', { userId, count: record.count });
    return { allowed: false, retryAfter };
  }

  record.count += 1;
  return { allowed: true };
};

// Cleanup định kỳ để tránh memory leak
setInterval(() => {
  const now = Date.now();
  for (const [userId, record] of rateLimitMap.entries()) {
    if (now > record.resetAt) {
      rateLimitMap.delete(userId);
    }
  }
}, 60000); // cleanup mỗi 1 phút
