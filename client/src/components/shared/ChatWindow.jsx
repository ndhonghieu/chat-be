import React, { useEffect, useState } from "react";
import { useChatStore } from "../../store/chatStore.js";
import { useChatSocket } from "../../hooks/useChatSocket.js";
import MessageItem from "./MessageItem";
import MessageInput from "./MessageInput";
import { useAuth } from "../../hooks/useAuth.js";
import ChatHeader from "./ChatHeader.jsx";
import TypingIndicator from "../TypingIndicator.jsx";
import socket from "../../services/socket.js";

export default function ChatWindow() {
  const { currentRoom, messages, typingUsers } = useChatStore();
  const [text, setText] = useState("");
  const { user } = useAuth();
  const { sendMessage, sendTyping, stopTyping } = useChatSocket(currentRoom);
  const [isTyping, setIsTyping] = useState(false);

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
    stopTyping();
  };

  const handleChange = (e) => {
    setText(e.target.value);

    if (!isTyping) {
      setIsTyping(true);
      sendTyping(); // gửi lên server
    }

    // Dừng typing sau 1.5s không nhập
    clearTimeout(window.typingTimeout);
    window.typingTimeout = setTimeout(() => {
      setIsTyping(false);
      stopTyping();
    }, 1500);
  };

  useEffect(() => {
    window.socket = socket;
  }, [])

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

        {typingUsers.length > 0 && (
          <div className="mt-2">
            <TypingIndicator />
          </div>
        )}

      </div>
      <div className="border-t p-3">
        <MessageInput
          value={text}
          onChange={handleChange}
          onSend={handleSend}
        />
      </div>
    </div>
  );
}
