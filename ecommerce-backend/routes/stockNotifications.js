import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  cancelStockNotificationSubscription,
  listMyStockNotifications,
  subscribeToStockNotification
} from '../controllers/stockNotificationController.js';

const router = express.Router();
router.get('/', requireAuth, listMyStockNotifications);
router.post('/', requireAuth, subscribeToStockNotification);
router.delete('/:id', requireAuth, cancelStockNotificationSubscription);

export default router;
