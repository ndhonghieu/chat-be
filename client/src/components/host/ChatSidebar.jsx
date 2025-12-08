import React, { useEffect, useState } from "react";
import { useChatStore } from "../../store/chatStore";
import JoinRoomInput from "./JoinRoomInput";
import RoomList from "../shared/RoomList";
import { PlusCircle, Loader2 } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { useChatSocket } from "../../hooks/useChatSocket";

export default function ChatSidebar() {
  const {
    rooms,
    messages,
    fetchRooms,
    createRoom,
    currentRoom,
    fetchMessages,
    setCurrentRoom
  } = useChatStore();
  const { joinRoom, markMessagesAsSeen } = useChatSocket(currentRoom);
  const { user } = useAuth();
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    fetchRooms(user?.userId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleCreateRoom = async () => {
    try {
      setCreating(true);
      const { room } = await createRoom();
      joinRoom(room?.roomCode);
      await fetchRooms(user?.userId)
    } catch (err) {
      console.error("❌ Create room error:", err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleSelectRoom = async (room) => {
    setCurrentRoom(room.roomCode);
    joinRoom(room.roomCode);
    await fetchMessages(room.roomCode);
    const messageIds = messages
      .filter(msg => !msg.seenBy?.some(s => s.userId === user.userId))
      .map(msg => msg._id);
    if (messageIds.length > 0) {
      markMessagesAsSeen(messageIds);
    }
    fetchRooms(user.userId);
  };

  return (
    <div className="flex flex-col h-full p-3 gap-4 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b">
        <h2 className="font-semibold text-gray-700 text-xl">💬 Chat Manager</h2>
        <button
          onClick={handleCreateRoom}
          disabled={creating}
          className="flex items-center gap-1 text-md text-green-600 hover:text-green-800 transition"
        >
          {creating ? <Loader2 size={16} className="animate-spin" /> : <PlusCircle size={16} />}
          New chat
        </button>
      </div>

      {/* Join Room */}
      <div>
        <h3 className="font-semibold text-gray-800 text-sm mb-1">Join room</h3>
        <JoinRoomInput />
      </div>

      {/* Room List */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <h3 className="font-semibold text-gray-800 text-sm mb-2">Recent rooms</h3>

        {rooms && rooms.length > 0 ? (
          <div className="flex-1 bg-white overflow-y-auto">
            <RoomList onSelect={handleSelectRoom} />
          </div>
        ) : (
          <div className="flex-1 bg-gray-50 rounded-xl flex items-center justify-center text-gray-400 text-sm italic">
            No active chats
          </div>
        )}
      </div>
    </div>
  );
}
