import mongoose from "mongoose";
import { env } from "./env.js";

// Lấy thông tin từ biến môi trường
const HOST = env.MONGO_HOST;
const PORT = env.MONGO_PORT;
const DBNAME = env.MONGO_DATABASE;
// CHUỖI KẾT NỐI KHÔNG CÓ USER/PASS
// Định dạng: mongodb://host:port/
const uri = `mongodb://${HOST}:${PORT}/`;
let dbConnection;

// Hàm kết nối
export const connectToServer = async () => {
  try {
    await mongoose.connect(uri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log("MongoDB connected successfully");
    console.log(mongoose.connection.name);
    dbConnection = mongoose.connection.db;
    return dbConnection;
  } catch (error) {
    console.error("MongoDB connection error:", error);
    process.exit(1);
  }
};

// Hàm lấy database object
export const getDb = () => dbConnection;




