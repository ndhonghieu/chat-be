// src/apps/models/User.js
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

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
    name: {
      type: String,
    },

    workday: {
      type: [Date]
    },
    status: {
      type: String,
      enum: ["busy", "available"],
      default: function () {
        if (this && this.role === "Staff") {
          return "available";
        }
        return undefined;
      }
    },
    // ROLE - QUAN TRỌNG cho JWT & Socket Auth
    role: {
      type: String,
      enum: ['User', 'Manager', 'Staff', 'Host', 'System'],
      default: 'User',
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
    _id: false,
  },
);

export const User = mongoose.model('User', userSchema);
