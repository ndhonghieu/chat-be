// src/apps/models/Message.js
import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    // ========================================
    // ROOM ID - Link đến Room
    // ========================================
    roomId: {
      type: String,
      required: true,
      index: true, // Index để query nhanh
    },

    // ========================================
    // SENDER INFO
    // ========================================
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true, // Index để query messages của 1 user
    },

    // ========================================
    // MESSAGE CONTENT
    // ========================================
    content: {
      type: String,
      required: true,
    },

    type: {
      type: String,
      enum: ['text', 'image', 'file'], // Thêm 'file' nếu cần
      default: 'text',
    },

    imageUrl: {
      type: String,
      default: null,
    },

    // ========================================
    // MESSAGE STATUS
    // ========================================
    isSeen: {
      type: Boolean,
      default: false,
    },

    // Thêm field này để track ai đã seen (cho chat nhóm)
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
  {
    timestamps: true, // createdAt, updatedAt
  },
);

// ========================================
// INDEXES để tối ưu query
// ========================================
// Query messages theo room, sort theo thời gian
messageSchema.index({ roomId: 1, createdAt: -1 });

// Query messages chưa seen của 1 user
messageSchema.index({ roomId: 1, isSeen: 1 });

export const Message = mongoose.model('Message', messageSchema);
