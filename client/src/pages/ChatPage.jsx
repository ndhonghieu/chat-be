import React, { useEffect } from "react";
import { useChatStore } from "../store/chatStore";
import ChatWidget from "../components/tenant/ChatWidget";

export default function ChatPage() {
  const { fetchRooms } = useChatStore();

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  return (
    <div className="flex h-screen bg-gray-50">
      <div className="flex-1 p-4">
        <ChatWidget />
      </div>
    </div>
  );
}
