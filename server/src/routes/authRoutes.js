// routes/authRoutes.js
import express from 'express';
import {
  loginController,
  refreshTokenController,
  logoutController,
  createGuestToken,
} from '../apps/controllers/authController.js';
import authOrGuest from '../apps/middlewares/authOrGuest.js';

const router = express.Router();

// POST /api/auth/login
router.post('/login', loginController);

// POST /api/auth/refresh
router.post('/refresh', refreshTokenController);

// POST /api/auth/logout
router.post('/logout', logoutController);

router.post('/guest-init', authOrGuest, createGuestToken)

export default router;
