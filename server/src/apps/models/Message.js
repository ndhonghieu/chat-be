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
      default: '',
      required: function () {
        return this.type === 'text';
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
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
      },
    ],

    // Soft delete (optional)
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },

    deletedAt: {
      type: Date,
      default: null,
    },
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

messageSchema.methods.softDelete = function () {
  this.isDeleted = true;
  this.deletedAt = new Date();
  return this;
};

messageSchema.methods.editContent = function (newContent, editorUserId) {
  // Lưu nội dung cũ vào history
  this.editHistory.push({
    content: this.content,
    editedAt: this.editedAt || this.createdAt,
    editedBy: editorUserId,
  });

  // Cập nhật nội dung mới
  this.content = newContent;
  this.isEdited = true;
  this.editedAt = new Date();

  return this;
};

export const Message = mongoose.model('Message', messageSchema);
