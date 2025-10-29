import { Room } from "../models/Room.js";

export const checkRoomAccess = async (roomCode, user) => {
  try {
    // Tìm room trong DB
    const room = await Room.findOne({ roomCode });
    if (!room) {
      console.log(`Room ${roomCode} not found`);
      return false;
    }

    const { role, userId } = user;

    if (role === "tenant") {
      const isTenant = room.participants.some(
        (p) => p.userId === userId && p.role === "tenant"
      );
      return isTenant
        ? { allowed: true }
        : { allowed: false, reason: "Tenant not in this room" };
    }

    if (role === "staff") {
      const staffInRoom = room.participants.find((p) => p.role === "staff");
      const isSameStaff = room.participants.some(
        (p) => p.userId === userId && p.role === "staff"
      );

      if (!staffInRoom || isSameStaff) {
        return { allowed: true };
      }
      return { allowed: false, reason: "Room already has another staff" };
    }

    if (role === "host") {
      return { allowed: true };
    }
    return { allowed: false, reason: "Invalid role" };
  } catch (err) {
    console.error("Error checking room access:", err.message);
    return { allowed: false, reason: "Server error" };
  }
};
