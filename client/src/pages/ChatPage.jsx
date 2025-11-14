import React from "react";
import ChatWidget from "../components/tenant/ChatWidget";

export default function ChatPage() {
  return (
    <div className="flex h-screen bg-gray-50">
      <div className="flex-1 p-4">
        <ChatWidget />
      </div>
    </div>
  );
}
