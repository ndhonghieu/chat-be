import React, { useEffect } from "react";
import RoomList from "../shared/RoomList";
import { useChatStore } from "../../store/chatStore";
import { SendHorizonal } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";

export default function TenantChatSidebar({ onSelectRoom }) {
  const { rooms, createRoom, fetchRooms } = useChatStore();
  const { user } = useAuth();

  const handleCreateConversation = async () => {
    try {
      // Tạo room mới
      const { room } = await createRoom();
      if (room?.roomCode) {
        onSelectRoom(room.roomCode);
      }

    } catch (err) {
      console.error("Cannot create new room", err);
    }
  }

  const handleSelectRoom = async (room) => {
    onSelectRoom(room.roomCode);
  };

  useEffect(() => {
    fetchRooms(user.userId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.userId])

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
          className="bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow p-4 flex justify-between items-center"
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
      <div className="flex flex-col flex-1">
        <h3 className="font-semibold text-gray-800 text-lg mb-1">Recent</h3>

        {rooms && rooms.length > 0 ? (
          <div className="flex-1 bg-gray-50 rounded-xl p-4 overflow-y-auto">
            <RoomList onSelect={handleSelectRoom} />
          </div>
        ) : (
          <div className="flex-1 bg-gray-50 rounded-xl flex items-center justify-center p-4">
            <span className="text-gray-500 italic">No recent chats</span>
          </div>
        )}
      </div>

    </div>
  );
}
