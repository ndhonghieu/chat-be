// src/apps/sockets/chatSocket.js
// Logic xử lý tất cả socket events cho chat

/**
 * Register tất cả socket events cho chat functionality
 * @param {Server} io - Socket.IO server instance
 */
export const registerChatEvents = (io) => {
  io.on('connection', (socket) => {
    console.log(`✅ User connected: ${socket.user.username} (${socket.id})`);

    // Auto-join user's personal room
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

        socket.join(roomId);

        // Notify others in room
        socket.to(roomId).emit('user_joined', {
          userId: socket.user.userId,
          username: socket.user.username,
          roomId,
          timestamp: new Date(),
        });

        console.log(`👤 ${socket.user.username} joined room: ${roomId}`);

        // Confirm to user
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
    // SEND MESSAGE EVENT
    // ========================================
    socket.on('send_message', async (data) => {
      try {
        const { roomId, message, type = 'text' } = data;

        if (!roomId || !message) {
          return socket.emit('error', {
            event: 'send_message',
            message: 'roomId and message are required',
          });
        }

        // TODO: Save to database
        const messageData = {
          messageId: Date.now(), // TODO: Replace with real DB ID
          roomId,
          content: message,
          type,
          sender: {
            userId: socket.user.userId,
            username: socket.user.username,
            email: socket.user.email,
          },
          timestamp: new Date(),
          isSeen: false,
        };

        // Broadcast to room
        io.to(roomId).emit('new_message', messageData);

        console.log(`💬 Message from ${socket.user.username} in room ${roomId}`);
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

      // Notify others about user status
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
