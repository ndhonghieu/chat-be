import { logger } from "../lib/logger.js";

/**
 * Custom Error Class để tạo lỗi có cấu trúc
 */
export class AppError extends Error {
  constructor(message, statusCode, code = null, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code; // Mã lỗi để client xử lý (VD: "INVALID_TOKEN")
    this.details = details; // Thông tin chi tiết (validation errors, etc)
    this.isOperational = true; // Đánh dấu đây là lỗi có chủ đích

    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Not Found Handler - Bắt route không tồn tại
 */
export const notFoundHandler = (req, res, next) => {
  const error = new AppError(
    `Route ${req.method} ${req.originalUrl} not found`,
    404,
    'ROUTE_NOT_FOUND',
  );
  next(error);
};

/**
 * Global Error Handler - Bắt mọi lỗi trong app
 */
export const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;
  error.stack = err.stack;

  // Log lỗi để debug (có thể thay bằng logger như Winston)
  logger.error('❌ Error:', {
    message: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userId: req.user?.userId || 'anonymous',
  });

  // ========================================
  // XỬ LÝ CÁC LOẠI LỖI CỤ THỂ
  // ========================================

  // 1. Mongoose Validation Error
  if (err.name === 'ValidationError') {
    const message = 'Validation failed';
    const details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    error = new AppError(message, 400, 'VALIDATION_ERROR', details);
  }

  // 2. Mongoose Cast Error (Invalid ObjectId)
  if (err.name === 'CastError') {
    const message = `Invalid ${err.path}: ${err.value}`;
    error = new AppError(message, 400, 'INVALID_ID');
  }

  // 3. Mongoose Duplicate Key Error
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    const message = `${field} already exists`;
    error = new AppError(message, 409, 'DUPLICATE_FIELD', {
      field,
      value: err.keyValue[field],
    });
  }

  // 4. JWT Error
  if (err.name === 'JsonWebTokenError') {
    error = new AppError('Invalid token', 401, 'INVALID_TOKEN');
  }

  if (err.name === 'TokenExpiredError') {
    error = new AppError('Token expired', 401, 'TOKEN_EXPIRED');
  }

  // 5. Multer Error (File upload)
  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      error = new AppError('File too large', 400, 'FILE_TOO_LARGE');
    } else if (err.code === 'LIMIT_FILE_COUNT') {
      error = new AppError('Too many files', 400, 'TOO_MANY_FILES');
    } else {
      error = new AppError('File upload error', 400, 'UPLOAD_ERROR');
    }
  }

  // ========================================
  // CHUẨN HÓA RESPONSE
  // ========================================
  const statusCode = error.statusCode || err.statusCode || 500;
  const code = error.code || 'INTERNAL_SERVER_ERROR';

  // Response body chuẩn
  const response = {
    success: false,
    message: error.message || 'Something went wrong',
    code,
    ...(error.details && { details: error.details }),
  };

  // ⚠️ CHỈ HIỂN THỊ STACK TRACE TRONG DEVELOPMENT
  if (process.env.NODE_ENV === 'development') {
    response.stack = error.stack;
  }

  // ⚠️ KHÔNG LỘ CHI TIẾT LỖI INTERNAL (500) RA NGOÀI
  if (statusCode === 500 && process.env.NODE_ENV === 'production') {
    response.message = 'Internal server error';
    delete response.details;
  }

  res.status(statusCode).json(response);
};

/**
 * Async Handler Wrapper - Tự động bắt lỗi cho async functions
 */
export const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};
