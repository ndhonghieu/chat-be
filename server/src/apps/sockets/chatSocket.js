// src/apps/sockets/chatSocket.js
import { Message } from '../models/Message.js';
import { Room } from '../models/Room.js';

export const registerChatEvents = (io) => {
  io.on('connection', (socket) => {
    console.log(`✅ User connected: ${socket.user.username} (${socket.user.role}) - ${socket.id}`);

    socket.join(`user:${socket.user.userId}`);

    // ========================================
    // JOIN ROOM EVENT - Dùng chung cho tenant/staff/host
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

        const userRole = socket.user.role;
        const userId = socket.user.userId;

        // ========================================
        // ✅ LOGIC PHÂN QUYỀN THEO ROLE
        // ========================================

        // Check if user is already a participant
        const isParticipant = room.participants.some(
          (p) => p.userId.toString() === userId.toString(),
        );

        if (userRole === 'host') {
          // 🎯 HOST: Có quyền join vào mọi room để hỗ trợ
          if (!isParticipant) {
            // ✅ Tự động thêm Host vào participants
            room.participants.push({
              userId: userId,
              role: 'host',
            });
            await room.save();
            console.log(`👑 Host ${socket.user.username} auto-added to room ${roomId}`);
          }
        } else if (userRole === 'staff') {
          // 💼 STAFF: Có thể join vào room nếu chưa có staff khác
          if (!isParticipant) {
            // Kiểm tra xem room đã có staff chưa
            const hasStaff = room.participants.some((p) => p.role === 'staff');

            if (hasStaff) {
              return socket.emit('error', {
                event: 'join_room',
                message: 'Room already has a staff member',
              });
            }

            // Kiểm tra room đã full chưa (max 3 người)
            if (room.participants.length >= 3) {
              return socket.emit('error', {
                event: 'join_room',
                message: 'Room is full (maximum 3 participants)',
              });
            }

            // ✅ Tự động thêm Staff vào participants
            room.participants.push({
              userId: userId,
              role: 'staff',
            });
            await room.save();
            console.log(`💼 Staff ${socket.user.username} auto-added to room ${roomId}`);
          }
        } else {
          // 👤 TENANT: Phải có trong participants mới được join
          if (!isParticipant) {
            return socket.emit('error', {
              event: 'join_room',
              message: 'You are not a participant of this room',
            });
          }
        }

        // ✅ Join room
        socket.join(roomId);

        // ========================================
        // ✅ PHÂN BIỆT NOTIFICATION THEO ROLE
        // ========================================
        if (userRole === 'host') {
          // 🎯 Host join → Broadcast thông báo đặc biệt
          socket.to(roomId).emit('host_joined', {
            userId: socket.user.userId,
            username: socket.user.username,
            message: `${socket.user.username} (Host) đã tham gia để hỗ trợ`,
            roomId,
            timestamp: new Date(),
          });

          console.log(`👑 HOST ${socket.user.username} joined room: ${roomId}`);
        } else if (userRole === 'staff') {
          // 💼 Staff join → Thông báo staff đã vào hỗ trợ
          socket.to(roomId).emit('staff_joined', {
            userId: socket.user.userId,
            username: socket.user.username,
            message: `${socket.user.username} (Staff) đã vào hỗ trợ`,
            roomId,
            timestamp: new Date(),
          });

          console.log(`💼 STAFF ${socket.user.username} joined room: ${roomId}`);
        } else {
          // 👤 Tenant join → Thông báo bình thường
          socket.to(roomId).emit('user_joined', {
            userId: socket.user.userId,
            username: socket.user.username,
            role: userRole,
            roomId,
            timestamp: new Date(),
          });

          console.log(`👤 ${socket.user.username} (${userRole}) joined room: ${roomId}`);
        }

        // ✅ Confirm về client đã join thành công
        socket.emit('room_joined', {
          roomId,
          message: 'Successfully joined room',
          participants: room.participants.length,
          role: userRole,
        });
      } catch (error) {
        console.error('❌ Error joining room:', error);
        socket.emit('error', {
          event: 'join_room',
          message: 'Failed to join room',
        });
      }
    });

    // ========================================
    // LEAVE ROOM EVENT
    // ========================================
    socket.on('leave_room', async (roomId) => {
      if (!roomId) return;

      try {
        socket.leave(roomId);

        const userRole = socket.user.role;

        // ✅ Nếu Host leave → XÓA khỏi participants (optional)
        if (userRole === 'host') {
          const room = await Room.findOne({ roomCode: roomId });
          if (room) {
            room.participants = room.participants.filter(
              (p) => p.userId.toString() !== socket.user.userId.toString(),
            );
            await room.save();
            console.log(`👑 Host ${socket.user.username} removed from room ${roomId}`);
          }

          socket.to(roomId).emit('host_left', {
            userId: socket.user.userId,
            username: socket.user.username,
            message: `${socket.user.username} (Host) đã rời khỏi cuộc trò chuyện`,
            roomId,
            timestamp: new Date(),
          });
          console.log(`👑 HOST ${socket.user.username} left room: ${roomId}`);
        } else if (userRole === 'staff') {
          // ✅ Staff leave → XÓA khỏi participants
          const room = await Room.findOne({ roomCode: roomId });
          if (room) {
            room.participants = room.participants.filter(
              (p) => p.userId.toString() !== socket.user.userId.toString(),
            );
            await room.save();
            console.log(`💼 Staff ${socket.user.username} removed from room ${roomId}`);
          }

          socket.to(roomId).emit('staff_left', {
            userId: socket.user.userId,
            username: socket.user.username,
            message: `${socket.user.username} (Staff) đã rời khỏi cuộc trò chuyện`,
            roomId,
            timestamp: new Date(),
          });
          console.log(`💼 STAFF ${socket.user.username} left room: ${roomId}`);
        } else {
          socket.to(roomId).emit('user_left', {
            userId: socket.user.userId,
            username: socket.user.username,
            role: userRole,
            roomId,
            timestamp: new Date(),
          });
          console.log(`👋 ${socket.user.username} (${userRole}) left room: ${roomId}`);
        }
      } catch (error) {
        console.error('❌ Error leaving room:', error);
      }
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
        // UPDATE CONVERSATION INFO
        await Room.findOneAndUpdate(
          { roomCode: roomId },
          {
            lastMessage: type === "image" ? "[image]" : message,
            lastUpdated: Date.now(),
          }
        );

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

        console.log(
          `💬 Message from ${socket.user.username} (${socket.user.role}) in room ${roomId} saved to DB`,
        );
      } catch (error) {
        console.error('❌ Error sending message:', error);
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
        role: socket.user.role,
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
      console.log(`❌ ${socket.user.username} (${socket.user.role}) disconnected: ${reason}`);

      socket.broadcast.emit('user_status_changed', {
        userId: socket.user.userId,
        username: socket.user.username,
        role: socket.user.role,
        status: 'offline',
        timestamp: new Date(),
      });
    });

    // ========================================
    // ERROR HANDLER
    // ========================================
    socket.on('error', (error) => {
      console.error(`⚠️ Socket error for ${socket.user.username}:`, error);
    });
  });
};
