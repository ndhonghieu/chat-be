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
      default: "",
      required: function () {
        return this.type === "text";
      },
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
  { timestamps: true },
);

// ========================================
// ✅ FIXED INDEXES - Dùng roomCode thay vì roomId
// ========================================
messageSchema.index({ roomCode: 1, createdAt: -1 });
messageSchema.index({ roomCode: 1, senderId: 1, isSeen: 1 });
messageSchema.index({ roomCode: 1, senderId: 1 });
messageSchema.index({ 'seenBy.userId': 1 });

// ========================================
// HELPER METHODS
// ========================================
messageSchema.methods.isSeenByUser = function (userId) {
  return this.seenBy.some((s) => s.userId.toString() === userId.toString());
};

messageSchema.methods.getSeenByUsers = function () {
  return this.seenBy.map((s) => ({
    userId: s.userId,
    seenAt: s.seenAt,
  }));
};

export const Message = mongoose.model('Message', messageSchema);
