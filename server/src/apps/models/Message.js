// src/apps/models/Message.js
import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    roomCode: {
      type: String,
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    content: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: ['text', 'image'],
      default: 'text',
    },
    imageUrl: {
      type: String,
      default: null,
    },
    isSeen: {
      type: Boolean,
      default: false,
    },
    seenBy: [
      {
        userId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
        seenAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
  },
  { timestamps: true, },
);

// ========================================
// INDEXES để tối ưu query
// ========================================
// Query messages theo room, sort theo thời gian
messageSchema.index({ roomId: 1, createdAt: -1 });

// Query messages chưa seen của 1 user
messageSchema.index({ roomId: 1, isSeen: 1 });

export const Message = mongoose.model('Message', messageSchema);
