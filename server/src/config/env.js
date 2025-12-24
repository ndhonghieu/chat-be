import dotenv from "dotenv";
dotenv.config();

export const env = {
  PORT: process.env.PORT || 4000,
  MONGO_HOST: process.env.MONGO_HOST,
  MONGO_PORT: process.env.MONGO_PORT,
  MONGO_DATABASE: process.env.MONGO_DATABASE,
  REDIS_URL: process.env.REDIS_URL,
  BASE_IMG_URL: process.env.BASE_IMG_URL,
  LOG_LEVEL: process.env.LOG_LEVEL || "info",
};
