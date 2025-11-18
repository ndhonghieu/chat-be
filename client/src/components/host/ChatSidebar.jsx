import React from "react";
import { useChatStore } from "../../store/chatStore";
import JoinRoomInput from "./JoinRoomInput";
import RoomList from "../shared/RoomList";

export default function ChatSidebar() {
  const { rooms, fetchMessages } = useChatStore();

  return (
    <div className="flex flex-col h-full p-4 gap-4">
      {/* Join Room */}
      <div>
        <h3 className="font-semibold text-gray-800 text-sm mb-1">Join room</h3>
        <div className="bg-gray-50 rounded-xl p-3 shadow-sm">
          <JoinRoomInput />
        </div>
      </div>

      {/* Room List */}
      <div className="flex-1 flex flex-col mt-2">
        <h3 className="font-semibold text-gray-800 text-sm mb-2">Recent rooms</h3>
        {rooms && rooms.length > 0 ? (
          <div className="flex-1 bg-white rounded-xl shadow-sm border overflow-y-auto">
            <RoomList onSelect={(room) => fetchMessages(room.roomCode)} />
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
