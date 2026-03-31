import express from 'express';
import { createGuestToken } from '../apps/controllers/authController.js';
import { getRateLimiters } from '../apps/middlewares/rateLimit.js';

const router = express.Router();

// POST /api/auth/guest-init
router.post(
  '/guest-init',
  (req, res, next) => {
    const { guestInitLimiter } = getRateLimiters();
    guestInitLimiter(req, res, next);
  },
  createGuestToken,
);

export default router;
