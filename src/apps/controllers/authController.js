// authController.js
import { v4 as uuidv4 } from 'uuid';
import { generateGuestToken } from '../lib/jwt.js';
import { asyncHandler } from '../middlewares/errorHandler.js';
import { ApiResponse } from '../lib/ApiResponse.js';

/**
 * POST /api/auth/guest-init
 */
export const createGuestToken = asyncHandler(async (req, res) => {
  const { name, bookingId } = req.body || {};

  const guestId = uuidv4();
  const guestName = name || `Guest_${guestId.slice(-6)}`;

  const payload = {
    userId: guestId,
    username: guestName,
    name: guestName,
    role: 'User',
    isGuest: true,
    ...(bookingId && { bookingId }),
  };

  const { accessToken, guestUser, refreshToken } = generateGuestToken(payload);

  return ApiResponse.ok(res, { guestUser, accessToken, refreshToken });
});
