import { User } from '../models/User.js';

const normalizeRole = (role) => {
  if (!role) return 'User';
  const map = {
    host: 'Host',
    manager: 'Manager',
    staff: 'Staff',
    user: 'Tenant',
    tenant: 'Tenant',
  };
  return map[role.toLowerCase()] || role;
};

export const syncUsersService = async ({ staffs = [], currentUser }) => {
  const usersToSync = [
    {
      id: currentUser.userId,
      username: currentUser.username || currentUser.name,
      name: currentUser.fullName || currentUser.name, // ← ưu tiên fullName
      role: currentUser.role,
    },
    ...staffs
      .filter((s) => s?.id)
      .map((s) => ({
        id: s.id,
        username: s.userName || s.username,
        name: s.fullName || s.name || s.userName,
        role: s.roles || s.role || s.type || 'User',
      })),
  ];

  const uniqueUsers = Array.from(new Map(usersToSync.map((u) => [u.id, u])).values());
  const ids = uniqueUsers.map((u) => u.id).filter(Boolean);

  if (!ids.length) return { inserted: 0, skipped: 0 };

  const existingUsers = await User.find({ _id: { $in: ids } }, { _id: 1 }).lean();
  const existingSet = new Set(existingUsers.map((u) => u._id.toString()));

  const newUsers = uniqueUsers
    .filter((u) => u.id && !existingSet.has(u.id.toString()))
    .map((u) => ({
      _id: u.id,
      username: u.username || u.name || 'unknown',
      name: u.name || u.username || 'Unknown',
      role: normalizeRole(u.role),
      status: normalizeRole(u.role) === 'Staff' ? 'available' : null,
      isActive: true,
      branchId: u.branchId || null,
    }));

  if (newUsers.length || uniqueUsers.length) {
    const ops = uniqueUsers
      .filter((u) => u.id)
      .map((u) => ({
        updateOne: {
          filter: { _id: u.id },
          update: {
            $set: {
              username: u.username || u.name || 'unknown',
              name: u.name || u.username || 'Unknown',
              role: normalizeRole(u.role),
              isActive: true,
              ...(u.branchId && { branchId: u.branchId }),
              ...(normalizeRole(u.role) === 'Staff' && { status: 'available' }),
            },
            $setOnInsert: { _id: u.id },
          },
          upsert: true,
        },
      }));

    await User.bulkWrite(ops, { ordered: false });
  }

  return {
    inserted: newUsers.length,
    skipped: uniqueUsers.length - newUsers.length,
  };
};
