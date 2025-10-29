import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  role: {
    type: String,
    enum: ["tenant", "staff", "host"],
    required: true
  },
})

export const User = mongoose.model("User", userSchema);