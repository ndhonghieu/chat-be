import React from "react";
import { useChatStore } from "../store/chatStore";
import { X } from "lucide-react";

export default function ChatHeader({ onLeave }) {
  const { currentRoom, rooms } = useChatStore();
  const room = rooms.find((r) => r.roomCode === currentRoom);

  if (!room)
    return (
      <div className="p-3 border-b text-gray-400 text-sm">
        Chưa chọn phòng chat
      </div>
    );

  return (
    <div className="flex items-center justify-between p-3 border-b bg-white rounded-t-2xl">
      <div>
        <h2 className="font-semibold text-gray-800">{room.chatType.toUpperCase()} Chat</h2>
        <p className="text-xs text-gray-500">
          Room ID: {room.roomCode}
          {room.participantCount && ` • ${room.participantCount} users`}
        </p>
      </div>

      <button
        className="p-2 text-gray-500 hover:text-red-500 transition"
        onClick={onLeave}
        title="Rời phòng"
      >
        <X size={18} />
      </button>
    </div>
  );
}
