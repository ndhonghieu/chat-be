import React from "react";
import { useChatStore } from "../store/chatStore";

export default function ChatSidebar() {
  const { rooms, fetchMessages } = useChatStore();

  return (
    <aside className="w-1/4 border-r bg-white p-4">
      <h2 className="font-semibold mb-4">Danh sách hội thoại</h2>
      <ul className="space-y-2">
        {rooms.map((room) => (
          <li
            key={room.roomCode}
            onClick={() => fetchMessages(room.roomCode)}
            className="cursor-pointer hover:bg-gray-100 p-2 rounded-md"
          >
            {room.chatType === "group" ? "Nhóm" : "1-1"} — {room.roomCode}
          </li>
        ))}
      </ul>
    </aside>
  );
}
