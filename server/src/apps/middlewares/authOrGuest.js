/**
 * Middleware cho phép truy cập mà không cần JWT
 */

import { verifyAccessToken } from '../lib/jwt.js';

export const authOrGuest = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    // có JWT → decode
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const decoded = verifyAccessToken(token);

      req.user = {
        userId: decoded.userId,
        email: decoded.email,
        username: decoded.username,
        role: decoded.role || 'tenant',
        isGuest: false,
      };
      return next();
    }

    // không có token → cho phép dưới dạng guest
    req.user = {
      userId: null,
      username: `guest_${Math.random().toString(36).substring(2, 8)}`,
      role: 'tenant',
      isGuest: true,
    };

    return next();
  } catch (error) {
    console.warn('⚠️ Guest access fallback triggered:', error.message);
    req.user = {
      userId: null,
      username: `guest_${Math.random().toString(36).substring(2, 8)}`,
      role: 'tenant',
      isGuest: true,
    };
    return next();
  }
};

export default authOrGuest;
