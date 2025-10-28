import mongoose from "mongoose";

const roomSchema = new mongoose.Schema({
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }],
}, { timestamps: true });

export const Room = mongoose.model("Room", roomSchema);