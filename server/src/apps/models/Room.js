import mongoose from "mongoose";

const roomSchema = new mongoose.Schema({
  roomCode: { type: String, required: true, unique: true },
  participants: [
    {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      name: {
        type: String
      },
      role: {
        type: String,
        enum: ["tenant", "staff", "host"],
        required: true
      },
      isGuest: {
        type: Boolean,
        default: false,
      },
      isLeave: {
        type: Boolean,
        default: false,
      }
    },
  ],
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  status: {
    type: String,
    enum: ["active", "waiting", "closed"]
  },
  // FOR UPDATE CONVERSATION
  lastMessage: {
    type: String,
    default: "",
  },
  lastUpdated: {
    type: Date,
    default: Date.now,
  },
}, { timestamps: true });

export const Room = mongoose.model("Room", roomSchema);
