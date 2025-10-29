import mongoose from "mongoose";
import { env } from "./env.js";

// Lấy thông tin từ biến môi trường
const HOST = env.MONGO_HOST;
const PORT = env.MONGO_PORT;
const DBNAME = env.MONGO_DATABASE;
// CHUỖI KẾT NỐI KHÔNG CÓ USER/PASS
// Định dạng: mongodb://host:port/
const uri = `mongodb://${HOST}:${PORT}/`;

// Hàm kết nối
export const connectDB = async () => {
  try {
    await mongoose.connect(uri);
    console.log("MongoDB connected successfully");
  } catch (error) {
    console.error("MongoDB connection error:", error);
    process.exit(1);
  }
};

// Hàm lấy database object
export const getDb = () => dbConnection;




