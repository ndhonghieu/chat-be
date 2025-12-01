import { useEffect, useCallback, useRef } from "react";
import socket from "../services/socket";
import { useChatStore } from "../store/chatStore";
import { useAuth } from "./useAuth";

export const useChatSocket = (roomCode) => {
  const {
    addMessage,
    setTyping,
    updateSeenMessages,
    addNotification,
    setRoomParticipants,
    removeRoomParticipant,
    moveRoomToTop,
  } = useChatStore();
  const currentRoomRef = useRef(null);
  const { user } = useAuth();

  // Connect socket
  useEffect(() => {
    if (!socket.connected) {
      socket.connect();
    }
  }, []);

  // global listeners
  useEffect(() => {
    const handleNewMessage = (msg) => {
      const currentUserId = user.userId;
      // cập nhật room lên đầu danh sách
      moveRoomToTop(msg.roomCode);
      if (msg.senderId === currentUserId) return;
      addMessage(msg);
    };

    const handleNewMessageNotification = (payload) => {
      addNotification(payload);
    };

    const handleTyping = ({ userId }) => setTyping(userId, true);
    const handleStopTyping = ({ userId }) => setTyping(userId, false);

    const handleSeenMessages = ({ messageIds, fullySeenMessageIds, seenBy }) => {
      updateSeenMessages({
        messageIds,
        fullySeenMessageIds: fullySeenMessageIds || [],
        userId: seenBy?.userId,
      });
    };

    // room event
    const handleHostJoined = (data) => {
      addNotification({
        type: "info",
        message: `${data.name} (Host) đã tham gia`,
      });
      setRoomParticipants(data.roomCode, (prev) => [...prev, data]);
    };

    const handleStaffJoined = (data) => {
      addNotification({
        type: "info",
        message: `${data.name} (Staff) đã vào hỗ trợ`,
      });
      setRoomParticipants(data.roomCode, (prev) => [...prev, data]);
    };

    const handleUserJoined = (data) => {
      setRoomParticipants(data.roomCode, (prev) => [...prev, data]);
    };

    const handleUserLeft = (data) => {
      removeRoomParticipant(data.roomCode, data.userId);
    };

    // user status online/offline
    const handleUserOnline = (u) => {
      addNotification({
        type: "success",
        message: `${u.name} đã online`,
      });
    };

    const handleUserOffline = (u) => {
      addNotification({
        type: "warning",
        message: `${u.name} đã offline`,
      });
    };

    // Set up listeners
    socket.on("new_message", handleNewMessage);
    socket.on("new_message_notification", handleNewMessageNotification);

    socket.on("user_typing", handleTyping);
    socket.on("user_stop_typing", handleStopTyping);

    socket.on("messages_seen", handleSeenMessages);

    socket.on("host_joined", handleHostJoined);
    socket.on("staff_joined", handleStaffJoined);
    socket.on("user_joined", handleUserJoined);
    socket.on("user_left", handleUserLeft);

    socket.on("user_online", handleUserOnline);
    socket.on("user_offline", handleUserOffline);

    return () => {
      socket.off("new_message", handleNewMessage);
      socket.off("new_message_notification", handleNewMessageNotification);

      socket.off("user_typing", handleTyping);
      socket.off("user_stop_typing", handleStopTyping);

      socket.off("messages_seen", handleSeenMessages);

      socket.off("host_joined", handleHostJoined);
      socket.off("staff_joined", handleStaffJoined);
      socket.off("user_joined", handleUserJoined);
      socket.off("user_left", handleUserLeft);

      socket.off("user_online", handleUserOnline);
      socket.off("user_offline", handleUserOffline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addMessage, setTyping, updateSeenMessages, addNotification, user]);

  useEffect(() => {
    if (!roomCode) return;

    if (currentRoomRef.current && currentRoomRef.current !== roomCode) {
      socket.emit("leave_room", currentRoomRef.current);
    }

    socket.emit("join_room", roomCode);
    currentRoomRef.current = roomCode;
  }, [roomCode]);

  // send message
  const sendMessage = useCallback(async (msg) => {
    if (!msg.roomCode || !msg.content?.trim()) return;
    // Gửi lên server
    socket.emit("send_message", {
      roomCode: msg.roomCode,
      content: msg.content,
      type: msg.type || "text",
    });

    // reorder room khi user gửi tin
    moveRoomToTop(msg.roomCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // typing
  const sendTyping = () => {
    if (!currentRoomRef.current) return;
    socket.emit("typing", currentRoomRef.current);
  };

  const stopTyping = () => {
    if (!currentRoomRef.current) return;
    socket.emit("stop_typing", currentRoomRef.current);
  };

  // seen message
  const markMessagesAsSeen = useCallback((messageIds) => {
    if (!currentRoomRef.current || !messageIds?.length) return;
    console.log("Emitting read_message", {
      roomCode: currentRoomRef.current,
      messageIds,
    });
    socket.emit("read_message", {
      roomCode: currentRoomRef.current,
      messageIds,
    });
  }, []);

  // leave room
  const leaveRoom = () => {
    if (currentRoomRef.current) {
      socket.emit("leave_room", currentRoomRef.current);
      currentRoomRef.current = null;
    }
  };

  return { sendMessage, leaveRoom, sendTyping, stopTyping, markMessagesAsSeen };
};
