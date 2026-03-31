import mongoose from 'mongoose';

const roomSchema = new mongoose.Schema(
  {
    roomCode: { type: String, required: true, unique: true },
    participants: [
      {
        userId: { type: String, ref: 'User', required: true },
        username: { type: String },
        name: { type: String },
        avatar: { type: String, default: null },
        role: {
          type: String,
          enum: ['User', 'Manager', 'Staff', 'Host', 'System'],
          required: true,
        },
        isGuest: { type: Boolean, default: false },
        isLeave: { type: Boolean, default: false },
        isDeleted: { type: Boolean, default: false },
        isArchived: { type: Boolean, default: false },
        isOnline: { type: Boolean, default: false },
      },
    ],
    createdBy: { type: String, ref: 'User', required: true }, // ← giữ 1 lần
    status: {
      type: String,
      enum: ['active', 'waiting', 'closed'],
    }, // ← giữ 1 lần
    branchId: { type: String, default: null, index: true },
    lastMessage: {
      // ← giữ dạng object, xóa dạng String
      content: { type: String, default: '' },
      senderId: { type: String, default: null },
      type: { type: String, default: 'text' },
      sentAt: { type: Date, default: null },
    },
    pinnedMessages: [
      {
        messageId: { type: String, required: true },
        content: { type: String },
        type: { type: String, default: 'text' },
        pinnedBy: { type: String, ref: 'User' },
        pinnedAt: { type: Date, default: Date.now },
        senderId: { type: String },
        senderName: { type: String },
      },
    ],
    lastUpdated: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

roomSchema.index({ 'participants.userId': 1, updatedAt: -1 });
roomSchema.index({ status: 1, updatedAt: -1 });
roomSchema.index({ updatedAt: -1 });
roomSchema.index({ 'participants.role': 1, roomCode: 1 });

export const Room = mongoose.model('Room', roomSchema);
