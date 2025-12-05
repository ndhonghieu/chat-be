import React, { useEffect } from "react";
import ChatSidebar from "./ChatSidebar";
import ChatWindow from "../shared/ChatWindow";
import { useChatStore } from "../../store/chatStore";

export default function ChatPanel() {
  const { currentRoom, fetchMessages } = useChatStore();

  useEffect(() => {
    if (currentRoom) {
      fetchMessages(currentRoom);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentRoom]);

  return (
    <div className="flex h-svh bg-gray-50 overflow-hidden">
      {/* Sidebar trái */}
      <div className="w-1/3 bg-white border-r flex flex-col rounded-2xl shadow-lg border border-gray-200 overflow-hidden">
        <ChatSidebar />
      </div>

      {/* Khung chat phải */}
      <div className="flex-1 flex flex-col bg-white rounded-2xl shadow-lgborder border-gray-200">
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
