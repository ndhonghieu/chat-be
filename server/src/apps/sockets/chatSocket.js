// src/apps/sockets/chatSocket.js
import { Message } from '../models/Message.js';
import { Room } from '../models/Room.js';

export const registerChatEvents = (io) => {
  io.on('connection', (socket) => {
    console.log(`✅ User connected: ${socket.user.username} (${socket.id})`);

    socket.join(`user:${socket.user.userId}`);

    // ========================================
    // JOIN ROOM EVENT
    // ========================================
    socket.on('join_room', async (roomId) => {
      try {
        if (!roomId) {
          return socket.emit('error', {
            event: 'join_room',
            message: 'roomId is required',
          });
        }

        // Check room exists
        const room = await Room.findOne({ roomCode: roomId });
        if (!room) {
          return socket.emit('error', {
            event: 'join_room',
            message: 'Room not found',
          });
        }

        // Check user is participant
        const isParticipant = room.participants.some(
          (p) => p.userId.toString() === socket.user.userId.toString(),
        );

        if (!isParticipant) {
          return socket.emit('error', {
            event: 'join_room',
            message: 'You are not a participant of this room',
          });
        }

        socket.join(roomId);

        socket.to(roomId).emit('user_joined', {
          userId: socket.user.userId,
          username: socket.user.username,
          roomId,
          timestamp: new Date(),
        });

        console.log(`👤 ${socket.user.username} joined room: ${roomId}`);

        socket.emit('room_joined', {
          roomId,
          message: 'Successfully joined room',
        });
      } catch (error) {
        console.error('Error joining room:', error);
        socket.emit('error', {
          event: 'join_room',
          message: 'Failed to join room',
        });
      }
    });

    // ========================================
    // LEAVE ROOM EVENT
    // ========================================
    socket.on('leave_room', (roomId) => {
      if (!roomId) return;

      socket.leave(roomId);

      socket.to(roomId).emit('user_left', {
        userId: socket.user.userId,
        username: socket.user.username,
        roomId,
        timestamp: new Date(),
      });

      console.log(`👋 ${socket.user.username} left room: ${roomId}`);
    });

    // ========================================
    // SEND MESSAGE EVENT - LƯU VÀO DATABASE
    // ========================================
    socket.on('send_message', async (data) => {
      try {
        const { roomId, message, type = 'text', imageUrl } = data;

        if (!roomId || !message) {
          return socket.emit('error', {
            event: 'send_message',
            message: 'roomId and message are required',
          });
        }

        // ✅ LƯU MESSAGE VÀO DATABASE
        const newMessage = await Message.create({
          roomId,
          senderId: socket.user.userId,
          content: message,
          type,
          imageUrl,
          isSeen: false,
        });

        // Populate sender info
        await newMessage.populate('senderId', 'username email role');

        // Format message data
        const messageData = {
          messageId: newMessage._id.toString(),
          roomId: newMessage.roomId,
          content: newMessage.content,
          type: newMessage.type,
          imageUrl: newMessage.imageUrl,
          sender: {
            userId: newMessage.senderId._id.toString(),
            username: newMessage.senderId.username,
            email: newMessage.senderId.email,
            role: newMessage.senderId.role,
          },
          timestamp: newMessage.createdAt,
          isSeen: newMessage.isSeen,
        };

        // Broadcast to room
        io.to(roomId).emit('new_message', messageData);

        console.log(`💬 Message from ${socket.user.username} in room ${roomId} saved to DB`);
      } catch (error) {
        console.error('Error sending message:', error);
        socket.emit('error', {
          event: 'send_message',
          message: 'Failed to send message',
        });
      }
    });

    // ========================================
    // TYPING INDICATORS
    // ========================================
    socket.on('typing', (roomId) => {
      if (!roomId) return;

      socket.to(roomId).emit('user_typing', {
        userId: socket.user.userId,
        username: socket.user.username,
        roomId,
      });
    });

    socket.on('stop_typing', (roomId) => {
      if (!roomId) return;

      socket.to(roomId).emit('user_stop_typing', {
        userId: socket.user.userId,
        roomId,
      });
    });

    // ========================================
    // DISCONNECT EVENT
    // ========================================
    socket.on('disconnect', (reason) => {
      console.log(`❌ ${socket.user.username} disconnected: ${reason}`);

      socket.broadcast.emit('user_status_changed', {
        userId: socket.user.userId,
        status: 'offline',
        timestamp: new Date(),
      });
    });

    // ========================================
    // ERROR HANDLER
    // ========================================
    socket.on('error', (error) => {
      console.error(`Socket error for ${socket.user.username}:`, error);
    });
  });
};
