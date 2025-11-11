import React, { useEffect } from "react";
import ChatSidebar from "../components/ChatSidebar";
import ChatWindow from "../components/ChatWindow";
import { useChatStore } from "../store/chatStore";

export default function ChatPage() {
  const { fetchRooms } = useChatStore();

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  return (
    <div className="flex h-screen bg-gray-50">
      <ChatSidebar />
      <div className="flex-1 p-4">
        <ChatWindow />
      </div>
    </div>
  );
}
