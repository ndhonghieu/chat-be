import React, { useState } from "react";
import { chatApi } from "../../services/api";
import { useChatStore } from "../../store/chatStore";
import { useAuth } from "../../hooks/useAuth";
import { useChatSocket } from "../../hooks/useChatSocket";

export default function JoinRoomInput() {
  const [code, setCode] = useState("");
  const { fetchRooms, fetchMessages, setCurrentRoom, currentRoom } = useChatStore();
  const { user } = useAuth();
  const { joinRoom } = useChatSocket(currentRoom);

  const handleJoin = async () => {
    try {
      const res = await chatApi.getRoomInfo(code.trim());
      if (res.success) {
        const roomCode = res.data.roomCode;
        setCurrentRoom(roomCode);
        joinRoom(roomCode);
        fetchRooms(user.userId);
        fetchMessages(roomCode);
      }
      setCode("");
    } catch {
      alert("❌ Không tìm thấy room này");
    }
  };

  return (
    <div className="flex gap-2 my-2">
      <input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Enter the room code..."
        className="border rounded-xl px-2 py-1 flex-1"
      />
      <button
        onClick={handleJoin}
        className="bg-green-500 text-white px-3 py-1 rounded-xl"
      >
        Join
      </button>
    </div>
  );
}
