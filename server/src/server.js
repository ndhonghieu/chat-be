// server.js
import http from 'http';
import dotenv from 'dotenv';
import app from './app.js';
import { connectDB } from './config/db.js';
import { initSocketServer } from './config/socket.js';

// Load environment variables
dotenv.config();

// Create HTTP server
const server = http.createServer(app);

// Connect to MongoDB
connectDB();

// Initialize Socket.IO with authentication
initSocketServer(server);

// Start server
const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`🚀 Server is running on port ${PORT}`);
  console.log(`🔌 Socket.IO is ready with JWT authentication`);
  console.log(`📡 Listening at http://localhost:${PORT}`);
});

export default server;
