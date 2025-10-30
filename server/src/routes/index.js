// routes/index.js
import express from 'express';
import authRoutes from './authRoutes.js';
import chatRoutes from './chatRoutes.js'; // ← THÊM DÒNG NÀY

const router = express.Router();

// ========================================
// MOUNT ROUTES
// ========================================
router.use('/auth', authRoutes);
router.use('/chat', chatRoutes);

// ========================================
// API HEALTH CHECK
// ========================================
router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'API is running',
    timestamp: new Date().toISOString(),
  });
});

export default router;
