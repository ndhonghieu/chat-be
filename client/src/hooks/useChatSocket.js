import { useEffect, useCallback, useRef } from "react";
import socket from "../services/socket";
import { useChatStore } from "../store/chatStore";
import { useAuth } from "./useAuth";

export const useChatSocket = (roomCode) => {
  const { addMessage, setTyping, createMessage } = useChatStore();
  const currentRoomRef = useRef(null);
  const { user } = useAuth();

  // Connect socket nếu chưa connect
  useEffect(() => {
    if (!socket.connected) {
      socket.connect();
    }
  }, []);

  const handleReceive = useCallback((msg) => {
    const currentUserId = user.userId || user._id;
    if (msg.sender?.userId === currentUserId) return;
    addMessage(msg);
  }, [addMessage, user.userId, user._id]);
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

  useEffect(() => {
    socket.on("receive_message", handleReceive);
    return () => {
      socket.off("receive_message", handleReceive);
    };
  }, [handleReceive])

  const leaveRoom = useCallback(() => {
    if (currentRoomRef.current) {
      socket.emit("leave_room", currentRoomRef.current);
      socket.off("receive_message", handleReceive);
      socket.off("typing", handleTyping);
      currentRoomRef.current = null;
    }
  }, [handleReceive, handleTyping]);

  const sendMessage = useCallback(async (msg) => {
    if (!msg.roomCode || !msg.content?.trim()) return;
    const tempMessage = {
      ...msg,
      _id: Math.random().toString(),
      sender: {
        userId: user.userId,
        username: user.username,
        name: user.name,
        role: user.role,
      },
      createdAt: new Date().toISOString(),
      isSeen: false,
    };
    addMessage(tempMessage);
    try {
      const { message } = await createMessage(msg.roomCode, msg);
      if (message) {
        addMessage(message);
      }
      // Gửi lên server
      socket.emit("send_message", message);
    } catch (error) {
      console.log("Error sending message: ", error);

    }
  }, [addMessage, createMessage]);
  return { sendMessage, leaveRoom };
};
