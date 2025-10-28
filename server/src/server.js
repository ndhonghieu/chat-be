import http from "http";
import { Server } from "socket.io";
import app from "./app.js";
import { connectToServer } from "./config/db.js";

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    credentials: true,
  }
});

io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);

  socket.on("disconnect", () => {
    console.log("Socket disconnected:", socket.id);
  });
});

connectToServer();


const PORT = process.env.PORT || 4000;
server.listen(4000, () => console.log("server running on port: " + PORT));