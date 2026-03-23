// userController.js
import { asyncHandler } from '../middlewares/errorHandler.js';
import { ApiResponse } from '../lib/ApiResponse.js';
import { syncUsersService } from '../services/user.service.js';

/**
 * POST /api/user/sync
 */
export const syncUsers = asyncHandler(async (req, res) => {
  const { staffs = [], currentUserFullName } = req.body;
  const { user } = req;

  // Override name nếu FE truyền fullName
  if (currentUserFullName) {
    user.fullName = currentUserFullName;
  }

  const result = await syncUsersService({ staffs, currentUser: user });

  return ApiResponse.ok(res, {
    inserted: result.inserted,
    skipped: result.skipped,
  });
});
