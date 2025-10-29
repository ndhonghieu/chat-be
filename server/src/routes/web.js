import express from "express";
import { createRoom } from "../apps/controllers/chatController.js";
import { authenticate } from '../apps/middlewares/auth.js';

const router = express.Router();

router.post('/room', authenticate, createRoom);

// Example route 
router.get("/status", (req, res) => {
  res.json({ status: "API is running" });
});

export default router;