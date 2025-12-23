import createRedisLimiter from './../middlewares/rateLimitRedis.js';

export const apiLimiter = createRedisLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: {
    success: false,
    message: 'Too many requests. Please try again later.',
  },
});

export const createRoomLimiter = createRedisLimiter({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 5, // limit each user to 5 room creation requests per windowMs
  message: {
    success: false,
    message: 'Too many rooms created. Please wait before creating a new room.',
  }
});

export const uploadImageLimiter = createRedisLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // limit each user to 20 image upload requests per windowMs
  message: {
    success: false,
    message: 'Too many image uploads. Please wait before uploading more images.',
  }
});

export const createMessageLimiter = createRedisLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: {
    success: false,
    message: 'You are sending messages too fast. Please slow down.',
  },
});

export const getMessagesLimiter = createRedisLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: {
    success: false,
    message: 'Too many requests for messages. Please wait.',
  },
});
