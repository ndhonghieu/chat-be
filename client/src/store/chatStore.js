import { create } from "zustand";
import { chatApi } from "../services/api";

export const useChatStore = create((set, get) => ({
  rooms: [],
  currentRoom: null,
  messages: {},
  typingUsers: {},

  setCurrentRoom: (roomCode) => set({ currentRoom: roomCode }),

  // API methods
  fetchRooms: async (userId) => {
    try {
      const res = await chatApi.getRooms(userId);
      if (res.success) {
        set((state) => ({
          rooms: [...res.data.rooms.filter(r => !state.rooms.some(s => s.roomCode === r.roomCode)), ...state.rooms]
        }));
      }
    } catch (e) {
      console.error("❌ fetchRooms error:", e.message);
    }
  },

  fetchMessages: async (roomId) => {
    try {
      const res = await chatApi.getMessages(roomId);
      if (res.success) set({ messages: res.data.messages, currentRoom: roomId });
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


  // local state updates
  addMessage: (message) => set({ messages: [...get().messages, message] }),

  setTyping: (userId, isTyping) => {
    const typingUsers = { ...get().typingUsers, [userId]: isTyping };
    set({ typingUsers });
  },

  resetMessages: () => set({ messages: [] }),
}));
