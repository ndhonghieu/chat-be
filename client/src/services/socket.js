import { io } from "socket.io-client";
import Cookies from 'js-cookie';
import { refreshTokenAPI } from "./authService";

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || "http://localhost:4000";

// Khởi tạo Socket.IO client
const socket = io(SOCKET_URL, {
  withCredentials: true,
  autoConnect: false,
  transports: ["websocket"],
  auth: (cb) => {
    // JWT lấy từ hệ thống booking (đã login)
    const token = Cookies.get("accessToken");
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
  console.warn("Socket disconnected: ", reason);
});

socket.on("token_expired", async () => {
  try {
    const { accessToken } = await refreshTokenAPI();
    socket.auth = { token: accessToken };
    socket.connect();
  } catch (err) {
    console.error("Socket token refresh failed:", err);
  }
});

export default socket;
