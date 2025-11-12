import React from "react";
import RoomList from "../shared/RoomList";
import { useChatStore } from "../../store/chatStore";
import { SendHorizonal } from "lucide-react";

export default function TenantChatSidebar({ onSelectRoom }) {
  const { fetchMessages, rooms, createRoom } = useChatStore();

  const handleCreateConversation = async () => {
    try {
      // Tạo room mới
      const newRoom = await createRoom(); // giả sử trả về object { code, ... }
      if (newRoom?.code) {
        onSelectRoom(newRoom.code);
      }
    } catch (err) {
      console.error("Cannot create new room", err);
    }
  }

  return (
    <div className="flex flex-col h-full p-4 gap-4">
      {/* Sidebar Title */}
      <h2 className="text-2xl font-bold text-gray-800 border-b border-gray-200 pb-2 mb-2">
        Let's Chat!
      </h2>

      {/* New Conversation */}
      <div>
        <h3 className="font-semibold text-gray-800 text-lg mb-1">Start a new chat</h3>
        <div
          className="bg-white rounded-xl shadow-sm hover:shadow-lg transition-shadow p-4 flex justify-between items-center"
          onClick={handleCreateConversation}
        >
          <div>
            <h3 className="font-semibold text-gray-800 text-lg">New Conversation</h3>
            <p className="text-gray-500 text-sm mt-1">We typically reply in a few minutes</p>
          </div>
          <div className="p-2 rounded-full text-green-500">
            <SendHorizonal size={20} />
          </div>
        </div>
      </div>

      {/* Room List */}
      <div>
        <h3 className="font-semibold text-gray-800 text-lg mb-1">Recent</h3>
        {rooms && rooms.length > 0 && (
          <div className="flex-1 bg-white rounded-xl shadow-sm hover:shadow-lg transition-shadow p-4 overflow-y-auto">
            <RoomList onSelect={(code) => fetchMessages(code)} />
          </div>
        )}
        {(!rooms || rooms.length === 0) && (
          <div className="flex-1 bg-white rounded-xl flex items-center justify-center text-gray-500 italic">
            No recent chats
          </div>
        )}
      </div>

    </div>
  );
}
