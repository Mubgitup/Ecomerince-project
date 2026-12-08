import { Op } from 'sequelize';
import { Notification } from '../models/index.js';

function buildNotificationScope(req) {
  const orConditions = [{ userId: req.user.id }];
  if (req.userRole && req.userRole !== 'customer') {
    orConditions.push({ roleTarget: req.userRole });
  }
  return { [Op.or]: orConditions };
}

export async function listMyNotifications(req, res, next) {
  try {
    const where = buildNotificationScope(req);
    const notifications = await Notification.findAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: 40
    });

    const unreadCount = notifications.filter((n) => !n.isRead).length;
    return res.json({ notifications, unreadCount });
  } catch (err) {
    return next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const notification = await Notification.findByPk(req.params.id);
    if (!notification) {
      return res.status(404).json({ error: 'Notification not found.' });
    }

    const ownsUser = notification.userId === req.user.id;
    const ownsRole = notification.roleTarget && notification.roleTarget === req.userRole;
    if (!ownsUser && !ownsRole) {
      return res.status(403).json({ error: 'Cannot access another user notification.' });
    }

    notification.isRead = true;
    await notification.save();
    return res.json(notification);
  } catch (err) {
    return next(err);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    const where = { ...buildNotificationScope(req), isRead: false };
    await Notification.update({ isRead: true }, { where });
    return res.json({ message: 'All notifications marked as read.' });
  } catch (err) {
    return next(err);
  }
}
