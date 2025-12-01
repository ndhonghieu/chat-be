// src/apps/middlewares/auth.js
import { verifyAccessToken } from '../lib/jwt.js';

export const authenticate = (req, res, next) => {
  try {
    // Lấy token từ Authorization header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'No token provided',
      });
    }

    const token = authHeader.substring(7); // Remove 'Bearer '

    // Verify token
    const decoded = verifyAccessToken(token);

    // Attach user info to request
    req.user = {
      userId: decoded.userId,
      _id: decoded.userId, // ← THÊM: Alias cho _id
      email: decoded.email,
      name: decoded.name,
      username: decoded.username,
      role: decoded.role || 'tenant', // ← THÊM: Default role
      isGuest: decoded.isGuest,
    };
    if (req.user.role === 'staff') {
      req.user.workday = decoded.workday; // array Date[]
    }

    next();
  } catch (error) {
    if (error.message === 'ACCESS_TOKEN_EXPIRED') {
      return res.status(401).json({
        success: false,
        message: 'Token expired',
        code: 'TOKEN_EXPIRED',
      });
    }

    if (error.message === 'INVALID_ACCESS_TOKEN') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token',
        code: 'INVALID_TOKEN',
      });
    }

    return res.status(401).json({
      success: false,
      message: 'Authentication failed',
    });
  }
};

export default authenticate;
