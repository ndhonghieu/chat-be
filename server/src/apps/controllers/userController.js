// src/apps/controllers/userController.js
import { User } from '../models/User.js';
import { asyncHandler, AppError } from '../middlewares/errorHandler.js';

export const syncUsers = asyncHandler(async (req, res) => {
  const { staffs = [] } = req.body;
  const currentUser = req.user;

  const usersToSync = [
    {
      id: currentUser.userId,
      username: currentUser.name,
      role: currentUser.role,
    },
    ...staffs.map((s) => ({
      id: s.id,
      username: s.userName,
      role: s.roles,
    })),
  ];

  const ids = usersToSync.map((u) => u.id);

  const existingUsers = await User.find({ _id: { $in: ids } }, { _id: 1 });

  const existingSet = new Set(existingUsers.map((u) => u._id));

  const newUsers = usersToSync
    .filter((u) => !existingSet.has(u.id))
    .map((u) => ({
      _id: u.id,
      username: u.username,
      name: u.name || u.username,
      role: u.role || 'User',
      isActive: true,
    }));

  if (newUsers.length) {
    await User.insertMany(newUsers);
  }

  return res.json({
    success: true,
    inserted: newUsers.length,
    skipped: usersToSync.length - newUsers.length,
  });
});
