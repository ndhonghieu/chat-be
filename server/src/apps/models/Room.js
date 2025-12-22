import mongoose from 'mongoose';

const roomSchema = new mongoose.Schema(
  {
    roomCode: { type: String, required: true, unique: true },
    participants: [
      {
        userId: {
          type: String,
          ref: 'User',
          required: true,
        },
        username: {
          type: String,
        },
        role: {
          type: String,
          enum: ['User', 'Manager', 'Staff', 'Host', 'System'],
          required: true,
        },
        isGuest: {
          type: Boolean,
          default: false,
        },
        isLeave: {
          type: Boolean,
          default: false,
        },
      },
    ],
    createdBy: {
      type: String,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['active', 'waiting', 'closed'],
    },
    // FOR UPDATE CONVERSATION
    lastMessage: {
      type: String,
      default: '',
    },
    lastUpdated: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true },
);

// ✅ INDEXES
roomSchema.index({ 'participants.userId': 1, updatedAt: -1 });
roomSchema.index({ status: 1, updatedAt: -1 });
roomSchema.index({ updatedAt: -1 });

export const Room = mongoose.model('Room', roomSchema);
