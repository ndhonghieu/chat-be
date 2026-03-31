import { Message } from '../models/Message.js';
import { Room } from '../models/Room.js';
import { checkRoomAccess } from '../lib/roomAccess.js';
import {
  sendPushNotification,
  sendEmailNotification,
} from '../services/notificationService.mock.js';
import { User } from '../models/User.js';
import { logger } from '../lib/logger.js';
import { checkMessageRateLimit } from '../middlewares/socketRateLimit.js';
// ========================================
// GLOBAL TRACKING MAPS
// ========================================
export const onlineUsers = new Map(); // userId -> Set of socketIds (support multiple tabs)
export const activeRooms = new Map(); // socketId -> Set of roomCodes (per socket tracking)
export const roomViewers = new Map(); // roomCode → Set of { userId, name, avatar }
const typingTimeouts = new Map(); // "userId:roomCode" -> timeoutId

// ========================================
// CONSTANTS
// ========================================
const TYPING_TIMEOUT_MS = 5000; // 5s auto-stop typing

export const registerChatEvents = (io) => {
  io.on('connection', (socket) => {
    const userId = socket.user.userId || socket.user._id;

    logger.info('Socket connected', {
      socketId: socket.id,
      userId,
      name: socket.user.username,
      role: socket.user.role,
    });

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
        name: socket.user.username,
        role: socket.user.role,
        status: 'online',
        timestamp: new Date(),
      });
    }

    logger.info('User online', {
      userId,
      name: socket.user.name,
      tabs: onlineUsers.get(userId).size,
    });
    // ========================================
    // VIEWING ROOM — ai đang mở room này
    // ========================================
    socket.on('viewing_room', async (roomCode) => {
      if (!roomCode) return;

      if (!roomViewers.has(roomCode)) {
        roomViewers.set(roomCode, new Map());
      }

      roomViewers.get(roomCode).set(userId, {
        userId,
        name: socket.user.name,
        avatar: null, // FE sẽ resolve avatar từ participants
      });

      // Broadcast danh sách viewers cho room
      const viewers = Array.from(roomViewers.get(roomCode).values());
      io.to(roomCode).emit('room_viewers', { roomCode, viewers });
    });

    socket.on('stop_viewing_room', async (roomCode) => {
      if (!roomCode) return;

      if (roomViewers.has(roomCode)) {
        roomViewers.get(roomCode).delete(userId);
        const viewers = Array.from(roomViewers.get(roomCode).values());
        io.to(roomCode).emit('room_viewers', { roomCode, viewers });
      }
    });
    // ========================================
    // JOIN ROOM EVENT
    // ========================================
    socket.on('join_room', async (data) => {
      try {
        const user = socket.user;

        // ← support cả 2 dạng: string thuần và object { roomCode, avatar }
        const roomCode = typeof data === 'string' ? data : data?.roomCode;
        const avatar = typeof data === 'object' ? data?.avatar : null;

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

        // ✅ THAY THẾ
        const userRole = user.role;
        const isParticipant = room.participants.some((p) => p.userId === userId);

        if (!isParticipant) {
          // Check role đã có người active chưa
          const roleAlreadyExists = room.participants.some(
            (p) => p.role === userRole && !p.isLeave,
          );
          if (roleAlreadyExists) {
            return socket.emit('error_message', {
              event: 'join_room',
              message: `Phòng đã có ${userRole} khác tham gia`,
            });
          }

          // Check tổng số người active
          const activeParticipants = room.participants.filter((p) => !p.isLeave);
          if (activeParticipants.length >= 4) {
            return socket.emit('error_message', {
              event: 'join_room',
              message: 'Phòng đã đầy (tối đa 4 người)',
            });
          }

          // Thêm participant mới
          const updated = await Room.findOneAndUpdate(
            { roomCode, 'participants.userId': { $ne: userId } },
            {
              $push: {
                participants: {
                  userId,
                  name: user.name,
                  username: user.username,
                  role: userRole,
                  isGuest: user.isGuest || false,
                  isLeave: false,
                  avatar: null,
                },
              },
            },
            { new: true },
          );
          if (!updated) {
            return socket.emit('error_message', {
              event: 'join_room',
              message: 'Không thể tham gia phòng',
            });
          }
        } else {
          // Đã là participant — update isLeave = false + sync avatar
          await Room.updateOne(
            { roomCode, 'participants.userId': userId },
            {
              $set: {
                'participants.$.isLeave': false,
                'participants.$.isOnline': true,
                ...(avatar && { 'participants.$.avatar': avatar }),
              },
            },
          );
        }

        // Join socket room
        socket.join(roomCode);

        await User.updateOne(
          {
            _id: user.userId,
            role: 'Staff',
          },
          { $set: { status: 'busy' } },
        );

        // ✅ TRACK ACTIVE ROOM PER SOCKET (not per user)
        if (!activeRooms.has(socket.id)) {
          activeRooms.set(socket.id, new Set());
        }
        activeRooms.get(socket.id).add(roomCode);

        logger.info('Join room', {
          socketId: socket.id,
          userId,
          roomCode,
          role: user.role,
        });

        const freshRoom = await Room.findOne({ roomCode }).lean();

        // Broadcast notifications
        socket.emit('room_joined', {
          roomCode,
          message: 'Successfully joined room',
          participants: freshRoom ? freshRoom.participants : room.participants,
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
        } else if (userRole === 'staff') {
          socket.to(roomCode).emit('staff_joined', {
            userId,
            name: user.name,
            message: `${user.name} (Staff) đã vào hỗ trợ`,
            roomCode,
            timestamp: new Date(),
          });
        } else {
          socket.to(roomCode).emit('user_joined', {
            userId,
            name: user.name,
            role: userRole,
            roomCode,
            timestamp: new Date(),
          });
        }
        logger.info('User joined room', {
          userId,
          name: user.name,
          role: userRole,
          roomCode,
        });
      } catch (error) {
        logger.error('Join room failed', {
          socketId: socket.id,
          userId,
          roomCode,
          error,
        });
        socket.emit('error_message', {
          event: 'join_room',
          message: 'Failed to join room',
        });
      }
    });

    // LEAVE ROOM EVENT
    socket.on('leave_room', async (roomCode) => {
      try {
        if (!roomCode) return;
        // ← Emit cho chính người rời phòng trước khi leave socket room
        socket.emit('user_left', {
          userId,
          roomCode,
          timestamp: new Date(),
        });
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
            'participants.userId': userId,
          },
          {
            $set: {
              'participants.$.isLeave': true,
              'participants.$.isOnline': false,
            },
          },
        );

        await User.updateOne(
          {
            _id: userId,
            role: 'Staff',
          },
          { $set: { status: 'available' } },
        );

        // ✅ CLEAR TYPING TIMEOUT
        const typingKey = `${userId}:${roomCode}`;
        if (typingTimeouts.has(typingKey)) {
          clearTimeout(typingTimeouts.get(typingKey));
          typingTimeouts.delete(typingKey);
        }

        const user = socket.user;

        // Tạo system message
        const SYSTEM_USER_ID = '000000000000000000000000';
        const sysMsg = await Message.create({
          roomCode,
          senderId: SYSTEM_USER_ID,
          content: `${user.name} đã rời khỏi đoạn chat`,
          type: 'system',
        });

        // Emit system message đến tất cả
        io.to(roomCode).emit('new_message', {
          messageId: sysMsg._id.toString(),
          _id: sysMsg._id.toString(),
          roomCode,
          senderId: 'system',
          content: sysMsg.content,
          type: 'system',
          timestamp: sysMsg.createdAt,
          createdAt: sysMsg.createdAt,
        });

        io.to(roomCode).emit('user_left', {
          userId: user.userId,
          name: user.name,
          role: user.role,
          isGuest: user.isGuest,
          message: `${user.name} (${user.role}) left the room`,
          roomCode,
          timestamp: new Date(),
        });

        logger.info('Leave room', {
          userId,
          name: user.name,
          role: user.role,
          roomCode,
        });

        const updatedRoom = await Room.findOne({ roomCode }).lean();
        if (updatedRoom) {
          for (const participant of updatedRoom.participants.filter((p) => !p.isLeave)) {
            io.to(`user:${participant.userId}`).emit('room_updated', {
              roomCode,
              participants: updatedRoom.participants,
            });
          }
        }

        console.log(`👋 ${user.name} (${user.role}) left room: ${roomCode}`);
      } catch (err) {
        logger.error('Leave room failed', {
          userId,
          roomCode,
          error: err,
        });
      }
    });

    // ========================================
    // CLOSE ROOM
    // ========================================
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
              'participants.$[].isLeave': true,
            },
          },
        );

        const user = socket.user;
        io.to(roomCode).emit('room_closed', {
          message: `${user.name} (${user.role}) has closed the room`,
          timestamp: new Date(),
        });
        logger.warn('Room closed', {
          userId: user.userId,
          role: user.role,
          roomCode,
        });
      } catch (err) {
        logger.error('Close room failed', {
          roomCode,
          error: err,
        });
      }
    });

    // ========================================
    // STAFF ACCEPT ROOM TỪ QUEUE
    // ========================================
    socket.on('accept_room', async (roomCode) => {
      try {
        const user = socket.user;

        if (user.role !== 'Staff') {
          return socket.emit('error_message', {
            event: 'accept_room',
            message: 'Only Staff can accept rooms',
          });
        }

        const room = await Room.findOne({ roomCode, status: 'waiting' });
        if (!room) {
          return socket.emit('error_message', {
            event: 'accept_room',
            message: 'Room not found or already accepted',
          });
        }

        const staffInRoom = room.participants.some((p) => p.role === 'Staff' && !p.isLeave);
        if (staffInRoom) {
          return socket.emit('error_message', {
            event: 'accept_room',
            message: 'Room already has a staff member',
          });
        }

        // Thêm staff vào room
        await Room.updateOne(
          { roomCode },
          {
            $push: {
              participants: {
                userId,
                name: user.name,
                username: user.username,
                role: 'Staff',
                isGuest: false,
                isLeave: false,
                avatar: null,
              },
            },
            $set: { status: 'active' },
          },
        );

        await User.updateOne({ _id: userId }, { $set: { status: 'busy' } });

        // Join socket room
        socket.join(roomCode);
        if (!activeRooms.has(socket.id)) activeRooms.set(socket.id, new Set());
        activeRooms.get(socket.id).add(roomCode);

        // Notify tenant trong room
        io.to(roomCode).emit('room_accepted', {
          roomCode,
          staff: { userId, name: user.name, role: 'Staff' },
          timestamp: new Date(),
        });

        // ✅ Notify tất cả Staff khác để ẩn room khỏi queue
        io.emit('queue_room_taken', { roomCode });

        socket.emit('accept_room_success', { roomCode });

        console.log(`✅ Staff ${user.name} accepted room ${roomCode}`);
      } catch (err) {
        console.error('❌ Error accepting room:', err);
        socket.emit('error_message', { event: 'accept_room', message: 'Failed to accept room' });
      }
    });

    // ========================================
    // SEND MESSAGE EVENT - WITH NOTIFICATION LOGIC
    // ========================================
    socket.on('send_message', async (data) => {
      try {
        const { roomCode, content, type, imageUrl, replyTo } = data;
        const senderId = socket.user.userId;

        // Rate limit check
        const rateCheck = checkMessageRateLimit(senderId);
        if (!rateCheck.allowed) {
          return socket.emit('error_message', {
            event: 'send_message',
            message: `Bạn đang gửi quá nhanh. Vui lòng chờ ${rateCheck.retryAfter}s`,
            code: 'RATE_LIMIT_EXCEEDED',
            retryAfter: rateCheck.retryAfter,
          });
        }

        if (!roomCode) {
          logger.warn('send_message missing roomCode', { senderId });
          return socket.emit('error_message', {
            event: 'send_message',
            message: 'roomCode is required',
          });
        }

        if (type === 'text' && (!content || !content.trim())) {
          logger.warn('send_message empty text', { roomCode, senderId });
          return socket.emit('error_message', {
            event: 'send_message',
            message: 'content is required for text messages',
          });
        }

        if (type === 'image' && !imageUrl) {
          logger.warn('send_message missing imageUrl', { roomCode, senderId });
          return socket.emit('error_message', {
            event: 'send_message',
            message: 'imageUrl is required for image messages',
          });
        }

        const room = await Room.findOne({ roomCode });
        if (!room) {
          logger.warn('Room not found', { roomCode });
          return socket.emit('error_message', {
            event: 'send_message',
            message: 'Room not found',
          });
        }
        const sender = room.participants.find((p) => p.userId === senderId);
        if (!sender) {
          return socket.emit('error_message', {
            event: 'send_message',
            message: 'You are not a participant of this room',
          });
        }
        const access = await checkRoomAccess(roomCode, socket.user);
        if (!access.allowed) {
          logger.warn('Access denied', {
            roomCode,
            senderId,
            reason: access.reason,
          });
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
          imageUrl: type === 'image' ? imageUrl : null,
          isSeen: false,
          replyTo: replyTo || null,
        });

        await Room.updateOne({ roomCode }, { $set: { updatedAt: new Date() } });

        await Room.updateOne(
          { roomCode },
          {
            $set: {
              'participants.$[elem].isArchived': false,
              'participants.$[elem].isDeleted': false,
            },
          },
          {
            arrayFilters: [{ 'elem.isArchived': true }], // ← chỉ reset người đã archive
          },
        );

        await Room.updateOne(
          { roomCode },
          {
            $set: { 'participants.$[elem].isDeleted': false },
          },
          {
            arrayFilters: [{ 'elem.isDeleted': true }],
          },
        );

        const messageData = {
          _id: message._id.toString(),
          messageId: message._id.toString(),
          roomCode,
          content,
          imageUrl,
          type,
          senderId: sender.userId, // ← string để FE addMessage enrich
          sender: {
            userId: sender.userId,
            name: sender.name,
            username: sender.username,
            role: sender.role,
          },
          createdAt: message.createdAt,
          timestamp: message.createdAt,
          isSeen: false,
          replyTo: message.replyTo || null,
          tempId: data.tempId || null,
        };

        // ========================================
        // ✅ IMPROVED NOTIFICATION LOGIC
        // ========================================
        if (room) {
          logger.debug('Enter notification block', {
            roomCode,
            participants: room.participants.length,
          });

          for (const participant of room.participants) {
            const recipientId = participant.userId;

            // skip sender
            if (recipientId === senderId) {
              logger.debug('Skip notify sender', { recipientId });
              continue;
            }

            // ✅ Check user có online không (any tab)
            const recipientSockets = onlineUsers.get(recipientId);

            const socketsCount = recipientSockets ? recipientSockets.size : 0;

            logger.debug('Recipient socket state', {
              recipientId,
              socketsCount,
            });
            const notificationMessage = type === 'text' ? content : 'Bạn nhận được một hình ảnh';

            // CASE 1: OFFLINE → MOCK PUSH + EMAIL
            if (!recipientSockets || socketsCount === 0) {
              logger.info('Recipient offline → push/email', {
                recipientId,
                roomCode,
              });

              const preview80 =
                notificationMessage.length > 80
                  ? notificationMessage.slice(0, 77) + '...'
                  : notificationMessage;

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
                title: `Tin nhắn mới từ ${sender.username}`,
                message: notificationMessage,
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
              if (activeRooms.has(sid) && activeRooms.get(sid).has(roomCode)) {
                isViewingInAnyTab = true;
                break;
              }
            }

            logger.debug('Recipient viewing state', {
              recipientId,
              roomCode,
              isViewingInAnyTab,
            });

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
                userId: senderId,
                name: sender?.name || socket.user.name || 'Unknown',
                role: sender?.role || socket.user.role,
              },
              preview: content.length > 50 ? content.slice(0, 47) + '...' : content,
              timestamp: message.createdAt,
            });

            logger.info('In-app notification sent', {
              recipientId,
              roomCode,
              tabs: socketsCount,
            });
          }
        }

        // Broadcast message to room
        io.to(roomCode).emit('new_message', messageData);

        // emit new_message to all participants by user channel for user online realtime list room in sidebar
        for (const participant of room.participants) {
          const recipientId = participant.userId;
          if (recipientId === senderId) continue;

          const recipientSockets = onlineUsers.get(recipientId);
          if (!recipientSockets || recipientSockets.size === 0) continue;

          // Chỉ emit nếu người đó KHÔNG đang xem room này
          let isViewingInAnyTab = false;
          for (const sid of recipientSockets) {
            if (activeRooms.has(sid) && activeRooms.get(sid).has(roomCode)) {
              isViewingInAnyTab = true;
              break;
            }
          }

          if (!isViewingInAnyTab) {
            io.to(`user:${recipientId}`).emit('new_message', messageData);
          }
        }

        socket.emit('message_sent', { success: true, messageId: message._id });

        logger.info('send_message success', {
          roomCode,
          senderId,
          messageId: message._id,
        });
      } catch (error) {
        logger.error('send_message failed', {
          socketId: socket.id,
          error: error.stack || error,
        });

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

        if (message.type !== 'text') {
          return socket.emit('error', {
            event: 'edit_message',
            message: 'Only text messages can be edited',
          });
        }

        // Xác thực quyền sở hữu
        if (message.senderId.toString() !== socket.user.userId.toString()) {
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
          senderId: {
            _id: message.senderId._id,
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

        logger.info('Message edited', {
          updatedMessageData,
          roomCode,
          editorId: socket.user.userId,
        });
      } catch (error) {
        logger.error('Edit message failed', {
          message: error.message,
          stack: error.stack,
        });

        socket.emit('error', {
          event: 'edit_message',
          message: 'Failed to edit message',
        });
      }
    });

    // ========================================
    // DELETE MESSAGE EVENT
    // ========================================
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
            isDeleted: { $ne: true },
          },
          {
            isDeleted: true,
            deletedAt: new Date(),
          },
          { new: true },
        );

        if (!message) {
          return socket.emit('delete_message_error', {
            message: 'Message not found or not allowed to delete',
          });
        }

        io.to(roomCode).emit('message_deleted', {
          message,
          roomCode,
          deletedBy: {
            userId: user.userId,
            name: user.name,
          },
        });

        logger.warn('Message deleted', {
          message,
          roomCode,
          deletedBy: user.userId,
        });
      } catch (error) {
        logger.error('Delete message failed', {
          roomCode,
          error,
        });
        socket.emit('delete_message_error', {
          message: 'Failed to delete message',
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
        logger.error('Get edit history failed', { messageId: data?.messageId, error });

        socket.emit('error', {
          event: 'get_edit_history',
          message: 'Failed to get edit history',
        });
      }
    });

    // read message event
    socket.on('read_message', async (data) => {
      try {
        const user = socket.user;
        const userId = user?.userId;
        if (!userId) {
          logger.error('Invalid socket user', { socketUser: socket.user });
          return socket.emit('error_message', { message: 'Invalid user session' });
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

        const isParticipant = room.participants.some((p) => p.userId === userId);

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
        logger.debug('Messages marked seen', {
          roomCode,
          userId,
          count: result.modifiedCount,
        });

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
        // ✅ Emit vào room VÀ user channel của người gửi
        io.to(roomCode).emit('messages_seen', {
          roomCode,
          messageIds,
          seenBy: { userId, name: socket.user.name, seenAt: new Date() },
          fullySeenMessageIds,
        });

        logger.info('Messages seen event', {
          roomCode,
          userId,
          total: messageIds.length,
          fullySeen: fullySeenMessageIds.length,
        });

        // Emit đến sender nếu không ở trong room
        const senderOfMessages = updatedMessages[0]?.senderId;
        if (senderOfMessages) {
          const senderSockets = onlineUsers.get(senderOfMessages);
          if (senderSockets && senderSockets.size > 0) {
            let senderViewingRoom = false;
            for (const sid of senderSockets) {
              if (activeRooms.has(sid) && activeRooms.get(sid).has(roomCode)) {
                senderViewingRoom = true;
                break;
              }
            }
            if (!senderViewingRoom) {
              io.to(`user:${senderOfMessages}`).emit('messages_seen', {
                roomCode,
                messageIds,
                seenBy: { userId, name: socket.user.name, seenAt: new Date() },
                fullySeenMessageIds,
              });
            }
          }
        }

        console.log(`✔✔ ${messageIds.length} messages marked as seen by ${socket.user.name}`);
        if (fullySeenMessageIds.length > 0) {
          console.log(`✔✔ ${fullySeenMessageIds.length} messages fully seen by all participants`);
        }
      } catch (error) {
        logger.error('Read message failed', {
          roomCode,
          userId,
          error,
        });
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
          logger.debug('Auto stop typing', {
            userId,
            roomCode,
          });
        }, TYPING_TIMEOUT_MS);

        typingTimeouts.set(typingKey, timeoutId);

        // ✅ 5. BROADCAST TYPING
        socket.to(roomCode).emit('user_typing', {
          userId: socket.user.userId,
          name: socket.user.name,
          roomCode,
        });
        logger.debug('User typing', {
          userId,
          roomCode,
        });
      } catch (error) {
        logger.error('Typing event failed', { userId, roomCode, error });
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

        logger.debug('User stop typing', { userId, roomCode });
      } catch (error) {
        logger.error('Stop typing failed', { userId, roomCode, error });
      }
    });

    socket.on('stop_viewing', (roomCode) => {
      if (!roomCode) return;
      if (activeRooms.has(socket.id)) {
        activeRooms.get(socket.id).delete(roomCode);
        if (activeRooms.get(socket.id).size === 0) {
          activeRooms.delete(socket.id);
        }
      }
    });

    // ========================================
    // PIN MESSAGE
    // ========================================
    socket.on('pin_message', async (data) => {
      try {
        const { roomCode, messageId } = data;
        const userId = socket.user.userId;

        if (!roomCode || !messageId) {
          return socket.emit('error_message', {
            event: 'pin_message',
            message: 'roomCode and messageId are required',
          });
        }

        const room = await Room.findOne({ roomCode });
        if (!room) {
          return socket.emit('error_message', { message: 'Room not found' });
        }

        const isParticipant = room.participants.some((p) => p.userId === userId);
        if (!isParticipant) {
          return socket.emit('error_message', { message: 'Not a participant' });
        }

        // Kiểm tra đã ghim chưa
        const alreadyPinned = room.pinnedMessages.some((p) => p.messageId === messageId);
        if (alreadyPinned) {
          return socket.emit('error_message', { message: 'Message already pinned' });
        }

        // Tối đa 3 tin
        if (room.pinnedMessages.length >= 3) {
          return socket.emit('error_message', {
            event: 'pin_message',
            message: 'Chỉ được ghim tối đa 3 tin nhắn',
          });
        }

        const message = await Message.findById(messageId);
        if (!message || message.isDeleted) {
          return socket.emit('error_message', { message: 'Message not found' });
        }

        const sender = room.participants.find((p) => p.userId === message.senderId?.toString());

        const pinData = {
          messageId,
          content: message.content,
          type: message.type,
          pinnedBy: userId,
          pinnedAt: new Date(),
          senderId: message.senderId?.toString(),
          senderName: sender?.name || sender?.username || 'Unknown',
        };

        await Room.updateOne({ roomCode }, { $push: { pinnedMessages: pinData } });

        const pinner = room.participants.find((p) => p.userId === userId);
        const SYSTEM_USER_ID = '000000000000000000000000';
        const sysMsg = await Message.create({
          roomCode,
          senderId: SYSTEM_USER_ID,
          content: `${pinner?.name || 'Ai đó'} đã ghim một tin nhắn`,
          type: 'system',
        });

        io.to(roomCode).emit('new_message', {
          _id: sysMsg._id.toString(),
          messageId: sysMsg._id.toString(),
          roomCode,
          senderId: 'system',
          content: sysMsg.content,
          type: 'system',
          timestamp: sysMsg.createdAt,
          createdAt: sysMsg.createdAt,
        });

        io.to(roomCode).emit('message_pinned', {
          roomCode,
          pinnedMessage: pinData,
          pinnedBy: { userId, name: socket.user.name },
        });

        logger.info('Message pinned', { roomCode, messageId, userId });
      } catch (err) {
        logger.error('Pin message failed', { error: err });
        socket.emit('error_message', { message: 'Failed to pin message' });
      }
    });

    // ========================================
    // UNPIN MESSAGE
    // ========================================
    socket.on('unpin_message', async (data) => {
      try {
        const { roomCode, messageId } = data;
        const userId = socket.user.userId;

        if (!roomCode || !messageId) {
          return socket.emit('error_message', {
            event: 'unpin_message',
            message: 'roomCode and messageId are required',
          });
        }

        const room = await Room.findOne({ roomCode });
        if (!room) {
          return socket.emit('error_message', { message: 'Room not found' });
        }

        const isParticipant = room.participants.some((p) => p.userId === userId);
        if (!isParticipant) {
          return socket.emit('error_message', { message: 'Not a participant' });
        }

        await Room.updateOne({ roomCode }, { $pull: { pinnedMessages: { messageId } } });

        const unpinner = room.participants.find((p) => p.userId === userId);
        const SYSTEM_USER_ID = '000000000000000000000000';
        const sysMsg = await Message.create({
          roomCode,
          senderId: SYSTEM_USER_ID,
          content: `${unpinner?.name || 'Ai đó'} đã bỏ ghim một tin nhắn`,
          type: 'system',
        });

        io.to(roomCode).emit('new_message', {
          _id: sysMsg._id.toString(),
          messageId: sysMsg._id.toString(),
          roomCode,
          senderId: 'system',
          content: sysMsg.content,
          type: 'system',
          timestamp: sysMsg.createdAt,
          createdAt: sysMsg.createdAt,
        });

        io.to(roomCode).emit('message_unpinned', {
          roomCode,
          messageId,
          unpinnedBy: { userId, name: socket.user.name },
        });

        logger.info('Message unpinned', { roomCode, messageId, userId });
      } catch (err) {
        logger.error('Unpin message failed', { error: err });
        socket.emit('error_message', { message: 'Failed to unpin message' });
      }
    });

    // ========================================
    // UNSEND MESSAGE — trong giới hạn 2 phút
    // ========================================
    const UNSEND_LIMIT_MS = 2 * 60 * 1000; // 2 phút

    socket.on('unsend_message', async (data) => {
      try {
        const { messageId, roomCode } = data;
        const user = socket.user;

        if (!messageId || !roomCode) {
          return socket.emit('error_message', {
            event: 'unsend_message',
            message: 'messageId và roomCode là bắt buộc',
          });
        }

        const message = await Message.findOne({
          _id: messageId,
          roomCode,
          senderId: user.userId,
          isDeleted: { $ne: true },
          isUnsent: { $ne: true },
        });

        if (!message) {
          return socket.emit('error_message', {
            event: 'unsend_message',
            message: 'Không tìm thấy tin nhắn hoặc bạn không có quyền',
          });
        }

        // Kiểm tra giới hạn thời gian
        const age = Date.now() - new Date(message.createdAt).getTime();
        if (age > UNSEND_LIMIT_MS) {
          return socket.emit('error_message', {
            event: 'unsend_message',
            message: 'Đã quá 2 phút, không thể thu hồi tin nhắn',
            code: 'UNSEND_EXPIRED',
          });
        }

        await Message.updateOne(
          { _id: messageId },
          {
            $set: {
              isUnsent: true,
              unsentAt: new Date(),
              content: '',
              imageUrl: null,
            },
          },
        );

        io.to(roomCode).emit('message_unsent', {
          messageId,
          roomCode,
          unsentBy: { userId: user.userId, name: user.name },
        });

        logger.info('Message unsent', { messageId, roomCode, userId: user.userId });
      } catch (err) {
        logger.error('Unsend message failed', { error: err });
        socket.emit('error_message', { message: 'Không thể thu hồi tin nhắn' });
      }
    });

    // ========================================
    // WEBRTC SIGNALING
    // ========================================
    socket.on('call_request', async ({ roomCode, callType }) => {
      const caller = {
        userId,
        name: socket.user.name,
        avatar: null,
      };
      socket.to(roomCode).emit('incoming_call', {
        roomCode,
        callType, // 'video' | 'audio'
        caller,
      });
      logger.info('Call request', { roomCode, userId, callType });
    });

    socket.on('call_accepted', ({ roomCode }) => {
      socket.to(roomCode).emit('call_accepted', { roomCode, userId });
    });

    socket.on('call_rejected', ({ roomCode }) => {
      socket.to(roomCode).emit('call_rejected', { roomCode, userId });
    });

    socket.on('call_ended', ({ roomCode }) => {
      socket.to(roomCode).emit('call_ended', { roomCode, userId });
    });

    socket.on('webrtc_offer', ({ roomCode, offer }) => {
      socket.to(roomCode).emit('webrtc_offer', { offer, userId });
    });

    socket.on('webrtc_answer', ({ roomCode, answer }) => {
      socket.to(roomCode).emit('webrtc_answer', { answer, userId });
    });

    socket.on('webrtc_ice_candidate', ({ roomCode, candidate }) => {
      socket.to(roomCode).emit('webrtc_ice_candidate', { candidate, userId });
    });

    // ========================================
    // DISCONNECT EVENT
    // ========================================
    socket.on('disconnect', async (reason) => {
      try {
        const rooms = activeRooms.get(socket.id) || new Set();
        for (const roomCode of rooms) {
          await Room.updateOne(
            { roomCode, 'participants.userId': userId },
            { $set: { 'participants.$.isOnline': false } }, // ← isOnline thay vì isLeave
          );
        }
        // ← Lưu lastSeen khi disconnect
        await User.updateOne({ _id: userId }, { $set: { lastSeen: new Date() } });
        await User.updateOne({ _id: userId, role: 'Staff' }, { $set: { status: 'available' } });
      } catch (err) {
        console.error('❌ Disconnect cleanup error:', err);
      }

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

      for (const [roomCode, viewers] of roomViewers.entries()) {
        if (viewers.has(userId)) {
          viewers.delete(userId);
          const updatedViewers = Array.from(viewers.values());
          io.to(roomCode).emit('room_viewers', { roomCode, viewers: updatedViewers });
        }
      }

      typingTimeouts.forEach((timeoutId, key) => {
        if (key.startsWith(`${userId}:`)) {
          clearTimeout(timeoutId);
          typingTimeouts.delete(key);
        }
      });

      const remainingTabs = onlineUsers.has(userId) ? onlineUsers.get(userId).size : 0;
      logger.info('Socket disconnected', {
        userId,
        name: socket.user.name,
        reason,
        remainingTabs,
      });

      logger.debug('Remaining tabs after disconnect', {
        userId,
        remainingTabs,
      });
    });

    // ========================================
    // GET ONLINE EVENT
    // ========================================
    socket.on('get_online_users', () => {
      const onlineUserIds = Array.from(onlineUsers.keys());
      socket.emit('online_users_list', { userIds: onlineUserIds });
    });

    socket.on('error', (error) => {
      logger.error('Socket error', {
        userId,
        socketId: socket.id,
        error,
      });
    });
  });
};
