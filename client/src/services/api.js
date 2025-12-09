import axiosClient from "./axiosClient";

export const authApi = {
  login: (data) => axiosClient.post("/auth/login", data),
  refreshToken: () => axiosClient.post("/auth/refresh"),
  logout: () => axiosClient.post("/auth/logout"),
  guestInit: () => axiosClient.post("/auth/guest-init"),
  refresh: () => axiosClient.post("/auth/refresh")
};

export const chatApi = {
  getRooms: (userId) => axiosClient.get(`/chat/conversations/${userId}`),
  createRoom: (payload) => axiosClient.post("/chat/room", payload),
  getRoomInfo: (roomId) => axiosClient.get(`/chat/room/${roomId}`),
  getMessages: (roomId) => axiosClient.get(`/chat/room/${roomId}/messages`),
  sendMessage: (roomId, payload) => axiosClient.post(`/chat/room/${roomId}/messages`, payload),
  markSeen: (roomId, messageIds) => axiosClient.put(`/chat/room/${roomId}/messages/seen`, messageIds),
};

// Upload image 
export const uploadImage = async (file, roomCode) => {
  const formData = new FormData();
  formData.append("imageFile", file);

  return await axiosClient.post(`/upload/image/${roomCode}`, formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
};
