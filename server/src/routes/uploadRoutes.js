// routes/uploadRoutes.js
import express from 'express';
import multer from 'multer';

const router = express.Router();

// ✅ Multer cấu hình bộ nhớ tạm
const storage = multer.memoryStorage();

// Single upload
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed!'));
    }
    file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
    cb(null, true);
  },
});

// Multi upload
const uploadMultiple = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 20 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed!'));
    }
    file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
    cb(null, true);
  },
});

// 🧩 ROUTES
router.post('/image', upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No image file provided' });
  }

  const base64 = req.file.buffer.toString('base64');
  const dataUrl = `data:${req.file.mimetype};base64,${base64}`;

  res.json({
    success: true,
    message: 'Image uploaded successfully',
    data: {
      originalName: req.file.originalname,
      size: req.file.size,
      mimetype: req.file.mimetype,
      temporaryUrl: dataUrl,
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    },
  });
});

router.post('/images', uploadMultiple.array('images', 20), (req, res) => {
  if (!req.files?.length) {
    return res.status(400).json({ success: false, message: 'No image files provided' });
  }

  const uploadedImages = req.files.map((file) => ({
    originalName: file.originalname,
    size: file.size,
    mimetype: file.mimetype,
    temporaryUrl: `data:${file.mimetype};base64,${file.buffer.toString('base64')}`,
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
  }));

  res.json({
    success: true,
    message: `${req.files.length} images uploaded successfully`,
    data: { count: req.files.length, images: uploadedImages },
  });
});

export default router;
