// src/apps/middlewares/auth.js
import { verifyAccessToken } from '../lib/jwt.js';
import mongoose from 'mongoose';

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
      userId: decoded.sub,
      _id: decoded.sub, // ← THÊM: Alias cho _id
      name: decoded.userName,
      role: decoded.roles || 'User', // ← THÊM: Default role
      isGuest: false,
    };

    if (req.user.role === 'Staff') {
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
