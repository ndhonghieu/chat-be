// src/apps/middlewares/auth.js
import { verifyAccessToken } from '../lib/jwt.js';
import { AppError } from './errorHandler.js';

export const authenticate = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('No token provided', 401, 'NO_TOKEN');
    }

    const token = authHeader.substring(7);

    const decoded = verifyAccessToken(token);

    req.user = {
      userId: decoded.sub,
      _id: decoded.sub,
      name: decoded.userName,
      role: decoded.roles || 'User',
      isGuest: false,
    };

    if (req.user.role === 'Staff') {
      req.user.workday = decoded.workday;
    }

    next();
  } catch (error) {
    if (error.message === 'ACCESS_TOKEN_EXPIRED') {
      next(new AppError('Token expired', 401, 'TOKEN_EXPIRED'));
    } else if (error.message === 'INVALID_ACCESS_TOKEN') {
      next(new AppError('Invalid token', 401, 'INVALID_TOKEN'));
    } else {
      next(error);
    }
  }
};

export default authenticate;
