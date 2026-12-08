import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  listMyNotifications,
  markNotificationRead,
  markAllNotificationsRead
} from '../controllers/notificationController.js';

const router = express.Router();

router.use(requireAuth);

router.get('/', listMyNotifications);
router.put('/read-all', markAllNotificationsRead);
router.put('/:id/read', markNotificationRead);

export default router;
