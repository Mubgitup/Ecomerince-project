import {
  sequelize,
  Payment,
  RefundRequest,
  Order,
  User,
  ApprovalRequest
} from '../models/index.js';
import { PAYMENT_STATUSES } from '../models/Order.js';
import { sanitizeText } from '../utils/validation.js';
import { recordActivity } from '../services/auditService.js';
import { notifyRole, notifyUser } from '../services/notificationService.js';

export async function listPayments(req, res, next) {
  try {
    const status = sanitizeText(req.query.status || 'all', 40);
    const where = {};
    if (status !== 'all' && PAYMENT_STATUSES.includes(status)) {
      where.status = status;
    }

    const payments = await Payment.findAll({
      where,
      include: [
        { model: Order, as: 'order', attributes: ['id', 'orderTimeMs', 'orderStatus', 'totalCostCents', 'deliveryName'] },
        { model: User, as: 'customer', attributes: ['id', 'fullName', 'email'] },
        { model: User, as: 'verifier', attributes: ['id', 'fullName', 'role'] }
      ],
      order: [['createdAt', 'DESC']]
    });

    const allPayments = await Payment.findAll();
    const summary = {
      paidTotalCents: allPayments.filter((p) => p.status === 'Paid').reduce((s, p) => s + p.amountCents, 0),
      pendingTotalCents: allPayments.filter((p) => p.status === 'Pending').reduce((s, p) => s + p.amountCents, 0),
      failedTotalCents: allPayments.filter((p) => p.status === 'Failed').reduce((s, p) => s + p.amountCents, 0),
      refundedTotalCents: allPayments
        .filter((p) => p.status === 'Refunded' || p.status === 'Partially Refunded')
        .reduce((s, p) => s + p.amountCents, 0)
    };

    return res.json({ payments, summary });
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
    const refunds = await RefundRequest.findAll({
      include: [
        { model: Order, as: 'order', attributes: ['id', 'totalCostCents', 'orderStatus', 'paymentStatus'] },
        { model: User, as: 'customer', attributes: ['id', 'fullName', 'email'] },
        { model: User, as: 'reviewer', attributes: ['id', 'fullName', 'role'] }
      ],
      order: [['createdAt', 'DESC']]
    });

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
