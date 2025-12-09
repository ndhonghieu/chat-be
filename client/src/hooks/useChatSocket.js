import { useEffect, useCallback, useRef } from "react";
import socket from "../services/socket";
import { useChatStore } from "../store/chatStore";
import { useAuth } from "./useAuth";

export const useChatSocket = (roomCode) => {
  const {
    messages,
    setTyping,
    updateSeenMessages,
    moveRoomToTop,
    setCurrentRoom,
    fetchMessages,
    fetchRooms,
  } = useChatStore();
  const currentRoomRef = useRef(null);
  const { user } = useAuth();

  // Connect socket
  useEffect(() => {
    if (!socket.connected) {
      socket.connect();
    }
  }, []);

  // Update reference room code
  useEffect(() => {
    currentRoomRef.current = roomCode;
  }, [roomCode]);


  // global listeners
  useEffect(() => {
    console.log("Socket listener registered");

    // đảm bảo không thêm listener trùng
    socket.off("new_message");
    socket.off("new_message_notification");
    socket.off("user_typing");
    socket.off("user_stop_typing");
    socket.off("messages_seen");
    socket.off("user_joined");
    socket.off("user_left");
    socket.off("room_closed");
    // socket.off("user_online");
    // socket.off("user_offline");

    const handleNewMessage = async (msg) => {
      const roomCode = msg.roomCode;
      const current = currentRoomRef.current;

      // cập nhật room lên đầu danh sách
      moveRoomToTop(msg.roomCode);
      fetchRooms(user.userId);

      // nếu tin nhắn thuộc room hiện tại thì đánh dấu đã xem
      if (roomCode === current) {
        markMessagesAsSeen([msg._id]);
        fetchMessages(current);
      }
    };

    const handleNewMessageNotification = (payload) => {
      // addNotification(payload);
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
    const handleUserJoined = (data) => {
      console.log('user join');

    };

    const handleUserLeft = (data) => {
      console.log('leave room');

    };

    const handleRoomClosed = (data) => {
      // addNotification({
      //   type: "info",
      //   message: data.message,
      // });
    }

    // user status online/offline
    // const handleUserOnline = (u) => {
    //   addNotification({
    //     type: "success",
    //     message: `${u.name} đã online`,
    //   });
    // };

    // const handleUserOffline = (u) => {
    //   addNotification({
    //     type: "warning",
    //     message: `${u.name} đã offline`,
    //   });
    // };

    // Set up listeners
    socket.on("new_message", handleNewMessage);
    socket.on("new_message_notification", handleNewMessageNotification);

    socket.on("user_typing", handleTyping);
    socket.on("user_stop_typing", handleStopTyping);

    socket.on("messages_seen", handleSeenMessages);

    socket.on("user_joined", handleUserJoined);
    socket.on("user_left", handleUserLeft);

    socket.on("room_closed", handleRoomClosed);

    // socket.on("user_online", handleUserOnline);
    // socket.on("user_offline", handleUserOffline);

    return () => {
      socket.off("new_message", handleNewMessage);
      socket.off("new_message_notification", handleNewMessageNotification);

      socket.off("user_typing", handleTyping);
      socket.off("user_stop_typing", handleStopTyping);

      socket.off("messages_seen", handleSeenMessages);

      socket.off("user_joined", handleUserJoined);
      socket.off("user_left", handleUserLeft);

      socket.off("room_closed", handleRoomClosed);

      // socket.off("user_online", handleUserOnline);
      // socket.off("user_offline", handleUserOffline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // send message
  const sendMessage = useCallback(async (msg) => {
    if (!msg.roomCode) return;

    // Text message: kiểm tra content
    if (msg.type === "text" && !msg.content?.trim()) return;

    socket.emit("send_message", msg);

    // reorder room khi user gửi tin
    moveRoomToTop(msg.roomCode);
  }, [moveRoomToTop]);

  // typing
  // cũng trong useChatSocket.js
const sendTyping = () => {
  if (!currentRoomRef.current) return;
  console.log("emit typing for room:", currentRoomRef.current);
  socket.emit("typing", currentRoomRef.current);
};


  const stopTyping = () => {
    if (!currentRoomRef.current) return;
    socket.emit("stop_typing", currentRoomRef.current);
  };

  // seen message
  const markMessagesAsSeen = useCallback((messageIds) => {
    if (!currentRoomRef.current || !messageIds?.length) return;

    socket.emit("read_message", {
      roomCode: currentRoomRef.current,
      messageIds,
    });
  }, []);

  // leave room
  const leaveRoom = () => {
    const room = currentRoomRef.current;
    if (room) {
      socket.emit("leave_room", room);
      currentRoomRef.current = null;
      setCurrentRoom(null);
    }
  };

  // join room
  const joinRoom = useCallback(
    (roomCode) => {
      if (!roomCode) return;

      // Leave room cũ nếu khác room mới
      if (currentRoomRef.current && currentRoomRef.current !== roomCode) {
        socket.emit("leave_room", currentRoomRef.current);
      }

      // join room mới
      socket.emit("join_room", roomCode);
      currentRoomRef.current = roomCode;

      // Cập nhật store để ChatWindow render
      setCurrentRoom(roomCode);

      // Load messages
      fetchMessages(roomCode);

      const messageIds = messages
        .filter(msg => !msg.seenBy?.some(s => s.userId === user.userId))
        .map(msg => msg._id);

      console.log(
        messageIds
      );

      if (messageIds.length > 0) {
        markMessagesAsSeen(messageIds);
      }
      // Update rooms list:
      fetchRooms(user?.userId);
    }, [fetchMessages, fetchRooms, markMessagesAsSeen, messages, setCurrentRoom, user.userId]);

  return { sendMessage, joinRoom, leaveRoom, sendTyping, stopTyping, markMessagesAsSeen };
};
