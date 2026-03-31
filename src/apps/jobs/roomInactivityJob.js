import { Room } from '../models/Room.js';
import { Message } from '../models/Message.js';
import { logger } from '../lib/logger.js';

const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000; // 30 phút
const CHECK_INTERVAL_MS = 5 * 60 * 1000; // check mỗi 5 phút

let io = null;
let intervalId = null;

export const startRoomInactivityJob = (socketIo) => {
  io = socketIo;

  if (intervalId) {
    clearInterval(intervalId);
  }

  intervalId = setInterval(checkInactiveRooms, CHECK_INTERVAL_MS);
  logger.info('Room inactivity job started', {
    timeoutMinutes: INACTIVITY_TIMEOUT_MS / 60000,
    checkIntervalMinutes: CHECK_INTERVAL_MS / 60000,
  });
};

export const stopRoomInactivityJob = () => {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
    logger.info('Room inactivity job stopped');
  }
};

const checkInactiveRooms = async () => {
  try {
    const cutoff = new Date(Date.now() - INACTIVITY_TIMEOUT_MS);

    // Tìm room active/waiting không có tin mới từ cutoff
    const inactiveRooms = await Room.find({
      status: { $in: ['active', 'waiting'] },
      updatedAt: { $lt: cutoff },
    }).lean();

    if (!inactiveRooms.length) return;

    logger.info('Found inactive rooms', { count: inactiveRooms.length });

    for (const room of inactiveRooms) {
      await closeInactiveRoom(room);
    }
  } catch (err) {
    logger.error('Room inactivity job failed', { error: err.message });
  }
};

const closeInactiveRoom = async (room) => {
  try {
    await Room.updateOne(
      { roomCode: room.roomCode },
      {
        $set: {
          status: 'closed',
          'participants.$[].isLeave': true,
          'participants.$[].isOnline': false,
        },
      },
    );

    // Tạo system message
    const SYSTEM_USER_ID = '000000000000000000000000';
    const sysMsg = await Message.create({
      roomCode: room.roomCode,
      senderId: SYSTEM_USER_ID,
      content: 'Phòng chat đã tự động đóng do không có hoạt động trong 30 phút',
      type: 'system',
    });

    // Notify FE
    if (io) {
      io.to(room.roomCode).emit('room_closed', {
        roomCode: room.roomCode,
        message: 'Phòng chat đã tự động đóng do không có hoạt động',
        timestamp: new Date(),
        auto: true,
      });

      io.to(room.roomCode).emit('new_message', {
        _id: sysMsg._id.toString(),
        messageId: sysMsg._id.toString(),
        roomCode: room.roomCode,
        senderId: 'system',
        content: sysMsg.content,
        type: 'system',
        timestamp: sysMsg.createdAt,
        createdAt: sysMsg.createdAt,
      });
    }

    logger.info('Room auto-closed due to inactivity', {
      roomCode: room.roomCode,
      lastUpdated: room.updatedAt,
    });
  } catch (err) {
    logger.error('Failed to close inactive room', {
      roomCode: room.roomCode,
      error: err.message,
    });
  }
};
