// server/src/apps/middlewares/socketAuth.js
import { verifyAccessToken } from '../lib/jwt.js';
import { logger } from '../lib/logger.js';
import { User } from '../models/User.js';

/**
 * Socket.IO Middleware để xác thực JWT
 * Middleware này sẽ chạy trước khi socket connection được thiết lập
 */
export const socketAuthMiddleware = async (socket, next) => {
  try {
    // Lấy token từ handshake
    // Client có thể gửi token qua 3 cách:

    // Cách 1: Query parameter (khuyến nghị cho Socket.IO)
    const tokenFromQuery = socket.handshake.query?.token;

    // Cách 2: Auth header
    const authHeader = socket.handshake.headers?.authorization;
    const tokenFromHeader = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;

    // Cách 3: Từ auth object (nếu client gửi qua auth option)
    const tokenFromAuth = socket.handshake.auth?.token;

    // Ưu tiên: auth > query > header
    const token = tokenFromAuth || tokenFromQuery || tokenFromHeader;

    // Kiểm tra token có tồn tại không
    if (!token) {
      logger.warn('Socket connection rejected: No token provided', {
        socketId: socket.id,
        ip: socket.handshake.address,
      });
      return next(new Error('AUTHENTICATION_ERROR: Token not provided'));
    }

    // Verify token
    const decoded = verifyAccessToken(token);
    // ← Query DB lấy name thật
    const dbUser = await User.findById(decoded.sub).select('name username avatar').lean();

    // Lưu thông tin user vào socket để sử dụng sau này
    socket.user = {
      userId: decoded.sub,
      username: decoded.userName,
      name: dbUser?.name || decoded.userName,
      role: decoded.roles || 'Tenant',
      isGuest: decoded.isGuest || 'false',
    };

    // Lưu token để có thể check sau
    socket.accessToken = token;

    // Log để debug (có thể bỏ trong production)
    logger.info('Socket authenticated', {
      socketId: socket.id,
      userId: socket.user.userId,
      username: socket.user.username,
      role: socket.user.role,
    });

    // Cho phép kết nối
    next();
  } catch (error) {
    logger.error('Socket authentication failed', {
      socketId: socket.id,
      error: error.message,
    });

    // Xử lý các loại lỗi khác nhau
    if (error.message === 'ACCESS_TOKEN_EXPIRED') {
      return next(new Error('TOKEN_EXPIRED'));
    }

    if (error.message === 'INVALID_ACCESS_TOKEN') {
      return next(new Error('INVALID_TOKEN'));
    }

    // Lỗi không xác định
    return next(new Error('AUTHENTICATION_ERROR'));
  }
};

/**
 * Middleware kiểm tra lại token trong quá trình kết nối
 * Dùng cho các event quan trọng cần verify lại
 */
export const reAuthMiddleware = (socket, handler) => {
  return async (...args) => {
    try {
      // Verify lại token
      const decoded = verifyAccessToken(socket.accessToken);

      // Cập nhật lại user info (nếu cần)
      socket.user = {
        userId: decoded.userId || decoded.sub,
        username: decoded.userName,
        name: decoded.userName,
        role: decoded.roles || 'Tenant',
        isGuest: decoded.isGuest || false,
      };

      // Thực thi handler gốc
      return await handler(...args);
    } catch (error) {
      // Nếu token hết hạn trong khi đang kết nối
      if (error.message === 'ACCESS_TOKEN_EXPIRED') {
        socket.emit('token_expired', {
          message: 'Access token expired, please refresh',
        });
      }

      // Emit error về client
      socket.emit('error', {
        event: 'authentication',
        message: 'UNAUTHORIZED',
      });
    }
  };
};

/**
 * Helper function để bắt buộc authenticate cho một event cụ thể
 */
export const requireAuth = (handler) => {
  return async (...args) => {
    const socket = args[args.length - 1];

    if (!socket.user) {
      socket.emit('error', {
        message: 'UNAUTHORIZED: Authentication required',
      });
      return;
    }

    return await handler(...args);
  };
};
