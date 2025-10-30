// server/src/apps/middlewares/socketAuth.js
import { verifyAccessToken } from '../lib/jwt.js';

/**
 * Socket.IO Middleware để xác thực JWT
 * Middleware này sẽ chạy trước khi socket connection được thiết lập
 */
export const socketAuthMiddleware = (socket, next) => {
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
      console.log('⚠️ Socket connection rejected: No token provided');
      return next(new Error('AUTHENTICATION_ERROR: Token not provided'));
    }

    // Verify token
    const decoded = verifyAccessToken(token);

    // Lưu thông tin user vào socket để sử dụng sau này
    socket.user = {
      userId: decoded.userId,
      email: decoded.email,
      username: decoded.username,
      role: decoded.role || 'tenant', // ✅ THÊM: Role để phân biệt tenant/staff/host
    };

    // Lưu token để có thể check sau
    socket.accessToken = token;

    // Log để debug (có thể bỏ trong production)
    console.log(
      `✅ Socket authenticated: ${socket.user.username} (${socket.user.role}) - ${socket.id}`,
    );

    // Cho phép kết nối
    next();
  } catch (error) {
    console.log(`❌ Socket authentication failed: ${error.message}`);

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
        userId: decoded.userId,
        email: decoded.email,
        username: decoded.username,
        role: decoded.role || 'tenant', // ✅ THÊM: Role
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
