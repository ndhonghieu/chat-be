import React, { useEffect } from "react";
import { useChatStore } from "../../store/chatStore";
import { useAuth } from "../../hooks/useAuth";

export default function RoomList({ onSelect }) {
  const { rooms, fetchRooms } = useChatStore();
  const { user } = useAuth();

  useEffect(() => {
    if (user?.userId) {
      fetchRooms(user.userId);
    }
  }, [user, fetchRooms]);
  return (
    <div className="space-y-2">
      {rooms.map((room) => (
        <div
          key={room.roomCode}
          onClick={() => onSelect(room)}
          className="p-2 border-none rounded-md cursor-pointer"
        >
          <div className="font-semibold text-sm">{room.roomCode}</div>
          <div className="text-xs text-gray-500">{room.lastMessage}</div>
        </div>
      ))}
    </div>
  );
}
