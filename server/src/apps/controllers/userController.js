// src/apps/controllers/userController.js
import { User } from "../models/User.js";

export const syncUsers = async (req, res) => {
  try {
    const { staffs = [] } = req.body;
    const currentUser = req.user;

    const usersToSync = [
      {
        id: currentUser.userId,
        username: currentUser.name,
        role: currentUser.role,
      },
      ...staffs.map(s => ({
        id: s.id,
        username: s.userName,
        // name: s.fullName,
        role: s.roles,
      })),
    ];

    const ids = usersToSync.map(u => u.id);

    // Tìm user đã tồn tại
    const existingUsers = await User.find(
      { _id: { $in: ids } },
      { _id: 1 }
    );

    const existingSet = new Set(existingUsers.map(u => u._id));

    // Filter user chưa có
    const newUsers = usersToSync
      .filter(u => !existingSet.has(u.id))
      .map(u => ({
        _id: u.id,
        username: u.username,
        name: u.name || u.username,
        role: u.role || "User",
        isActive: true,
      }));

    // Insert
    if (newUsers.length) {
      await User.insertMany(newUsers);
    }

    return res.json({
      success: true,
      inserted: newUsers.length,
      skipped: usersToSync.length - newUsers.length,
    });

  } catch (err) {
    console.error("❌ Sync users error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to sync users",
    });
  }
};
