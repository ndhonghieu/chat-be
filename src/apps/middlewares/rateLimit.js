import createRedisLimiter from './../middlewares/rateLimitRedis.js';
let limiters;

export const initRateLimiters = () => {
  limiters = {
    apiLimiter: createRedisLimiter({
      windowMs: 15 * 60 * 1000,
      max: 300,
      prefix: 'rl:api',
      message: {
        success: false,
        message: 'Too many requests. Please try again later.',
      },
    }),

    guestInitLimiter: createRedisLimiter({
      windowMs: 15 * 60 * 1000,
      max: 10,
      prefix: 'rl:guest-init',
      message: {
        success: false,
        message: 'Too many requests. Please try again later.',
      },
    }),

    createRoomLimiter: createRedisLimiter({
      windowMs: 10 * 60 * 1000, // 10 minutes
      max: 5, // limit each user to 5 room creation requests per windowMs
      prefix: 'rl:create-room',
      message: {
        success: false,
        message: 'Too many rooms created. Please wait before creating a new room.',
      },
    }),

    uploadImageLimiter: createRedisLimiter({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 20, // limit each user to 20 image upload requests per windowMs
      prefix: 'rl:upload-image',
      message: {
        success: false,
        message: 'Too many image uploads. Please wait before uploading more images.',
      },
    }),

    createMessageLimiter: createRedisLimiter({
      windowMs: 60 * 1000,
      max: 30,
      prefix: 'rl:create-message',
      message: {
        success: false,
        message: 'You are sending messages too fast. Please slow down.',
      },
    }),

    getMessagesLimiter: createRedisLimiter({
      windowMs: 60 * 1000,
      max: 60,
      prefix: 'rl:get-messages',
      message: {
        success: false,
        message: 'Too many requests for messages. Please wait.',
      },
    }),
  };
};

export const getRateLimiters = () => {
  if (!limiters) {
    throw new Error('Rate limiters not initialized');
  }
  return limiters;
};
