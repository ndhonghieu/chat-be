// src/lib/jwt.js
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';

export const generateAccessToken = (payload) => {
  return jwt.sign(payload, env.ACCESS_TOKEN_SECRET, {
    expiresIn: ACCESS_TOKEN_EXPIRE,
  });
};

export const generateRefreshToken = (payload) => {
  return jwt.sign(payload, env.REFRESH_TOKEN_SECRET, {
    expiresIn: REFRESH_TOKEN_EXPIRE,
  });
};

export const generateTokens = (user) => {
  const rawId = user && (user._id ?? user.userId);
  const userId = typeof rawId === 'string' ? rawId : rawId?.toString();

  const accessPayload = {
    userId,
    name: user?.name,
    role: user?.role || 'tenant',
    isGuest: !!user?.isGuest,
  };

  const refreshPayload = user?.isGuest
    ? {
      userId,
      isGuest: true,
    }
    : {
      userId,
    };

  return {
    accessToken: generateAccessToken(accessPayload),
    refreshToken: generateRefreshToken(refreshPayload),
  };
};

export const verifyAccessToken = (token) => {
  try {
    return jwt.verify(token, env.ACCESS_TOKEN_SECRET);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new Error('ACCESS_TOKEN_EXPIRED');
    }
    if (error.name === 'JsonWebTokenError') {
      throw new Error('INVALID_ACCESS_TOKEN');
    }
    throw error;
  }
};

export const verifyRefreshToken = (token) => {
  try {
    return jwt.verify(token, env.REFRESH_TOKEN_SECRET);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new Error('REFRESH_TOKEN_EXPIRED');
    }
    if (error.name === 'JsonWebTokenError') {
      throw new Error('INVALID_REFRESH_TOKEN');
    }
    throw error;
  }
};

export const decodeToken = (token) => {
  return jwt.decode(token);
};

export const generateGuestToken = (payload) => {
  const { accessToken, refreshToken } = generateTokens(payload);
  return {
    accessToken,
    guestUser: payload,
    refreshToken
  };
};
