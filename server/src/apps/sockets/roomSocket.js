import { checkRoomAccess } from "../lib/roomAccess.js";

export const roomSocketHandler = (io, socket) => {
  socket.on("join-room", async ({ roomCode }) => {
    const user = socket.user; // { userId, role }
    const access = await checkRoomAccess(roomCode, user);

    if (!access.allowed) {
      socket.emit("error", access.reason);
      return socket.disconnect();
    }

    socket.join(roomCode);
    socket.emit("joined-room", roomCode);
  });
};