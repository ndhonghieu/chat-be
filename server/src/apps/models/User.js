// src/apps/models/User.js
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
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
    // ROLE - QUAN TRỌNG cho JWT & Socket Auth
    role: {
      type: String,
      enum: ['tenant', 'staff', 'host', 'system'],
      default: 'tenant',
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
  },
  {
    timestamps: true,
  },
);

export const User = mongoose.model('User', userSchema);
