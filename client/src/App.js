import './App.css';
import { useEffect, useState } from 'react';
import { io } from "socket.io-client";

export const socket = io("http://localhost:4000", {
  transports: ["websocket"],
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
