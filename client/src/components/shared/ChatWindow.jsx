import React, { useState, useEffect, useRef } from "react";
import { useChatStore } from "../../store/chatStore.js";
import { useChatSocket } from "../../hooks/useChatSocket.js";
import MessageItem from "./MessageItem";
import MessageInput from "./MessageInput";
import { useAuth } from "../../hooks/useAuth.js";
import ChatHeader from "./ChatHeader.jsx";
import TypingIndicator from "../TypingIndicator.jsx";

export default function ChatWindow({ onLeaveRoom }) {
  const { currentRoom, messages, typingUsers, fetchRooms, fetchMessages } = useChatStore();
  const [text, setText] = useState("");
  const { user } = useAuth();
  const { sendMessage, sendTyping, stopTyping, leaveRoom, markMessagesAsSeen } = useChatSocket(currentRoom);
  const [isTyping, setIsTyping] = useState(false);
  const bottomRef = useRef(null);

  const scrollToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    setText("");
    scrollToBottom();
  }, [currentRoom, messages]);

  const handleSend = (imageMessage) => {
    if (imageMessage) {
      sendMessage({
        roomCode: currentRoom,
        type: imageMessage.type,
        content: "",
        imageUrl: imageMessage.imageUrl,
        senderId: user.userId,
        createdAt: new Date().toISOString(),
      });

      fetchRooms(user.userId);
      fetchMessages(currentRoom);
      return;
    }

    if (!text.trim()) return;
    sendMessage({
      roomCode: currentRoom,
      content: text,
      type: "text",
      senderId: user.userId,
      createdAt: new Date().toISOString(),
    });

    setText("");
    setIsTyping(false);
    stopTyping();
    fetchRooms(user.userId);
    fetchMessages(currentRoom);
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

  const handleLeaveRoom = () => {
    leaveRoom();
    onLeaveRoom?.();
  }

  useEffect(() => {
    if (!messages || messages.length === 0) return;
    const messageIds = messages
      .filter(msg => !msg.seenBy?.some(s => s.userId === user.userId))
      .map(msg => msg._id);
    if (messageIds.length > 0) {
      console.log("Marking messages as seen:", messageIds);
      markMessagesAsSeen(messageIds);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl shadow">
      <ChatHeader onLeave={handleLeaveRoom} />
      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {Array.isArray(messages) && messages.length > 0 ? (
          messages.map((msg, idx) => (
            <MessageItem key={msg._id || idx} message={msg} />
          ))
        ) : (
          <p className="text-gray-400 text-center">Chưa có tin nhắn nào</p>
        )}

        {Object.values(typingUsers).some(v => v === true) && (
          <div className="mt-2">
            <TypingIndicator />
          </div>
        )}
        <div ref={bottomRef} />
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
