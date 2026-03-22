// server/src/apps/lib/notificationService.mock.js
import { Notification } from '../models/Notification.js';

export const sendPushNotification = async ({ recipientId, title, message, data = {} }) => {
  const notification = await Notification.create({
    recipientId,
    channel: 'PUSH',
    title,
    message,
    data,
    status: 'SENT',
    sentAt: new Date(),
  });

  // MOCK: giả lập gửi push – chỉ log ra console
  console.log('[MOCK PUSH]', {
    to: recipientId.toString(),
    title,
    message,
    data,
  });

  return notification;
};

export const sendEmailNotification = async ({ recipientId, title, message, data = {} }) => {
  const notification = await Notification.create({
    recipientId,
    channel: 'EMAIL',
    title,
    message,
    data,
    status: 'SENT',
    sentAt: new Date(),
  });

  // MOCK: giả lập gửi email – log ra console
  console.log('[MOCK EMAIL]', {
    to: recipientId.toString(),
    subject: title,
    body: message,
    data,
  });

  return notification;
};
