// src/apps/middlewares/auth.js
import { verifyAccessToken } from '../lib/jwt.js';
import { AppError } from './errorHandler.js';
import { User } from '../models/User.js';

export const authenticate = async (req, res, next) => {
  try {
    // Lấy token từ Authorization header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('No token provided', 401, 'NO_TOKEN');
    }

    const token = authHeader.substring(7); // Remove 'Bearer '

    // Verify token
    const decoded = verifyAccessToken(token);
    const rawRole = decoded.roles || decoded.role || 'Tenant';

    const dbUser = await User.findById(decoded.userId || decoded.sub)
      .select('name username avatar')
      .lean();

    // Attach user info to request
    req.user = {
      userId: decoded.userId || decoded.sub,
      _id: decoded.userId || decoded.sub,
      name: dbUser?.name || decoded.userName,
      fullName: dbUser?.name || null, // ← thêm fullName
      username: decoded.userName,
      role: Array.isArray(rawRole) ? rawRole[0] : rawRole,
      isGuest: decoded.isGuest || false,
    };

    if (req.user.role === 'Staff') {
      req.user.workday = decoded.workday; // array Date[]
    }

    next();
  } catch (error) {
    if (error.message === 'ACCESS_TOKEN_EXPIRED') {
      next(new AppError('Token expired', 401, 'TOKEN_EXPIRED'));
    }
    if (error.message === 'INVALID_ACCESS_TOKEN') {
      next(new AppError('Invalid token', 401, 'INVALID_TOKEN'));
    }
    next(new AppError('Authentication failed', 401, 'AUTHENTICATION_FAILED'));
  }
};

export default authenticate;
