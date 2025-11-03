import './App.css';
import { useEffect, useState } from 'react';
import { io } from "socket.io-client";

//  THAY THẾ CHUỖI  ACCESS TOKEN  (Dán Token vào đây)
const TEMP_ACCESS_TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2OTA1ZjJiMzI5ZDcyODVmNzcxN2ZiMjYiLCJlbWFpbCI6InRlbmFudEBleGFtcGxlLmNvbSIsInVzZXJuYW1lIjoidGVuYW50X3VzZXIiLCJyb2xlIjoidGVuYW50IiwiaWF0IjoxNzYxOTk4ODM2LCJleHAiOjE3NjE5OTk3MzZ9.64kpfaJg6_-HJh-40qfpopaI2L6m0vckktmbTLhACJY";

// Khởi tạo Socket.IO, truyền token qua tham số auth
export const socket = io("http://localhost:4000", {
    transports: ["websocket"],
    auth: { // THÊM THAM SỐ AUTH VỚI TOKEN
        token: TEMP_ACCESS_TOKEN 
    }
});



function App() {
  const [socketId, setSocketId] = useState("");

  useEffect(() => {
    // socket kết nối thành công
    socket.on("connect", () => {
      console.log("Connected to socket:", socket.id);
      setSocketId(socket.id);
    });

    // socket bị ngắt kết nối
    socket.on("disconnect", () => {
      console.log("Disconnected from socket");
      setSocketId("");
    });

    // Cleanup listener khi component bị unmount
    return () => {
      socket.off("connect");
      socket.off("disconnect");
    };
  }, []);

  return (
    <div className="App">
      <header className="App-header">
        <div className="p-10 text-center">
          <h1 className="text-2xl font-bold">💬 MVP Chat Client</h1>
          <p>Socket ID: {socketId}</p>
        </div>
      </header>
    </div>
  );
}

export default App;
