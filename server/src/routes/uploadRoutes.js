// routes/uploadRoutes.js
import express from 'express';
import multer from 'multer';
import authenticate from '../apps/middlewares/auth.js';
import FormData from 'form-data';

const router = express.Router();

// Multer
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.post('/image/:roomCode', authenticate, upload.single("image"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        isSuccess: false,
        message: "No image file provided"
      });
    }

    const { currentRoom } = req.body;

    if (!currentRoom) {
      return res.status(400).json({
        isSuccess: false,
        message: "Missing room code",
      });
    }

    // Tạo form gửi qua server 103.98
    const form = new FormData();
    form.append("RoomCode", currentRoom);
    form.append("ImageFile", req.file.buffer, req.file.originalname);

    const uploadRes = await fetch("http://103.98.152.198:3333", {
      method: "POST",
      body: form,
      headers: form.getHeaders(),
    });

    const result = await uploadRes.json();

    return res.json({
      isSuccess: true,
      message: "Image uploaded successfully",
      fileURL: result.fileURL,
    });

  } catch (error) {
    return res.status(500).json({
      isSuccess: false,
      message: `Upload error: ${error.message}`,
    });
  }
});

export default router;
