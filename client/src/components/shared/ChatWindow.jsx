import React, { useState } from "react";
import { useChatStore } from "../../store/chatStore.js";
import { useChatSocket } from "../../hooks/useChatSocket.js";
import MessageItem from "./MessageItem";
import MessageInput from "./MessageInput";
import { useAuth } from "../../hooks/useAuth.js";
import ChatHeader from "./ChatHeader.jsx";

export default function ChatWindow() {
  const { currentRoom, messages } = useChatStore();
  const [text, setText] = useState("");
  const { user } = useAuth();
  const { sendMessage } = useChatSocket(currentRoom);

  const handleSend = () => {
    if (!text.trim()) return;
    const message = {
      roomCode: currentRoom,
      content: text,
      type: "text",
      senderId: user.userId,
      createdAt: new Date().toISOString(),
    };
    sendMessage(message);
    setText("");
  };


  return (
    <div className="flex flex-col h-full bg-white rounded-2xl shadow">
      <ChatHeader onLeave={() => window.location.reload()} />
      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {Array.isArray(messages) && messages.length > 0 ? (
          messages.map((msg, idx) => (
            <MessageItem key={msg._id || idx} message={msg} />
          ))
        ) : (
          <p className="text-gray-400 text-center">Chưa có tin nhắn nào</p>
        )}

      </div>
      <div className="border-t p-3">
        <MessageInput
          value={text}
          onChange={(e) => setText(e.target.value)}
          onSend={handleSend}
        />
      </div>
    </div>
  );
}
