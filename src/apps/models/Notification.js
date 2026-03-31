// server/src/apps/models/Notification.js
import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    recipientId: {
      type: String,
      ref: 'User',
      required: true,
    },
    channel: {
      type: String,
      enum: ['PUSH', 'EMAIL'],
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    data: { type: Object }, // lưu roomCode, messageId, senderId...
    status: {
      type: String,
      enum: ['PENDING', 'SENT', 'FAILED'],
      default: 'PENDING',
    },
    sentAt: Date,
  },
  { timestamps: true },
);

notificationSchema.index({ recipientId: 1, createdAt: -1 });
notificationSchema.index({ status: 1, createdAt: -1 });
notificationSchema.index({ recipientId: 1, status: 1 });

export const Notification = mongoose.model('Notification', notificationSchema);
