import { create } from "zustand";
import { chatApi } from "../services/api";

export const useChatStore = create((set, get) => ({
  rooms: [],
  currentRoom: null,
  messages: [],
  typingUsers: {},

  setCurrentRoom: (roomCode) => set({ currentRoom: roomCode }),

  // API methods
  fetchRooms: async () => {
    try {
      const res = await chatApi.getRooms();
      if (res.success) set({ rooms: res.data.rooms });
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
      const res = await chatApi.createRoom({});
      if (res?.data) {
        const newRoom = res.data;
        // thêm vào rooms list
        set({ rooms: [newRoom, ...get().rooms], currentRoom: newRoom.roomCode, messages: [] });
        return newRoom;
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
