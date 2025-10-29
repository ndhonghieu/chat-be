import { Server } from "socket.io";
import { env } from "./env.js";
import { createClient } from "redis";
import { createAdapter } from "@socket.io/redis-adapter";

export const initSocketServer = async (httpServer) => {
  // Tạo server socket 
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      credentials: true,
    },
  });

  // Tạo redis client
  const pubClient = createClient({ url: env.REDIS_URL });
  const subClient = pubClient.duplicate();

  // Kết nối redis client
  await Promise.all([pubClient.connect(), subClient.connect()]);
  io.adapter(createAdapter(pubClient, subClient));

  // Lắng nghe kết nối từ client
  io.on("connection", (socket) => {
    console.log("Socket connected:", socket.id);

    socket.on("disconnect", () => {
      console.log("Socket disconnected:", socket.id);
    });
  });

  return io;
}