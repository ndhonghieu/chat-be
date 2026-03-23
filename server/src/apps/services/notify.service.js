import { onlineUsers, activeRooms } from '../sockets/chatSocket.js';
import { sendPushNotification, sendEmailNotification } from './notificationService.mock.js';

/**
 * Gửi notification đến participants khi có tin nhắn mới
 * Dùng chung cho cả REST API và Socket
 */
export const notifyNewMessage = async ({ io, room, message, senderId, content }) => {
  if (!room?.participants?.length) return;

  for (const participant of room.participants) {
    const recipientId = participant.userId?.toString();
    if (!recipientId || recipientId === senderId?.toString()) continue;

    const recipientSockets = onlineUsers.get(recipientId);
    const isOnline = recipientSockets && recipientSockets.size > 0;

    // CASE 1: OFFLINE → push + email
    if (!isOnline) {
      const preview = content?.length > 80 ? content.slice(0, 77) + '...' : content;

      await Promise.allSettled([
        sendPushNotification({
          recipientId,
          title: 'Tin nhắn mới',
          message: preview,
          data: {
            roomCode: room.roomCode,
            messageId: message._id?.toString(),
            senderId,
          },
        }),
        sendEmailNotification({
          recipientId,
          title: `Tin nhắn mới`,
          message: content,
          data: {
            roomCode: room.roomCode,
            messageId: message._id?.toString(),
            senderId,
          },
        }),
      ]);
      continue;
    }

    // CASE 2: ONLINE đang xem room → không notify
    let isViewingRoom = false;
    for (const sid of recipientSockets) {
      if (activeRooms.has(sid) && activeRooms.get(sid).has(room.roomCode)) {
        isViewingRoom = true;
        break;
      }
    }

    if (isViewingRoom) continue;

    // CASE 3: ONLINE không xem room → in-app notification
    if (io) {
      io.to(`user:${recipientId}`).emit('new_message_notification', {
        roomCode: room.roomCode,
        messageId: message._id?.toString(),
        sender: {
          userId: senderId,
          name: message.sender?.name || message.sender?.username,
          role: message.sender?.role,
        },
        preview: content?.length > 50 ? content.slice(0, 47) + '...' : content,
        timestamp: message.createdAt,
      });

      // Emit new_message đến user channel
      io.to(`user:${recipientId}`).emit('new_message', {
        ...message,
        roomCode: room.roomCode,
      });
    }
  }
};
