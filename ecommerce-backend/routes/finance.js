import express from 'express';
import { requirePermission } from '../middleware/auth.js';
import {
  listPayments,
  verifyPayment,
  listExpenses,
  recordExpense,
  listRefundRequests,
  reviewRefundRequest
} from '../controllers/financeController.js';

const router = express.Router();

router.get('/payments', requirePermission('payments.read'), listPayments);
router.post('/payments/:id/verify', requirePermission('payments.verify'), verifyPayment);
router.get('/expenses', requirePermission('expenses.read'), listExpenses);
router.post('/expenses', requirePermission('expenses.create'), recordExpense);
router.get('/refunds', requirePermission('payments.read', 'refunds.manage', 'approvals.review'), listRefundRequests);
router.post('/refunds/:id/review', requirePermission('refunds.manage'), reviewRefundRequest);

export default router;
