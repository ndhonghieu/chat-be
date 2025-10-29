import http from "http";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { initSocketServer } from "./config/socket.js";

const server = http.createServer(app);

connectDB();

initSocketServer(server);

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => console.log("server running on port: " + PORT));