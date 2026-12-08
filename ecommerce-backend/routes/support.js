import express from 'express';
import { requireAuth, requirePasswordChanged, requirePermission } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiters.js';
import {
  getPublicBusinessInfo,
  createSupportTicket,
  listSupportTickets,
  getSupportTicket,
  addSupportMessage,
  manageSupportTicket,
  listSupportStaff,
  forwardTicketRefundRequest
} from '../controllers/supportController.js';

const router = express.Router();

router.get('/public-info', getPublicBusinessInfo);
router.post('/tickets', authLimiter, createSupportTicket);

router.use(requireAuth, requirePasswordChanged);
router.get('/tickets', listSupportTickets);
router.get('/tickets/:id', getSupportTicket);
router.post('/tickets/:id/messages', addSupportMessage);
router.put('/tickets/:id/manage', requirePermission('support.manage', 'support.reply'), manageSupportTicket);
router.post('/tickets/:id/forward-refund', requirePermission('support.manage', 'support.reply'), forwardTicketRefundRequest);
router.get('/staff', requirePermission('support.manage', 'support.read'), listSupportStaff);

export default router;
