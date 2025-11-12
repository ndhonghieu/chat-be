import React from "react";
import { useChatStore } from "../../store/chatStore";

export default function RoomList({ onSelect }) {
  const { rooms } = useChatStore();
  return (
    <div className="space-y-2">
      {rooms.map((room) => (
        <div
          key={room.roomCode}
          onClick={() => onSelect(room.roomCode)}
          className="p-2 border rounded-md hover:bg-gray-100 cursor-pointer"
        >
          <div className="font-semibold text-sm">{room.roomCode}</div>
          <div className="text-xs text-gray-500">{room.chatType}</div>
        </div>
      ))}
    </div>
  );
}
