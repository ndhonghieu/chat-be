import { Message } from '../models/Message.js';
import { Room } from '../models/Room.js';
import { checkRoomAccess } from '../lib/roomAccess.js';
import {
  sendPushNotification,
  sendEmailNotification,
} from '../lib/notificationService.mock.js';
import { User } from '../models/User.js';
// ========================================
// GLOBAL TRACKING MAPS
// ========================================
export const onlineUsers = new Map(); // userId -> Set of socketIds (support multiple tabs)
export const activeRooms = new Map(); // socketId -> Set of roomCodes (per socket tracking)
const typingTimeouts = new Map(); // "userId:roomCode" -> timeoutId

// ========================================
// CONSTANTS
// ========================================
const TYPING_TIMEOUT_MS = 5000; // 5s auto-stop typing

export const registerChatEvents = (io) => {
  io.on('connection', (socket) => {
    console.log(`✅ User connected: ${socket.user.name} (${socket.user.role}) - ${socket.id}`);

    const userId = socket.user.userId || socket.user._id;

    // ========================================
    // ✅ TRACK ONLINE USER - SUPPORT MULTIPLE TABS
    // ========================================
    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    onlineUsers.get(userId).add(socket.id);

    socket.join(`user:${userId}`);

    // Broadcast user online (only if first connection)
    if (onlineUsers.get(userId).size === 1) {
      socket.broadcast.emit('user_online', {
        userId,
        name: socket.user.name,
        role: socket.user.role,
        timestamp: new Date(),
      });
    }

    console.log(
      `👤 User ${socket.user.name} online with ${onlineUsers.get(userId).size} tab(s)`,
    );

    // ========================================
    // JOIN ROOM EVENT
    // ========================================
    socket.on('join_room', async (roomCode) => {
      try {
        const user = socket.user;

        if (!roomCode) {
          return socket.emit('error_message', {
            event: 'join_room',
            message: 'roomCode is required',
          });
        }

        const access = await checkRoomAccess(roomCode, user);
        if (!access.allowed) {
          return socket.emit('error_message', { event: 'join_room', message: access.reason });
        }

        const room = await Room.findOne({ roomCode });
        if (!room) {
          return socket.emit('error_message', { event: 'join_room', message: 'Room not found' });
        }

        const userRole = user.role;
        const isParticipant = room.participants.some(
          (p) => p.userId === userId,
        );

        if (!isParticipant && access.allowed && room.participants.length < 4) {
          room.participants.push({
            userId,
            username: user.username,
            role: userRole,
          });
          await room.save();
        }

        // Join room
        socket.join(roomCode);
        await Room.updateOne(
          {
            roomCode,
            "participants.userId": user.userId
          },
          {
            $set: { "participants.$.isLeave": false }
          }
        )

        await User.updateOne(
          {
            _id: user.userId,
            role: 'staff'
          },
          { $set: { status: "busy" } }
        );

        // ✅ TRACK ACTIVE ROOM PER SOCKET (not per user)
        if (!activeRooms.has(socket.id)) {
          activeRooms.set(socket.id, new Set());
        }
        activeRooms.get(socket.id).add(roomCode);
        console.log(`👁️ Socket ${socket.id} is now viewing room ${roomCode}`);

        // Broadcast notifications
        socket.emit('room_joined', {
          roomCode,
          message: 'Successfully joined room',
          participants: room.participants,
          role: userRole,
        });

        if (userRole === 'host') {
          socket.to(roomCode).emit('host_joined', {
            userId,
            name: user.name,
            message: `${user.name} (Host) đã tham gia để hỗ trợ`,
            roomCode,
            timestamp: new Date(),
          });
          console.log(`👑 HOST ${user.name} joined room: ${roomCode}`);
        } else if (userRole === 'staff') {
          socket.to(roomCode).emit('staff_joined', {
            userId,
            name: user.name,
            message: `${user.name} (Staff) đã vào hỗ trợ`,
            roomCode,
            timestamp: new Date(),
          });
          console.log(`💼 STAFF ${user.name} joined room: ${roomCode}`);
        } else {
          socket.to(roomCode).emit('user_joined', {
            userId,
            name: user.name,
            role: userRole,
            roomCode,
            timestamp: new Date(),
          });
          console.log(`👤 ${user.name} (${userRole}) joined room: ${roomCode}`);
        }


      } catch (error) {
        console.error('❌ Error joining room:', error);
        socket.emit('error_message', {
          event: 'join_room',
          message: 'Failed to join room',
        });
      }
    });

    // ========================================
    // LEAVE ROOM EVENT (Đã Sửa)
    // ========================================
    socket.on('leave_room', async (roomCode) => {
      try {
        if (!roomCode) return;

        // BƯỚC 1: CHỈ RỜI KHỎI SOCKET ROOM (ĐÚNG)
        socket.leave(roomCode);

        // ✅ REMOVE FROM ACTIVE ROOMS (per socket)
        if (activeRooms.has(socket.id)) {
          activeRooms.get(socket.id).delete(roomCode);
          if (activeRooms.get(socket.id).size === 0) {
            activeRooms.delete(socket.id);
          }
        }

        await Room.updateOne(
          {
            roomCode: roomCode,
            "participants.userId": userId
          },
          {
            $set: { "participants.$.isLeave": true }
          }
        )

        await User.updateOne(
          {
            _id: userId,
            role: 'staff'
          },
          { $set: { status: "available" } }
        );

        console.log(`👁️ Socket ${socket.id} stopped viewing room ${roomCode}`);

        // ✅ CLEAR TYPING TIMEOUT
        const typingKey = `${userId}:${roomCode}`;
        if (typingTimeouts.has(typingKey)) {
          clearTimeout(typingTimeouts.get(typingKey));
          typingTimeouts.delete(typingKey);
        }

        const user = socket.user;
        io.to(roomCode).emit('user_left', {
          userId: user.userId,
          name: user.name,
          role: user.role,
          isGuest: user.isGuest,
          message: `${user.name} (${user.role}) left the room`,
          timestamp: new Date(),
        });

        console.log(`👋 ${user.name} (${user.role}) left room: ${roomCode}`);
      } catch (err) {
        console.error('❌ Error leaving room:', err);
      }
    });

    socket.on('close_room', async (roomCode) => {
      try {
        if (!roomCode) return;

        socket.leave(roomCode);

        if (activeRooms.has(socket.id)) {
          activeRooms.get(socket.id).delete(roomCode);
          if (activeRooms.get(socket.id).size === 0) {
            activeRooms.delete(socket.id);
          }
        }

        await Room.updateOne(
          { roomCode },
          {
            $set: {
              status: 'closed',
              "participants.$[].isLeave": true,
            }
          }
        )

        const user = socket.user;
        io.to(roomCode).emit('room_closed', {
          message: `${user.name} (${user.role}) has closed the room`,
          timestamp: new Date(),
        });

        console.log(`👋 ${user.name} (${user.role}) closed room: ${roomCode}`);
      } catch (err) {
        console.error('❌ Error deleting room:', err);
      }
    });

    // ========================================
    // SEND MESSAGE EVENT - WITH NOTIFICATION LOGIC
    // ========================================
    socket.on('send_message', async (data) => {
      try {
        const { roomCode, content, type, imageUrl, senderId } = data;

        if (!roomCode) {
          return socket.emit('error_message', {
            event: 'send_message',
            message: 'roomCode is required',
          });
        }

        if (type === "text" && (!content || !content.trim())) {
          return socket.emit('error_message', {
            event: 'send_message',
            message: 'content is required for text messages',
          });
        }

        if (type === "image" && !imageUrl) {
          return socket.emit('error_message', {
            event: 'send_message',
            message: 'imageUrl is required for image messages',
          });
        }

        const room = await Room.findOne({ roomCode });
        const sender = await room.participants.find(
          (p) => p.userId === senderId,
        );

        // Xác thực quyền truy cập phòng
        const access = await checkRoomAccess(roomCode, sender);
        if (!access.allowed) {
          return socket.emit('error_message', {
            event: 'send_message',
            message: access.reason || 'Access denied',
          });
        }

        // Lưu message vào DB
        const message = await Message.create({
          roomCode,
          senderId,
          content,
          type,
          imageUrl: type === "image" ? imageUrl : null,
          isSeen: false,
        });

        const messageData = {
          messageId: message._id.toString(),
          roomCode,
          senderId,
          content,
          imageUrl,
          type,
          sender: {
            userId: sender.userId,
            name: sender.name,
            role: sender.role,
          },
          timestamp: message.createdAt,
          isSeen: false,
        };

        // ========================================
        // ✅ IMPROVED NOTIFICATION LOGIC
        // ========================================
        if (room) {

          console.log('🚩 [socket] ENTER NOTIFY BLOCK for room', roomCode);
          console.log(
            '👥 [socket] Room participants:',
            room.participants.map((p) => ({
              userId: p.userId,
              role: p.role,
            })),
          );

          for (const participant of room.participants) {
            const recipientId = participant.userId;

            // skip sender
            if (recipientId === senderId) {
              console.log('🧪 [socket notify] skip sender', recipientId);
              continue;
            }

            // ✅ Check user có online không (any tab)
            const recipientSockets = onlineUsers.get(recipientId);

            const socketsCount = recipientSockets ? recipientSockets.size : 0;

            console.log(
              `🧪 [socket notify] recipient ${recipientId} socketsCount =`,
              socketsCount,
            );

            // CASE 1: OFFLINE → MOCK PUSH + EMAIL
            if (!recipientSockets || socketsCount === 0) {
              console.log(
                `🔵 [socket] User ${recipientId} offline → trigger PUSH/EMAIL mock`,
              );

              const preview80 =
                content.length > 80 ? content.slice(0, 77) + '...' : content;

              await sendPushNotification({
                recipientId,
                title: 'Tin nhắn mới',
                message: preview80,
                data: {
                  roomCode,
                  messageId: message._id.toString(),
                  senderId,
                },
              });

              await sendEmailNotification({
                recipientId,
                title: `Tin nhắn mới từ ${message.senderId.name}`,
                message: content,
                data: {
                  roomCode,
                  messageId: message._id.toString(),
                  senderId,
                },
              });

              // tiếp participant khác
              continue;
            }

            // ✅ Check user có đang xem chat trong BẤT KỲ tab nào không
            // CASE 2: ONLINE nhưng đang xem room → không notify
            let isViewingInAnyTab = false;

            for (const sid of recipientSockets) {
              if (
                activeRooms.has(sid) &&
                activeRooms.get(sid).has(roomCode)
              ) {
                isViewingInAnyTab = true;
                break;
              }
            }

            console.log(
              `🧪 [socket notify] isViewing for ${recipientId} =`,
              isViewingInAnyTab,
            );

            if (isViewingInAnyTab) {

              console.log(
                `👁️ [socket] User ${recipientId} đang xem room ${roomCode} → không gửi notification`,
              );
              continue;
            }

            // ✅ Emit notification đến TẤT CẢ tabs của user
            // CASE 3: ONLINE nhưng không mở room → in-app notification
            io.to(`user:${recipientId}`).emit('new_message_notification', {
              roomCode,
              messageId: message._id.toString(),
              sender: {
                userId: message.senderId._id,
                name: message.senderId.name,
                role: message.senderId.role,
              },
              preview:
                content.length > 50 ? content.slice(0, 47) + '...' : content,
              timestamp: message.createdAt,
            });

            console.log(

              `🔔 [socket] In-app notification sent to user ${recipientId} (${socketsCount} tab(s))`,
            );

          }
        }

        // Broadcast message to room
        io.to(roomCode).emit('new_message', messageData);

        socket.emit('message_sent', { success: true, messageId: message._id });

        console.log(`💬 Message from ${socket.user.name} in room ${roomCode} saved to DB`);
      } catch (error) {
        console.error('❌ Error sending message:', error);
        socket.emit('error_message', { message: 'Failed to send message' });
      }
    });

    // ========================================
    // EDIT MESSAGE EVENT
    // ========================================
    socket.on('edit_message', async (data) => {
      try {
        const { messageId, newContent, roomCode } = data;

        // Validate input
        if (!messageId || !newContent || !roomCode) {
          return socket.emit('error', {
            event: 'edit_message',
            message: 'messageId, newContent, and roomCode are required',
          });
        }

        if (newContent.trim().length === 0) {
          return socket.emit('error', {
            event: 'edit_message',
            message: 'Message content cannot be empty',
          });
        }

        // Tìm message
        const message = await Message.findById(messageId);

        if (!message) {
          return socket.emit('error', {
            event: 'edit_message',
            message: 'Message not found',
          });
        }

        // Xác thực quyền sở hữu
        if (message.senderId !== socket.user.userId) {
          return socket.emit('error', {
            event: 'edit_message',
            message: 'You can only edit your own messages',
          });
        }

        // Validate room
        if (message.roomCode !== roomCode) {
          return socket.emit('error', {
            event: 'edit_message',
            message: 'Message does not belong to this room',
          });
        }

        // Kiểm tra đã xóa chưa
        if (message.isDeleted) {
          return socket.emit('error', {
            event: 'edit_message',
            message: 'Cannot edit deleted message',
          });
        }

        // Cập nhật message (immutability)
        message.editContent(newContent.trim(), socket.user.userId);
        await message.save();

        // Populate sender info
        await message.populate('senderId', 'name role');

        // Broadcast message_updated
        const updatedMessageData = {
          messageId: message._id.toString(),
          roomCode: message.roomCode,
          content: message.content,
          type: message.type,
          imageUrl: message.imageUrl,
          sender: {
            userId: message.senderId._id,
            name: message.senderId.name,
            role: message.senderId.role,
          },
          isEdited: message.isEdited,
          editedAt: message.editedAt,
          editHistoryCount: message.editHistory.length,
          createdAt: message.createdAt,
          updatedAt: message.updatedAt,
        };

        io.to(roomCode).emit('message_updated', updatedMessageData);

        console.log(`✏️ Message ${messageId} edited by ${socket.user.name} in room ${roomCode}`);
      } catch (error) {
        console.error('❌ Error editing message:', error);
        socket.emit('error', {
          event: 'edit_message',
          message: 'Failed to edit message',
        });
      }
    });

    // ========================================
    // GET EDIT HISTORY EVENT (Optional)
    // ========================================
    socket.on('get_edit_history', async (data) => {
      try {
        const { messageId } = data;

        if (!messageId) {
          return socket.emit('error', {
            event: 'get_edit_history',
            message: 'messageId is required',
          });
        }

        const message = await Message.findById(messageId)
          .populate('editHistory.editedBy', 'name role')
          .select('editHistory content isEdited editedAt');

        if (!message) {
          return socket.emit('error', {
            event: 'get_edit_history',
            message: 'Message not found',
          });
        }

        const historyData = message.editHistory.map((h) => ({
          content: h.content,
          editedAt: h.editedAt,
          editedBy: h.editedBy
            ? {
              userId: h.editedBy._id,
              name: h.editedBy.name,
              role: h.editedBy.role,
            }
            : null,
        }));

        // Thêm version hiện tại
        historyData.push({
          content: message.content,
          editedAt: message.editedAt || message.createdAt,
          isCurrent: true,
        });

        socket.emit('edit_history_received', {
          messageId: message._id,
          history: historyData,
          totalEdits: message.editHistory.length,
        });
      } catch (error) {
        console.error('❌ Error getting edit history:', error);
        socket.emit('error', {
          event: 'get_edit_history',
          message: 'Failed to get edit history',
        });
      }
    });

    // delete message event
    socket.on('delete_message', async (data) => {
      try {
        const { messageId, roomCode } = data;
        const user = socket.user;
        const { allowed, reason } = await checkRoomAccess(roomCode, user);

        if (!allowed) {
          return socket.emit('error', {
            event: 'delete_message',
            message: reason || 'You do not have access to this room',
          });
        }

        const message = await Message.findOneAndUpdate(
          {
            _id: messageId,
            roomCode,
            senderId: user.userId,
            isDeleted: { $ne: true }
          },
          {
            isDeleted: true,
            deletedAt: new Date()
          },
          { new: true }
        );

        if (!message) {
          return socket.emit('delete_message_error', {
            message: 'Message not found or not allowed to delete',
          });
        }

        io.to(roomCode).emit('message_deleted', {
          messageId,
          roomCode,
          deletedBy: {
            userId: user.userId,
            name: user.name,
          },
        });

        console.log(`🗑️ Message ${messageId} deleted by ${socket.user.name} in room ${roomCode}`);
      }
      catch (error) {
        console.error('❌ Error deleting message:', error);
        socket.emit('delete_message_error', {
          message: 'Failed to delete message',
        });
      }
    });

    // read message event
    socket.on('read_message', async (data) => {
      try {
        const user = socket.user;
        const userId = user?.userId;
        if (!userId) {
          console.error("❌ userId is missing in socket.user:", socket.user);
          return socket.emit("error_message", { message: "Invalid user session" });
        }
        const { roomCode, messageIds } = data;

        if (!roomCode || !messageIds || !Array.isArray(messageIds)) {
          return socket.emit('error_message', {
            message: 'roomCode and messageIds array are required',
          });
        }

        // ✅ 1. CHECK USER ACCESS TO ROOM
        const room = await Room.findOne({ roomCode });
        if (!room) {
          return socket.emit('error_message', { message: 'Room not found' });
        }

        const isParticipant = room.participants.some(
          (p) => p.userId === userId,
        );

        if (!isParticipant) {
          return socket.emit('error_message', {
            message: 'You are not a participant of this room',
          });
        }

        // ✅ 2. UPDATE MESSAGES - CHỈ THÊM VÀO seenBy
        const result = await Message.updateMany(
          {
            _id: { $in: messageIds },
            roomCode,
            senderId: { $ne: userId },
          },
          {
            $addToSet: {
              seenBy: {
                userId,
                seenAt: new Date(),
              },
            },
          },
        );
        console.log('✅ Messages updated:', result.modifiedCount);

        // ✅ 3. CHECK XEM TẤT CẢ PARTICIPANTS ĐÃ SEEN CHƯA
        const updatedMessages = await Message.find({
          _id: { $in: messageIds },
          roomCode,
        });

        const fullySeenMessageIds = [];
        const participantIds = room.participants
          .filter((p) => p.userId !== updatedMessages[0]?.senderId)
          .map((p) => p.userId);

        updatedMessages.forEach((msg) => {
          const seenByIds = msg.seenBy.map((s) => s.userId);
          const allSeen = participantIds.every((pId) => seenByIds.includes(pId));

          if (allSeen && !msg.isSeen) {
            fullySeenMessageIds.push(msg._id);
          }
        });

        // Set isSeen: true cho messages đã được tất cả seen
        if (fullySeenMessageIds.length > 0) {
          await Message.updateMany({ _id: { $in: fullySeenMessageIds } }, { isSeen: true });
        }

        // ✅ 4. BROADCAST TO ROOM
        io.to(roomCode).emit('messages_seen', {
          roomCode,
          messageIds,
          seenBy: {
            userId,
            name: socket.user.name,
            seenAt: new Date(),
          },
          fullySeenMessageIds,
        });

        console.log(`✔✔ ${messageIds.length} messages marked as seen by ${socket.user.name}`);
        if (fullySeenMessageIds.length > 0) {
          console.log(`✔✔ ${fullySeenMessageIds.length} messages fully seen by all participants`);
        }
      } catch (error) {
        console.error('❌ Error marking messages as seen:', error);
        socket.emit('error_message', { message: 'Failed to mark messages as seen' });
      }
    });

    // ========================================
    // ✅ IMPROVED TYPING INDICATORS
    // ========================================
    socket.on('typing', async (roomCode) => {
      try {
        if (!roomCode) {
          return socket.emit('error_message', { message: 'roomCode is required' });
        }

        // ✅ 1. CHECK USER ACCESS TO ROOM
        const access = await checkRoomAccess(roomCode, socket.user);
        if (!access.allowed) {
          return socket.emit('error_message', {
            event: 'typing',
            message: 'You do not have access to this room',
          });
        }

        // ✅ 2. CHECK USER HAS JOINED ROOM
        if (!activeRooms.has(socket.id) || !activeRooms.get(socket.id).has(roomCode)) {
          return socket.emit('error_message', {
            event: 'typing',
            message: 'You must join the room first',
          });
        }

        // ✅ 3. CLEAR PREVIOUS TIMEOUT
        const typingKey = `${userId}:${roomCode}`;
        if (typingTimeouts.has(typingKey)) {
          clearTimeout(typingTimeouts.get(typingKey));
        }

        // ✅ 4. SET AUTO-STOP TIMEOUT
        const timeoutId = setTimeout(() => {
          socket.to(roomCode).emit('user_stop_typing', {
            userId: socket.user.userId,
            roomCode,
          });
          typingTimeouts.delete(typingKey);
          console.log(`⏱️ Auto-stopped typing for ${socket.user.name} in ${roomCode}`);
        }, TYPING_TIMEOUT_MS);

        typingTimeouts.set(typingKey, timeoutId);

        // ✅ 5. BROADCAST TYPING
        socket.to(roomCode).emit('user_typing', {
          userId: socket.user.userId,
          name: socket.user.name,
          roomCode,
        });

        console.log(`⌨️ ${socket.user.name} is typing in ${roomCode}`);
      } catch (error) {
        console.error('❌ Error handling typing event:', error);
        socket.emit('error_message', { message: 'Failed to send typing indicator' });
      }
    });

    socket.on('stop_typing', async (roomCode) => {
      try {
        if (!roomCode) return;

        const typingKey = `${userId}:${roomCode}`;
        if (typingTimeouts.has(typingKey)) {
          clearTimeout(typingTimeouts.get(typingKey));
          typingTimeouts.delete(typingKey);
        }

        socket.to(roomCode).emit('user_stop_typing', {
          userId: socket.user.userId,
          roomCode,
        });

        console.log(`⌨️ ${socket.user.name} stopped typing in ${roomCode}`);
      } catch (error) {
        console.error('❌ Error handling stop_typing event:', error);
      }
    });

    // ========================================
    // DISCONNECT EVENT
    // ========================================
    socket.on('disconnect', (reason) => {
      if (onlineUsers.has(userId)) {
        onlineUsers.get(userId).delete(socket.id);

        if (onlineUsers.get(userId).size === 0) {
          onlineUsers.delete(userId);

          socket.broadcast.emit('user_offline', {
            userId: socket.user.userId,
            name: socket.user.name,
            role: socket.user.role,
            timestamp: new Date(),
          });

          socket.broadcast.emit('user_status_changed', {
            userId: socket.user.userId,
            name: socket.user.name,
            role: socket.user.role,
            status: 'offline',
            timestamp: new Date(),
          });
        }
      }

      if (activeRooms.has(socket.id)) {
        activeRooms.delete(socket.id);
      }

      typingTimeouts.forEach((timeoutId, key) => {
        if (key.startsWith(`${userId}:`)) {
          clearTimeout(timeoutId);
          typingTimeouts.delete(key);
        }
      });

      const remainingTabs = onlineUsers.has(userId) ? onlineUsers.get(userId).size : 0;
      console.log(`❌ ${socket.user.name} disconnected: ${reason}`);
      console.log(`👤 User has ${remainingTabs} remaining tab(s)`);
    });

    socket.on('error', (error) => {
      console.error(`⚠️ Socket error for ${socket.user.name}:`, error);
    });
  });
};
