import { io } from "socket.io-client";

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || "http://localhost:4000";
// Hard-coded token for testing
const TEMP_ACCESS_TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2OTA1ZjJiMzI5ZDcyODVmNzcxN2ZiMjciLCJlbWFpbCI6InRlbmFudEBleGFtcGxlLmNvbSIsInVzZXJuYW1lIjoidGVuYW50X3VzZXIiLCJyb2xlIjoidGVuYW50In0.BD_bMRBPg4cWX3OKOeFHYawAIh1-DXF3Vcbx6F7qhCY";


// Khởi tạo Socket.IO client
const socket = io(SOCKET_URL, {
  withCredentials: true,
  autoConnect: false,
  transports: ["websocket"],
  auth: (cb) => {
    // JWT lấy từ hệ thống booking (đã login)
    const token = localStorage.getItem("accessToken") || sessionStorage.getItem("accessToken") || TEMP_ACCESS_TOKEN;
    cb({ token });
  },
});

// Lắng nghe khi kết nối thành công
socket.on("connect", () => {
  console.log("Connected to Socket.IO server:", socket.id);
});

// Lắng nghe lỗi xác thực hoặc lỗi khác
socket.on("connect_error", (err) => {
  console.error("Socket connection error:", err.message);
});

socket.on("disconnect", (reason) => {
  console.warn("Disconnected: ", reason);
});

socket.on("token_expired", () => {
  console.log("Token expired, please refresh");
});

socket.on("send_message", async (msg) => {
  io.to(msg.roomCode).emit("receive_message", msg);
})

export default socket;
