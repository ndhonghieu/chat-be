import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    roomCode: {
      type: String,
      required: true,
      index: true,
    },
    senderId: {
      type: String,
      ref: 'User',
      required: true,
      index: true,
    },
    content: {
      type: String,
      default: '',
      required: function () {
        return this.type === 'text';
      },
    },
    type: {
      type: String,
      enum: ['text', 'image', 'system'],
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
          type: String,
          ref: 'User',
        },
        seenAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    isEdited: {
      type: Boolean,
      default: false,
      index: true,
    },

    editedAt: {
      type: Date,
      default: null,
    },

    // Lưu lịch sử chỉnh sửa (immutability)
    editHistory: [
      {
        content: {
          type: String,
          required: true,
        },
        editedAt: {
          type: Date,
          default: Date.now,
        },
        editedBy: {
          type: String,
          ref: 'User',
        },
      },
    ],

    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },

    replyTo: {
      messageId: { type: String, default: null },
      content: { type: String, default: null },
      senderName: { type: String, default: null },
      type: { type: String, default: 'text' },
    },

    deletedAt: {
      type: Date,
      default: null,
    },

    isUnsent: {
      type: Boolean,
      default: false,
      index: true,
    },

    unsentAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

// ✅ OPTIMIZED INDEXES
messageSchema.index({ roomCode: 1, createdAt: -1 });
messageSchema.index({ roomCode: 1, senderId: 1, 'seenBy.userId': 1 });
messageSchema.index({ roomCode: 1, 'seenBy.userId': 1, senderId: 1 });
messageSchema.index({ _id: 1, roomCode: 1, senderId: 1 });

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

messageSchema.virtual('sender', {
  ref: 'User',
  localField: 'senderId',
  foreignField: '_id',
  justOne: true,
});
messageSchema.set('toObject', { virtuals: true });
messageSchema.set('toJSON', { virtuals: true });

messageSchema.methods.editContent = function (newContent, editedBy) {
  this.editHistory.push({ content: this.content, editedAt: new Date(), editedBy });
  this.content = newContent;
  this.isEdited = true;
  this.editedAt = new Date();
};

export const Message = mongoose.model('Message', messageSchema);
