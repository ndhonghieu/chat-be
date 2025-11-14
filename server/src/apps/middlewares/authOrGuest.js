/**
 * Middleware cho phép truy cập mà không cần JWT
 */

import { verifyAccessToken } from '../lib/jwt.js';
import mongoose from 'mongoose';

export const authOrGuest = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    // có JWT → decode
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const decoded = verifyAccessToken(token);

      req.user = {
        userId: decoded.userId,
        username: decoded.username,
        name: decoded.name,
        role: decoded.role || 'tenant',
        isGuest: decoded.isGuest || false,
      };
      return next();
    }

    // không có token → tạo guest tạm thời
    const guestId = new mongoose.Types.ObjectId();
    req.user = {
      userId: guestId.toString(),
      username: `guest_${guestId.toString().slice(-6)}`,
      name: `guest_${guestId.toString().slice(-6)}`,
      role: 'tenant',
      isGuest: true,
    };

    return next();
  } catch (error) {
    console.warn('⚠️ Guest access fallback triggered:', error.message);
    req.user = {
      userId: null,
      username: `guest_${Math.random().toString(36).substring(2, 8)}`,
      name: `guest_${Math.random().toString(36).substring(2, 8)}`,
      role: 'tenant',
      isGuest: true,
    };
    return next();
  }
};

export default authOrGuest;
