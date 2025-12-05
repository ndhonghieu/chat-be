import React, { useEffect } from "react";
import { useChatStore } from "../../store/chatStore";
import { useAuth } from "../../hooks/useAuth";
import { formatTime } from "../../utils/formatTime";

export default function RoomList({ onSelect }) {
  const { rooms, fetchRooms } = useChatStore();
  const { user } = useAuth();

  useEffect(() => {
    if (user?.userId) {
      fetchRooms(user.userId);
    }
  }, [user, fetchRooms]);
  return (
    <div className="space-y-2 px-1">
      {rooms.map((room) => (
        <div
          key={room.roomCode}
          onClick={() => onSelect(room)}
          className="p-2 border-none rounded-md cursor-pointer hover:bg-gray-100 flex items-center justify-between"
        >
          {/* Nội dung chính */}
          <div className="flex flex-col w-full">
            <div className="flex justify-between">
              <span className="font-semibold text-sm">
                {room.roomCode}
              </span>
              <span className="text-xs text-gray-400 whitespace-nowrap">
                {formatTime(room.lastMessage?.timestamp)}
              </span>
            </div>
            <div className="flex justify-between items-center overflow-hidden">
              <span className="text-xs text-gray-500 truncate">
                {room.lastMessage?.sender?.userId === user.userId ? "You: " : `${room.lastMessage?.sender?.name}: `}
                {room.lastMessage?.content ?? "No messages"}
              </span>
              {room.unseenCount > 0 && (
                <div className="ml-2 flex-shrink-0 flex items-center justify-center bg-green-500 text-white text-[10px] font-bold rounded-full w-5 h-5">
                  {room.unseenCount > 9 ? "9+" : room.unseenCount}
                </div>
              )}

            </div>

          </div>
        </div>
      ))}
    </div>
  );
}
