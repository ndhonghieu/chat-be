import { create } from "zustand";
import { chatApi } from "../services/api";

export const useChatStore = create((set, get) => ({
  rooms: [],
  currentRoom: null,
  messages: [],
  typingUsers: {},

  setCurrentRoom: (roomCode) => set({ currentRoom: roomCode }),

  // API methods
  fetchRooms: async (userId) => {
    try {
      const res = await chatApi.getRooms(userId);
      if (res.success) {
        set((state) => {
          const mergedRooms = res.data.conversations.map(newRoom => {
            const existing = state.rooms.find(r => r.roomCode === newRoom.roomCode);
            return existing ? { ...existing, ...newRoom } : newRoom;
          });
          return { rooms: mergedRooms };
        });
      }
    } catch (e) {
      console.error("❌ fetchRooms error:", e.message);
    }
  },

  fetchMessages: async (roomId) => {
    try {
      const res = await chatApi.getMessages(roomId);
      if (res.success) {
        const raw = res.data.messages;

        set({
          messages: Array.isArray(raw) ? raw : [raw],
          currentRoom: roomId,
        });
      }
    } catch (e) {
      console.error("❌ fetchMessages error:", e.message);
    }
  },

  createRoom: async () => {
    try {
      const res = await chatApi.createRoom({ participants: [] });
      if (res?.data) {
        const { room, initialMessage } = res.data;
        // thêm vào rooms list
        set((state) => ({
          rooms: [room, ...state.rooms.filter(r => r.roomCode !== room.roomCode)],
          currentRoom: room.roomCode,
          // thêm tin nhắn hệ thống
          messages: initialMessage ? [initialMessage] : [],
        }));
        return { room };
      }
    } catch (e) {
      console.error("❌ createRoom error:", e.message);
      throw e;
    }
  },

  createMessage: async (roomId, payload) => {
    try {
      const res = await chatApi.sendMessage(roomId, payload);
      if (res?.data?.success) {
        const message = res.data.data;
        set((state) => ({
          messages: [...state.messages, message]
        }))
        return { message };
      }
      return { message: null };
    } catch (error) {
      console.error("❌ Error sending message:", error);
      throw error;
    }
  },

  updateSeenMessages: ({ messageIds, fullySeenMessageIds, userId }) =>
    set((state) => ({
      messages: state.messages.map((msg) => {
        if (messageIds.includes(msg._id)) {
          const existed = msg.seenBy?.some(s => s.userId === userId);
          return {
            ...msg,
            seenBy: existed
              ? msg.seenBy
              : [
                ...(msg.seenBy || []),
                { userId, seenAt: new Date().toISOString() }
              ]
          };
        }

        if (fullySeenMessageIds.includes(msg._id)) {
          return {
            ...msg,
            isSeen: true,
          };
        }

        return msg;
      }),
    })),

  // local state updates
  addMessage: (roomCode, msg) => set((state) => ({
    messages: roomCode === state.currentRoom
      ? [...state.messages, msg]
      : state.messages
  })),

  moveRoomToTop: (roomCode) => set((state) => {
    const rooms = [...state.rooms]
    const idx = rooms.findIndex(r => r.roomCode === roomCode)
    if (idx === -1) return {}

    const room = rooms.splice(idx, 1)[0]
    rooms.unshift(room)

    return { rooms }
  }),

  setTyping: (userId, isTyping) => {
    const typingUsers = { ...get().typingUsers };
    if (isTyping) {
      typingUsers[userId] = true;
    } else {
      delete typingUsers[userId];
    }
    set({ typingUsers });
  },

  addNotification: (noti) =>
    set((state) => ({
      notifications: [...state.notifications, { id: Date.now(), ...noti }],
    })),

  setRoomParticipants: (roomCode, fn) =>
    set((state) => ({
      participants: {
        ...state.participants,
        [roomCode]: fn(state.participants[roomCode] || []),
      },
    })),

  removeRoomParticipant: (roomCode, userId) =>
    set((state) => ({
      participants: {
        ...state.participants,
        [roomCode]: (state.participants[roomCode] || []).filter(
          (p) => p.userId !== userId
        ),
      },
    })),
  resetMessages: () => set({ messages: [] }),
}));
