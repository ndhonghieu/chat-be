// config/db.js
import mongoose from 'mongoose';
import { env } from './env.js';

// Lấy thông tin từ biến môi trường
const HOST = env.MONGO_HOST;
const PORT = env.MONGO_PORT;
const DBNAME = env.MONGO_DATABASE;

// Chuỗi kết nối MongoDB
const uri = `mongodb://${HOST}:${PORT}/${DBNAME}`;

// Hàm kết nối MongoDB
export const connectDB = async () => {
  try {
    await mongoose.connect(uri, {
      // Optional: Các options cho mongoose
      // useNewUrlParser: true,
      // useUnifiedTopology: true,
    });
    console.log(`✅ MongoDB connected successfully to database: ${DBNAME}`);
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  }
};

// Lắng nghe các event của mongoose connection
mongoose.connection.on('connected', () => {
  console.log('📦 Mongoose connected to MongoDB');
});

mongoose.connection.on('error', (err) => {
  console.error('❌ Mongoose connection error:', err);
});

mongoose.connection.on('disconnected', () => {
  console.log('📦 Mongoose disconnected from MongoDB');
});

// Graceful shutdown
process.on('SIGINT', async () => {
  await mongoose.connection.close();
  console.log('📦 Mongoose connection closed due to app termination');
  process.exit(0);
});

// Export mongoose instance nếu cần
export default mongoose;
