// src/apps/controllers/authController.js
import { verifyRefreshToken, generateTokens, generateGuestToken } from '../lib/jwt.js';
import { User } from '../models/User.js';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { asyncHandler, AppError } from '../middlewares/errorHandler.js';

export const loginController = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw new AppError('Email and password are required', 400, 'MISSING_FIELDS');
  }

  const user = await User.findOne({ email });

  if (!user) {
    throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await user.comparePassword(password);

  if (!isPasswordValid) {
    throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
  }

  const tokens = generateTokens(user);

  res.cookie('refreshToken', tokens.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  return res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    },
  });
});

export const refreshTokenController = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

  if (!refreshToken) {
    throw new AppError('Refresh token not provided', 401, 'NO_REFRESH_TOKEN');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (error) {
    if (error.message === 'REFRESH_TOKEN_EXPIRED') {
      throw new AppError('Refresh token expired', 401, 'TOKEN_EXPIRED');
    }
    throw new AppError('Invalid refresh token', 401, 'INVALID_TOKEN');
  }

  let tokens;
  let responseUser;

  if (!decoded.isGuest) {
    const user = await User.findById(decoded.userId);

    if (!user) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    if (!user.isActive) {
      throw new AppError('Account has been deactivated', 403, 'ACCOUNT_DEACTIVATED');
    }

    tokens = generateTokens(user);
    responseUser = {
      userId: user._id,
      name: user.name,
      role: user.role,
      isGuest: user.isGuest,
    };
  } else {
    tokens = generateTokens(decoded);
    responseUser = {
      userId: decoded.userId,
      name: decoded.name,
      role: decoded.role || 'tenant',
      isGuest: true,
    };
  }

  res.cookie('refreshToken', tokens.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  return res.status(200).json({
    success: true,
    message: 'Token refreshed successfully',
    data: {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: responseUser,
    },
  });
});

export const logoutController = asyncHandler(async (req, res) => {
  res.clearCookie('refreshToken');

  return res.status(200).json({
    success: true,
    message: 'Logout successful',
  });
});

export const createGuestToken = asyncHandler(async (req, res) => {
  const guestId = uuidv4();
  const payload = {
    userId: guestId.toString(),
    username: `guest_${guestId.toString().slice(-6)}`,
    role: 'User',
    isGuest: true,
  };

  const { accessToken, guestUser, refreshToken } = generateGuestToken(payload);

  return res.status(200).json({
    success: true,
    data: {
      guestUser,
      accessToken,
      refreshToken,
    },
  });
});
