import { Notification } from '../models/index.js';

export async function notifyUser({ userId, type, title, message, link = null }, options = {}) {
  if (!userId) return null;
  try {
    return await Notification.create(
      { userId, roleTarget: null, type, title, message, link, isRead: false },
      options
    );
  } catch (err) {
    console.error('Failed to create user notification:', err.message);
    return null;
  }
}

export async function notifyRole({ roleTarget, type, title, message, link = null }, options = {}) {
  if (!roleTarget) return null;
  try {
    return await Notification.create(
      { userId: null, roleTarget, type, title, message, link, isRead: false },
      options
    );
  } catch (err) {
    console.error('Failed to create role notification:', err.message);
    return null;
  }
}
