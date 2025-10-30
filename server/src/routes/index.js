// routes/index.js
import express from 'express';
import authRoutes from './authRoutes.js';
import uploadRoutes from './uploadRoutes.js';
// Import thêm các routes khác nếu có
// import userRoutes from './userRoutes.js';
// import roomRoutes from './roomRoutes.js';
// import messageRoutes from './messageRoutes.js';

const router = express.Router();

// Mount routes
router.use('/auth', authRoutes); // /api/auth/*
router.use('/upload', uploadRoutes); // /api/upload/*
// router.use('/users', userRoutes);     // /api/users/*
// router.use('/rooms', roomRoutes);     // /api/rooms/*
// router.use('/messages', messageRoutes); // /api/messages/*

// API health check
router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'API is running',
    timestamp: new Date().toISOString(),
  });
});

export default router;
