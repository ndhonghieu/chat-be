// routes/authRoutes.js
import express from 'express';
import {
  loginController,
  refreshTokenController,
  logoutController,
  createGuestToken,
} from '../apps/controllers/authController.js';

const router = express.Router();

// POST /api/auth/login
router.post('/login', loginController);

// POST /api/auth/refresh
router.post('/refresh', refreshTokenController);

// POST /api/auth/logout
router.post('/logout', logoutController);

// POST /api/auth/guest-init
router.post('/guest-init', createGuestToken)

export default router;
