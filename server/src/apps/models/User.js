// src/apps/models/User.js
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    // ========================================
    // BASIC INFO
    // ========================================
    username: {
      type: String,
      required: true,
      unique: true, // ✅ Đã tự động tạo index, KHÔNG cần schema.index() nữa
      trim: true,
      minlength: 3,
    },

    email: {
      type: String,
      required: true,
      unique: true, // ✅ Đã tự động tạo index, KHÔNG cần schema.index() nữa
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      minlength: 6,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    workday: {
      type: [Date]
    },
    status: {
      type: String,
      enum: ["busy", "available"],
      default: function () {
        if (this && this.role === "staff") {
          return "available";
        }
        return undefined;
      }
    },

    // ========================================
    // ROLE - QUAN TRỌNG cho JWT & Socket Auth
    // ========================================
    role: {
      type: String,
      enum: ['tenant', 'staff', 'host'],
      default: 'tenant',
      required: true,
      index: true, //
    },

    // ========================================
    // OPTIONAL FIELDS
    // ========================================
    avatar: {
      type: String,
      default: null,
    },

    phone: {
      type: String,
      default: null,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    lastLogin: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true, // createdAt, updatedAt
  },
);

// ========================================
// HASH PASSWORD BEFORE SAVE
// ========================================
userSchema.pre('save', async function (next) {
  // Only hash if password is modified
  if (!this.isModified('password')) return next();

  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// ========================================
// METHODS
// ========================================
// Compare password
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Convert to JSON (hide password)
userSchema.methods.toJSON = function () {
  const user = this.toObject();
  delete user.password;
  return user;
};

export const User = mongoose.model('User', userSchema);
