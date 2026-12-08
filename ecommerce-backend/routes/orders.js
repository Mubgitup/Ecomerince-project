import express from 'express';
import { requireAuth, requirePasswordChanged } from '../middleware/auth.js';
import {
  listCustomerOrders,
  getCustomerOrder,
  createCustomerOrder,
  cancelCustomerOrder,
  createCustomerRefundRequest
} from '../controllers/orderController.js';

const router = express.Router();

router.use(requireAuth, requirePasswordChanged);

router.get('/', listCustomerOrders);
router.post('/', createCustomerOrder);
router.get('/:orderId', getCustomerOrder);
router.post('/:orderId/cancel', cancelCustomerOrder);
router.post('/:orderId/refund-request', createCustomerRefundRequest);

export default router;
