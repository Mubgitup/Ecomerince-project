import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  cancelStockNotificationSubscription,
  subscribeToStockNotification
} from '../controllers/stockNotificationController.js';

const router = express.Router();
router.post('/', requireAuth, subscribeToStockNotification);
router.delete('/:id', requireAuth, cancelStockNotificationSubscription);

export default router;
