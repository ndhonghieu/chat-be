// src/apps/models/User.js
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: uuidv4,
    },
    username: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      unique: true,
      sparse: true, // Cho phép nhiều null (guest users)
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      select: false,
      minlength: 6,
    },

    isGuest: {
      type: Boolean,
      default: false,
    },

    branchId: {
      type: mongoose.Schema.Types.Mixed, // String hoặc Array
      default: null,
    },

    name: {
      type: String,
      trim: true,
    },

    workday: {
      type: [Date],
    },
    status: {
      type: String,
      enum: ['busy', 'available', null],
      default: null, // null cho tất cả user
    },
    // ROLE - QUAN TRỌNG cho JWT & Socket Auth
    role: {
      type: String,
      enum: ['Tenant', 'Manager', 'Staff', 'Host', 'System'],
      default: 'Tenant',
      required: true,
      index: true, //
    },
    // OPTIONAL FIELDS
    avatar: {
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
    lastSeen: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// ✅ THÊM pre-save hook để hash password
userSchema.pre('save', async function (next) {
  if (!this.isModified('password') || !this.password) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// ✅ THÊM method comparePassword
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password) return false;
  return bcrypt.compare(candidatePassword, this.password);
};

export const User = mongoose.model('User', userSchema);
