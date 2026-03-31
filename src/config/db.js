// config/db.js
import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../apps/lib/logger.js';

// Lấy thông tin từ biến môi trường
const HOST = env.MONGO_HOST;
const PORT = env.MONGO_PORT;
const DBNAME = env.MONGO_DATABASE;

// Chuỗi kết nối MongoDB
const uri = `mongodb://${HOST}:${PORT}/${DBNAME}`;

// Hàm kết nối MongoDB
export const connectDB = async () => {
  try {
    await mongoose.connect(uri);
    logger.info('MongoDB connected successfully', {
      host: HOST,
      port: PORT,
      database: DBNAME,
    });
  } catch (error) {
    logger.error('MongoDB connection failed', {
      host: HOST,
      port: PORT,
      database: DBNAME,
      error,
    });
    process.exit(1);
  }
};

// Lắng nghe các event của mongoose connection
mongoose.connection.on('connected', () => {
  logger.info('Mongoose connection established');
  console.log(`✅ MongoDB connected to: ${DBNAME}`);
});

mongoose.connection.on('error', (err) => {
  logger.error('Mongoose connection error', {
    error: err,
  });
});

mongoose.connection.on('disconnected', () => {
  logger.warn('Mongoose disconnected from MongoDB');
});

// Graceful shutdown
process.on('SIGINT', async () => {
  try {
    await mongoose.connection.close();
    logger.info('Mongoose connection closed due to app termination (SIGINT)');
    process.exit(0);
  } catch (error) {
    logger.error('Error during MongoDB graceful shutdown', {
      error,
    });
    process.exit(1);
  }
});

// Export mongoose instance nếu cần
export default mongoose;
