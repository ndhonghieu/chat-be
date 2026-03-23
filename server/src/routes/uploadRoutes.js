// routes/uploadRoutes.js
import express from 'express';
import multer from 'multer';
import authenticate from '../apps/middlewares/auth.js';
import FormData from 'form-data';
import axios from 'axios';
import { env } from '../config/env.js';
import { AppError } from '../apps/middlewares/errorHandler.js';
import { getRateLimiters } from '../apps/middlewares/rateLimit.js';
import { logger } from '../apps/lib/logger.js';

const router = express.Router();

// Multer
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new AppError(
          `Invalid file type: ${file.mimetype}. Allowed: jpeg, png, webp, gif`,
          400,
          'INVALID_FILE_TYPE',
        ),
      );
    }
  },
});

router.post(
  '/image/:roomCode',
  authenticate,
  (req, res, next) => {
    const { uploadImageLimiter } = getRateLimiters();
    return uploadImageLimiter(req, res, next);
  },
  upload.single('imageFile'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          isSuccess: false,
          message: 'No image file provided',
        });
      }

      const { roomCode } = req.params;

      if (!roomCode) {
        return res.status(400).json({
          isSuccess: false,
          message: 'Missing room code',
        });
      }

      // Tạo form gửi qua server 103.98
      const form = new FormData();
      form.append('imageFile', req.file.buffer, {
        filename: req.file.originalname,
        contentType: req.file.mimetype,
      });

      const BASE_IMG_URL = `${env.BASE_IMG_URL || 'http://103.98.152.198:3333'}/File/Upload`;
      const uploadRes = await axios.post(BASE_IMG_URL, form, { headers: form.getHeaders() });

      return res.json({
        isSuccess: true,
        message: 'Image uploaded successfully',
        fileURL: uploadRes.data.fileURL,
      });
    } catch (error) {
      logger.error('Image upload failed', { roomCode: req.params.roomCode, error: error.message });
      return res.status(500).json({
        isSuccess: false,
        message: `Upload error: ${error.message}`,
      });
    }
  },
);

export default router;
