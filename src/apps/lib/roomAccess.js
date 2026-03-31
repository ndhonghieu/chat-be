// src/apps/lib/roomAccess.js
import { Room } from '../models/Room.js';

export const checkRoomAccess = async (roomCode, user) => {
  try {
    // Tìm room trong DB
    const room = await Room.findOne({ roomCode });
    if (!room) {
      return { allowed: false, reason: `Room ${roomCode} not found` };
    }

    const { userId, isGuest } = user || {};
    const role = user?.role
      ? user.role.charAt(0).toUpperCase() + user.role.slice(1).toLowerCase()
      : null;

    const participant = room.participants.find((p) => p.userId.toString() === userId.toString());

    if (room.participants.length >= 4 && !participant) {
      return { allowed: false, reason: 'Room is full (max 4 participants)' };
    }

    if (!role || !userId) {
      return { allowed: false, reason: 'Invalid user information' };
    }

    if (role === 'Tenant') {
      // tìm participant là tenant
      const tenantParticipant = room.participants.find(
        (p) => p.userId === userId && p.role === 'Tenant',
      );

      // không tìm thấy tenant
      if (!tenantParticipant) {
        return { allowed: false, reason: 'Tenant not in this room' };
      }

      if (isGuest && !tenantParticipant.isGuest) {
        return { allowed: false, reason: 'Guest tenant mismatch' };
      }

      return { allowed: true };
    }

    if (role === 'Staff') {
      const staffInRoom = room.participants.find((p) => p.role === 'Staff');
      const isSameStaff = room.participants.some((p) => p.userId === userId && p.role === 'Staff');
      // chưa có staff hoặc staff trùng userId -> cho phép truy cập
      if (!staffInRoom || isSameStaff) {
        return { allowed: true };
      }
      // room đã có staff khác
      return { allowed: false, reason: 'Room already has another staff' };
    }

    if (role === 'Host') {
      const hostInRoom = room.participants.find((p) => p.role === 'Host');
      const isSameHost = room.participants.some((p) => p.userId === userId && p.role === 'Host');
      // chưa có host hoặc host trùng userId -> cho phép truy cập
      if (!hostInRoom || isSameHost) {
        return { allowed: true };
      }
      return { allowed: false, reason: 'Room already has another host' };
    }

    if (role === 'Manager') {
      const managerInRoom = room.participants.find((p) => p.role === 'Manager');
      const isSameManager = room.participants.some(
        (p) => p.userId === userId && p.role === 'Manager',
      );
      if (!managerInRoom || isSameManager) {
        return { allowed: true };
      }
      return { allowed: false, reason: 'Room already has another manager' };
    }
  } catch (err) {
    console.error('Error checking room access:', err.message);
    return { allowed: false, reason: 'Server error' };
  }
};
