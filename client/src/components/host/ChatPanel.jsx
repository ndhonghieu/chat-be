import React, { useEffect, useState } from "react";
import ChatSidebar from "./ChatSidebar";
import ChatWindow from "../shared/ChatWindow";
import { useChatStore } from "../../store/chatStore";
import { chatApi } from "../../services/api";
import { PlusCircle, Loader2 } from "lucide-react";

export default function ChatPanel() {
  const { fetchRooms, rooms, setCurrentRoom, currentRoom, fetchMessages } = useChatStore();
  const [creating, setCreating] = useState(false);

  // Lấy danh sách phòng khi component mount
  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  const handleCreateRoom = async () => {
    try {
      setCreating(true);
      const res = await chatApi.createRoom({ participants: [] });
      if (res.success && res.data) {
        await fetchRooms();
        setCurrentRoom(res.data.roomCode);
        await fetchMessages(res.data.roomCode);
      }
    } catch (err) {
      console.error("❌ Create room error:", err.message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex h-svh bg-gray-50 rounded-2xl shadow-lg overflow-hidden border border-gray-200">
      {/* Sidebar trái */}
      <div className="w-1/3 bg-white border-r flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b bg-gray-50">
          <h2 className="font-semibold text-gray-700 text-xl">💬 Chat Manager</h2>
          <button
            onClick={handleCreateRoom}
            disabled={creating}
            className="flex items-center gap-1 text-md text-green-600 hover:text-green-800 transition"
          >
            {creating ? <Loader2 size={16} className="animate-spin" /> : <PlusCircle size={16} />}
            New
          </button>
        </div>

        {/* Nội dung sidebar */}
        <div className="flex-1 overflow-y-auto">
          <ChatSidebar />
        </div>
      </div>

      {/* Khung chat phải */}
      <div className="flex-1 flex flex-col bg-white">
        {currentRoom ? (
          <ChatWindow />
        ) : (
          <div className="flex items-center justify-center text-gray-500 italic h-full">
            Chọn hoặc tạo phòng để bắt đầu chat
          </div>
        )}
      </div>
    </div>
  );
}
