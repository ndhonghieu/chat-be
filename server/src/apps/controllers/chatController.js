// src/apps/controllers/chat.controller.js
import mongoose from "mongoose";
import { Room } from "../models/Room.js";

export const createRoom = async (req, res) => {
  try {
    const { participants = [] } = req.body;
    const user = req.user; // từ middleware auth
    const { _id: userId, role } = user;

    //Sinh roomCode (unique)
    const roomCode = `ROOM-${Date.now()}`;

    // Xác định participants
    const newParticipants = [{ userId, role }];
    participants.forEach((p) => {
      if (p.userId && p.role) {
        newParticipants.push({
          userId: new mongoose.Types.ObjectId(p.userId),
          role: p.role,
        });
      }
    });

    // Create room
    const room = await Room.create({
      roomCode,
      participants: newParticipants,
      createdBy: userId,
    });

    res.status(201).json({
      message: "Room created successfully",
      room: {
        roomCode: room.roomCode,
        participants: room.participants,
        createdAt: room.createdAt,
      },
    });
  } catch (err) {
    console.error("❌ Error creating room:", err);
    res.status(500).json({ message: "Server error creating room" });
  }
};
