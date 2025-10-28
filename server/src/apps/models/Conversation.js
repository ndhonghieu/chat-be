import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema({

}, { timestamps: true });

export const Conversation = mongoose.model("Conversation", conversationSchema);