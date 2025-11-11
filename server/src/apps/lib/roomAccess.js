import { Room } from "../models/Room.js";

export const checkRoomAccess = async (roomCode, user, senderId) => {
  try {
    // Tìm room trong DB
    const room = await Room.findOne({ roomCode });
    if (!room) {
      return { allowed: false, reason: `Room ${roomCode} not found` };
    }

    const { role, userId, isGuest } = user || {};

    const participant = room.participants.find(
      (p) => p.userId.toString() === userId.toString()
    );

    if (room.participants.length >= 3 && !participant) {
      return { allowed: false, reason: "Room is full (max 3 participants)" };
    }

    if (senderId && senderId.toString() !== userId.toString()) {
      return { allowed: false, reason: "Sender ID mismatch" };
    }

    if (!role || !userId) {
      return { allowed: false, reason: "Invalid user information" };
    }

    if (role === "tenant") {
      // tìm participant là tenant
      const tenantParticipant = room.participants.find(
        (p) => p.userId.toString() === userId.toString() && p.role === "tenant"
      );

      // không tìm thấy tenant
      if (!tenantParticipant) {
        return { allowed: false, reason: "Tenant not in this room" };
      }

      if (isGuest && !tenantParticipant.isGuest) {
        return { allowed: false, reason: "Guest tenant mismatch" };
      }

      return { allowed: true };
    }

    if (role === "staff") {
      const staffInRoom = room.participants.find((p) => p.role === "staff");
      const isSameStaff = room.participants.some(
        (p) => p.userId === userId && p.role === "staff"
      );
      // chưa có staff hoặc staff trùng userId -> cho phép truy cập
      if (!staffInRoom || isSameStaff) {
        return { allowed: true };
      }
      // room đã có staff khác
      return { allowed: false, reason: "Room already has another staff" };
    }

    if (role === "host") {
      if (room.participants.some(p => p.userId === userId && p.role === "host")) {
        return { allowed: true };
      }
    }
    return { allowed: false, reason: "Invalid role" };
  } catch (err) {
    console.error("Error checking room access:", err.message);
    return { allowed: false, reason: "Server error" };
  }
};
