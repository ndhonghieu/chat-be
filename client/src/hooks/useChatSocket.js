import { useEffect, useCallback, useRef } from "react";
import socket from "../services/socket";
import { useChatStore } from "../store/chatStore";
import { useAuth } from "./useAuth";

export const useChatSocket = (roomCode) => {
  const { addMessage, setTyping, createMessage, updateSeenMessages } = useChatStore();
  const currentRoomRef = useRef(null);
  const { user } = useAuth();

  // Connect socket nếu chưa connect
  useEffect(() => {
    if (!socket.connected) {
      socket.connect();
    }
  }, []);

  const handleNewMessage = useCallback((msg) => {
    const currentUserId = user.userId || user._id;
    if (msg.sender?.userId === currentUserId) return;
    addMessage(msg);
  }, [addMessage, user.userId, user._id]);

  const handleTyping = useCallback(({ userId }) => setTyping(userId, true), [setTyping]);

  const handleStopTyping = useCallback(({ userId }) => setTyping(userId, false), [setTyping]);

  const handleSeenMessages = useCallback(({
    messageIds,
    fullySeenMessageIds,
    seenBy
  }) => {
    updateSeenMessages({
      messageIds,
      fullySeenMessageIds: fullySeenMessageIds || [],
      userId: seenBy?.userId,
    });
  }, [updateSeenMessages]);

  useEffect(() => {
    if (!roomCode) return;

    // có room cũ -> leave 
    if (currentRoomRef.current && currentRoomRef.current !== roomCode) {
      socket.emit("leave_room", currentRoomRef.current);
    }

    // Join room mới
    socket.emit("join_room", roomCode);
    currentRoomRef.current = roomCode;

    // Set up listeners
    socket.on("new_message", handleNewMessage);
    socket.on("user_typing", handleTyping);
    socket.on("user_stop_typing", handleStopTyping);
    socket.on("messages_seen", handleSeenMessages);

    return () => {
      socket.off("new_message", handleNewMessage);
      socket.off("user_typing", handleTyping);
      socket.off("user_stop_typing", handleStopTyping);
      socket.off("messages_seen", handleSeenMessages);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode]);

  const leaveRoom = useCallback(() => {
    if (!currentRoomRef.current) return;

    socket.emit("leave_room", currentRoomRef.current);

    socket.off("new_message", handleNewMessage);
    socket.off("user_typing", handleTyping);
    socket.off("user_stop_typing", handleStopTyping);

    currentRoomRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  }, [addMessage, createMessage, user]);

  const sendTyping = () => {
    if (!currentRoomRef.current) return;
    socket.emit("typing", currentRoomRef.current);
  };

  const stopTyping = () => {
    if (!currentRoomRef.current) return;
    socket.emit("stop_typing", currentRoomRef.current);
  };

  const markAsSeen = (messageIds) => {
    if (!currentRoomRef.current || !Array.isArray(messageIds) || !messageIds.length) return;

    socket.emit("mark_as_seen", {
      roomCode: currentRoomRef.current,
      messageIds,
    });
  };

  return { sendMessage, leaveRoom, sendTyping, stopTyping, markAsSeen };
};
