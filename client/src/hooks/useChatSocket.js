import { useEffect, useCallback } from "react";
import socket from "../services/socket";
import { useChatStore } from "../store/chatStore";

export const useChatSocket = (roomCode) => {
  const { addMessage, setTyping, resetMessages } = useChatStore();

  useEffect(() => {
    if (!roomCode) return;

    // Connect and join the room
    socket.connect();
    socket.emit("join_room", roomCode);
    resetMessages();

    // receive message
    socket.on("receive_message", (msg) => {
      addMessage(msg);
    });

    socket.on("typing", ({ userId, isTyping }) => {
      setTyping(userId, isTyping);
    });


    return () => {
      socket.emit("leave_room", roomCode);
      socket.off("receive_message");
      socket.off("typing");
      // socket.disconnect();
    };
  }, [roomCode, addMessage, setTyping, resetMessages]);

  const sendMessage = useCallback((message) => {
    if (!message.roomCode || !message.content?.trim()) return;

    // Gửi lên server
    socket.emit("send_message", message);
    addMessage(message)
  }, [addMessage]);
  return { sendMessage };
};
