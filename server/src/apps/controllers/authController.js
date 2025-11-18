// src/apps/controllers/authController.js
import { verifyRefreshToken, generateTokens, generateGuestToken } from '../lib/jwt.js';
import { User } from '../models/User.js'; // ✅ THÊM: Import User model
import mongoose from 'mongoose';

export const loginController = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    // ✅ REAL USER: Tìm user trong database
    const user = await User.findOne({ email });

    // ❌ COMMENT MOCK DATA:
    // const user = {
    //   _id: '507f1f77bcf86cd799439011',
    //   email: email,
    //   username: 'test_user',
    //   password: '$2b$10$...',
    //   status: 'active',
    //   role: 'tenant',
    // };

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials',
      });
    }

    // ✅ REAL PASSWORD VALIDATION
    const isPasswordValid = await user.comparePassword(password);

    // ❌ COMMENT MOCK VALIDATION:
    // const isPasswordValid = true;

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials',
      });
    }

    // Generate tokens
    const tokens = generateTokens(user);

    // Set refresh token in cookie
    res.cookie('refreshToken', tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        user: {
          id: user._id,
          username: user.username,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

export const refreshTokenController = async (req, res) => {
  try {
    const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

    if (!refreshToken) {
      return res.status(401).json({
        success: false,
        message: 'Refresh token not provided',
      });
    }

    // Verify refresh token
    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch (error) {
      return res.status(401).json({
        success: false,
        message: error.message,
        code: error.message === 'REFRESH_TOKEN_EXPIRED' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
      });
    }

    // ✅ REAL USER: Tìm user trong database
    const user = await User.findById(decoded.userId);

    // ❌ COMMENT MOCK DATA:
    // const user = {
    //   _id: decoded.userId,
    //   username: 'test_user',
    //   email: 'test@example.com',
    //   status: 'active',
    //   role: 'tenant',
    // };

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    // ✅ CHECK isActive thay vì status === 'banned'
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Account has been deactivated',
      });
    }

    // ❌ COMMENT CODE CŨ:
    // if (user.status === 'banned') {
    //   return res.status(403).json({
    //     success: false,
    //     message: 'Account has been banned',
    //   });
    // }

    // Generate new tokens
    const tokens = generateTokens(user);

    // Set new refresh token in cookie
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
        user: {
          id: user._id,
          username: user.username,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
    });
  } catch (error) {
    console.error('Refresh token error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

export const logoutController = async (req, res) => {
  try {
    // Clear refresh token cookie
    res.clearCookie('refreshToken');

    return res.status(200).json({
      success: true,
      message: 'Logout successful',
    });
  } catch (error) {
    console.error('Logout error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

export const createGuestToken = async (req, res) => {
  try {
    const { user } = req;

    const payload = {
      userId: user.userId,
      username: user.username,
      name: user.name,
      role: user.role,
      isGuest: true,
    };

    // Tạo JWT cho guest
    const { accessToken, guestUser } = generateGuestToken(payload);

    return res.status(200).json({
      success: true,
      data: {
        guestUser,
        accessToken,
      },
    });
  } catch (err) {
    console.error('❌ Guest login error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error creating guest user',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined,
    });
  }
};
