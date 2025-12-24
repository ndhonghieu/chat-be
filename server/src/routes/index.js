// routes/index.js
import express from 'express';
import authRoutes from './authRoutes.js';
import chatRoutes from './chatRoutes.js';
import uploadRoutes from './uploadRoutes.js';
import userRoutes from './userRoutes.js';
import { lazyApiLimiter } from '../apps/middlewares/lazyApiLimiter.js';

const router = express.Router();

router.use(lazyApiLimiter)

// ========================================
// MOUNT ROUTES
// ========================================
router.use('/auth', authRoutes);
router.use('/chat', chatRoutes);
router.use('/upload', uploadRoutes);
router.use('/user', userRoutes);

export default router;
