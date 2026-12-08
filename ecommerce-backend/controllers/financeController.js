import {
  sequelize,
  Payment,
  RefundRequest,
  Order,
  User,
  ApprovalRequest
} from '../models/index.js';
import { PAYMENT_STATUSES } from '../models/Order.js';
import { parsePositiveInt, sanitizeText } from '../utils/validation.js';
import { recordActivity } from '../services/auditService.js';
import { notifyRole, notifyUser } from '../services/notificationService.js';

function getDateWindowMs(range) {
  const now = new Date();
  if (range === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return { startMs: start, endMs: Date.now() };
  }
  if (range === '7d') {
    return { startMs: Date.now() - 7 * 24 * 60 * 60 * 1000, endMs: Date.now() };
  }
  if (range === '30d') {
    return { startMs: Date.now() - 30 * 24 * 60 * 60 * 1000, endMs: Date.now() };
  }
  if (range === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    return { startMs: start, endMs: Date.now() };
  }
  return { startMs: null, endMs: null };
}

function inWindow(dateVal, startMs, endMs) {
  if (!startMs || !endMs) return true;
  const ms = new Date(dateVal).getTime();
  return Number.isFinite(ms) && ms >= startMs && ms <= endMs;
}

export async function listPayments(req, res, next) {
  try {
    const status = sanitizeText(req.query.status || 'all', 40);
    const method = sanitizeText(req.query.method || 'all', 60);
    const search = sanitizeText(req.query.search || '', 100).toLowerCase();
    const range = sanitizeText(req.query.range || 'all', 20);
    const page = parsePositiveInt(req.query.page) || 1;
    const limit = Math.min(parsePositiveInt(req.query.limit) || 20, 100);
    const { startMs, endMs } = getDateWindowMs(range);

    const [allPayments, allOrders, allRefunds] = await Promise.all([
      Payment.findAll({
        include: [
          { model: Order, as: 'order', attributes: ['id', 'orderTimeMs', 'orderStatus', 'totalCostCents', 'deliveryName'] },
          { model: User, as: 'customer', attributes: ['id', 'fullName', 'email'] },
          { model: User, as: 'verifier', attributes: ['id', 'fullName', 'role'] }
        ],
        order: [['createdAt', 'DESC']]
      }),
      Order.unscoped().findAll({ attributes: ['id', 'orderTimeMs', 'orderStatus', 'totalCostCents'] }),
      RefundRequest.findAll({ attributes: ['id', 'status', 'amountCents', 'createdAt'] })
    ]);

    const scopedPayments = allPayments.filter((p) => inWindow(p.createdAt, startMs, endMs));
    const scopedOrders = allOrders.filter((o) => o.orderStatus !== 'Cancelled' && (!startMs || (Number(o.orderTimeMs) >= startMs && Number(o.orderTimeMs) <= endMs)));
    const scopedRefunds = allRefunds.filter((r) => r.status === 'Processed' && inWindow(r.createdAt, startMs, endMs));

    const paidTotalCents = scopedPayments.filter((p) => p.status === 'Paid').reduce((s, p) => s + p.amountCents, 0);
    const codCollectedCents = scopedPayments
      .filter((p) => p.status === 'Paid' && String(p.paymentMethod || '').toLowerCase().includes('cash'))
      .reduce((s, p) => s + p.amountCents, 0);
    const codPendingCents = scopedPayments
      .filter((p) => p.status === 'Pending' && String(p.paymentMethod || '').toLowerCase().includes('cash'))
      .reduce((s, p) => s + p.amountCents, 0);
    const processedRefundsCents = scopedRefunds.reduce((s, r) => s + (r.amountCents || 0), 0);
    const totalSalesCents = scopedOrders.reduce((s, o) => s + (o.totalCostCents || 0), 0);

    const summary = {
      totalSalesCents,
      grossRevenueCents: paidTotalCents,
      paidTotalCents,
      pendingTotalCents: scopedPayments.filter((p) => p.status === 'Pending').reduce((s, p) => s + p.amountCents, 0),
      failedTotalCents: scopedPayments.filter((p) => p.status === 'Failed').reduce((s, p) => s + p.amountCents, 0),
      refundedTotalCents: processedRefundsCents || scopedPayments
        .filter((p) => p.status === 'Refunded' || p.status === 'Partially Refunded')
        .reduce((s, p) => s + p.amountCents, 0),
      netRevenueCents: Math.max(0, paidTotalCents - processedRefundsCents),
      codCollectedCents,
      codPendingCents,
      successfulCount: scopedPayments.filter((p) => p.status === 'Paid').length,
      pendingCount: scopedPayments.filter((p) => p.status === 'Pending').length,
      failedCount: scopedPayments.filter((p) => p.status === 'Failed').length
    };

    let filtered = scopedPayments;
    if (status !== 'all' && PAYMENT_STATUSES.includes(status)) {
      filtered = filtered.filter((p) => p.status === status);
    }
    if (method !== 'all') {
      filtered = filtered.filter((p) => String(p.paymentMethod || '').toLowerCase() === method.toLowerCase());
    }
    if (search) {
      filtered = filtered.filter((p) => {
        const orderMatch = p.orderId.toLowerCase().includes(search);
        const nameMatch = (p.customer?.fullName || p.order?.deliveryName || '').toLowerCase().includes(search);
        const emailMatch = (p.customer?.email || '').toLowerCase().includes(search);
        const refMatch = (p.transactionReference || '').toLowerCase().includes(search);
        return orderMatch || nameMatch || emailMatch || refMatch;
      });
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;

    return res.json({
      payments: filtered.slice(offset, offset + limit),
      total,
      page,
      totalPages,
      summary
    });
  } catch (err) {
    return next(err);
  }
}

export async function verifyPayment(req, res, next) {
  try {
    const { status, transactionReference, notes } = req.body;
    if (!['Paid', 'Failed', 'Pending'].includes(status)) {
      return res.status(400).json({ error: 'Payment status must be Pending, Paid, or Failed.' });
    }

    const payment = await Payment.findByPk(req.params.id);
    if (!payment) {
      return res.status(404).json({ error: 'Payment record not found.' });
    }

    const previousStatus = payment.status;
    const cleanRef = sanitizeText(transactionReference || payment.transactionReference || '', 120);
    const cleanNotes = sanitizeText(notes || '', 500);

    await sequelize.transaction(async (transaction) => {
      payment.status = status;
      payment.transactionReference = cleanRef || null;
      payment.notes = cleanNotes || payment.notes;
      if (status === 'Paid') {
        payment.verifiedBy = req.user.id;
        payment.verifiedAt = new Date();
      }
      await payment.save({ transaction });

      await Order.update(
        {
          paymentStatus: status,
          paymentReference: cleanRef || null
        },
        { where: { id: payment.orderId }, transaction }
      );
    });

    if (payment.userId && status !== previousStatus) {
      await notifyUser({
        userId: payment.userId,
        type: 'PAYMENT_UPDATE',
        title: `Payment ${status}`,
        message: `Payment for order #${payment.orderId.slice(0, 8)} was marked ${status}.`,
        link: '/orders'
      });
    }

    await recordActivity({
      user: req.user,
      action: 'PAYMENT_VERIFIED',
      entityType: 'Payment',
      entityId: payment.id,
      previousValues: { status: previousStatus },
      newValues: { status, transactionReference: cleanRef },
      reason: cleanNotes
    });

    return res.json(payment);
  } catch (err) {
    return next(err);
  }
}

export async function listRefundRequests(req, res, next) {
  try {
    const status = sanitizeText(req.query.status || 'all', 40);
    const search = sanitizeText(req.query.search || '', 100).toLowerCase();

    let refunds = await RefundRequest.findAll({
      include: [
        { model: Order, as: 'order', attributes: ['id', 'totalCostCents', 'orderStatus', 'paymentStatus'] },
        { model: User, as: 'customer', attributes: ['id', 'fullName', 'email'] },
        { model: User, as: 'reviewer', attributes: ['id', 'fullName', 'role'] }
      ],
      order: [['createdAt', 'DESC']]
    });

    if (status !== 'all') {
      refunds = refunds.filter((r) => r.status === status);
    }
    if (search) {
      refunds = refunds.filter((r) =>
        r.orderId.toLowerCase().includes(search) ||
        (r.customer?.fullName || '').toLowerCase().includes(search) ||
        (r.customer?.email || '').toLowerCase().includes(search) ||
        (r.reason || '').toLowerCase().includes(search)
      );
    }

    return res.json({ refunds });
  } catch (err) {
    return next(err);
  }
}

export async function reviewRefundRequest(req, res, next) {
  try {
    const { decision, reviewNotes } = req.body;
    if (!['Approved', 'Rejected', 'Processed'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be Approved, Rejected, or Processed.' });
    }

    const refund = await RefundRequest.findByPk(req.params.id);
    if (!refund) {
      return res.status(404).json({ error: 'Refund request not found.' });
    }

    const previousStatus = refund.status;
    const cleanNotes = sanitizeText(reviewNotes || '', 500);

    // Large refunds (>= $100) require Manager or Owner approval if initiated by finance_staff
    if (
      decision === 'Processed' &&
      refund.amountCents >= 10000 &&
      req.userRole === 'finance_staff' &&
      refund.status !== 'Approved'
    ) {
      await ApprovalRequest.findOrCreate({
        where: { entityType: 'RefundRequest', entityId: refund.id, status: 'Pending' },
        defaults: {
          requestType: 'Refund',
          entityType: 'RefundRequest',
          entityId: refund.id,
          requestedBy: req.user.id,
          requiredLevel: 2,
          status: 'Pending',
          payload: { orderId: refund.orderId, amountCents: refund.amountCents },
          reason: cleanNotes || refund.reason
        }
      });

      await notifyRole({
        roleTarget: 'general_manager',
        type: 'REFUND_APPROVAL',
        title: 'Large Refund Approval Needed',
        message: `Refund request for $${(refund.amountCents / 100).toFixed(2)} awaits approval.`,
        link: '/admin/approvals'
      });

      return res.status(202).json({
        pendingApproval: true,
        message: 'Refunds of $100 or more require General Manager or Owner approval first.'
      });
    }

    await sequelize.transaction(async (transaction) => {
      refund.status = decision;
      refund.reviewedBy = req.user.id;
      refund.reviewedAt = new Date();
      refund.reviewNotes = cleanNotes || null;
      await refund.save({ transaction });

      if (decision === 'Processed') {
        const order = await Order.findByPk(refund.orderId, { transaction });
        const nextPayStatus = order && refund.amountCents < order.totalCostCents
          ? 'Partially Refunded'
          : 'Refunded';

        if (refund.paymentId) {
          await Payment.update(
            { status: nextPayStatus },
            { where: { id: refund.paymentId }, transaction }
          );
        }
        if (order) {
          order.paymentStatus = nextPayStatus;
          await order.save({ transaction });
        }
      }
    });

    await notifyUser({
      userId: refund.userId,
      type: 'REFUND_UPDATE',
      title: `${refund.requestType} Request ${decision}`,
      message: `Your ${refund.requestType.toLowerCase()} request for order #${refund.orderId.slice(0, 8)} is now ${decision}.`,
      link: '/orders'
    });

    await recordActivity({
      user: req.user,
      action: `REFUND_${decision.toUpperCase()}`,
      entityType: 'RefundRequest',
      entityId: refund.id,
      previousValues: { status: previousStatus },
      newValues: { status: decision },
      reason: cleanNotes
    });

    return res.json(refund);
  } catch (err) {
    return next(err);
  }
}
