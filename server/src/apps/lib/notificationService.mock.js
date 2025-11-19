// server/src/apps/lib/notificationService.mock.js
import { Notification } from '../models/Notification.js';

export const sendPushNotification = async ({
  recipientId,
  title,
  message,
  data = {},
}) => {
  const notification = await Notification.create({
    recipientId,
    channel: 'PUSH',
    title,
    message,
    data,
  });

  // MOCK: giả lập gửi push – chỉ log ra console
  console.log('[MOCK PUSH]', {
    to: recipientId.toString(),
    title,
    message,
    data,
  });

  notification.status = 'SENT';
  notification.sentAt = new Date();
  await notification.save();

  return notification;
};

export const sendEmailNotification = async ({
  recipientId,
  title,
  message,
  data = {},
}) => {
  const notification = await Notification.create({
    recipientId,
    channel: 'EMAIL',
    title,
    message,
    data,
  });

  // MOCK: giả lập gửi email – log ra console
  console.log('[MOCK EMAIL]', {
    to: recipientId.toString(),
    subject: title,
    body: message,
    data,
  });

  notification.status = 'SENT';
  notification.sentAt = new Date();
  await notification.save();

  return notification;
};