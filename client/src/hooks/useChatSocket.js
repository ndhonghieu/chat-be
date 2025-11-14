import { useEffect, useCallback, useRef } from "react";
import socket from "../services/socket";
import { useChatStore } from "../store/chatStore";

export const useChatSocket = (roomCode) => {
  const { addMessage, setTyping } = useChatStore();
  const currentRoomRef = useRef(null);

  // Connect socket nếu chưa connect
  useEffect(() => {
    if (!socket.connected) {
      socket.connect();
    }
  }, []);

  const handleReceive = useCallback((msg) => addMessage(msg), [addMessage]);
  const handleTyping = useCallback(({ userId, isTyping }) => setTyping(userId, isTyping), [setTyping]);

  useEffect(() => {
    if (!roomCode) return;

    // có room cũ -> leave 
    if (currentRoomRef.current && currentRoomRef.current !== roomCode) {
      socket.emit("leave_room", currentRoomRef.current);
      socket.off("receive_message", handleReceive);
      socket.off("typing", handleTyping);
    }


    // Join room mới
    socket.emit("join_room", roomCode);
    currentRoomRef.current = roomCode;

    // Set up listeners
    socket.on("receive_message", handleReceive);
    socket.on("typing", handleTyping);

    return () => {
      socket.off("receive_message", handleReceive);
      socket.off("typing", handleTyping);
    };
  }, [roomCode, handleReceive, handleTyping]);

  const leaveRoom = useCallback(() => {
    if (currentRoomRef.current) {
      socket.emit("leave_room", currentRoomRef.current);
      socket.off("receive_message", handleReceive);
      socket.off("typing", handleTyping);
      currentRoomRef.current = null;
    }
  }, [handleReceive, handleTyping]);

  const sendMessage = useCallback((message) => {
    if (!message.roomCode || !message.content?.trim()) return;

    // Gửi lên server
    socket.emit("send_message", message);
    addMessage(message)
  }, [addMessage]);
  return { sendMessage, leaveRoom };
};
