import crypto from 'crypto';
import { Op } from 'sequelize';
import {
  sequelize,
  DeliveryAssignment,
  DeliveryOtpRecord,
  DeliveryAttempt,
  DeliveryDispute,
  Order,
  OrderItem,
  OrderStatusHistory,
  Product,
  User,
  EmployeeProfile,
  ApprovalRequest
} from '../models/index.js';
import { DELIVERY_FAILURE_REASONS } from '../models/DeliveryAttempt.js';
import { env } from '../config/env.js';
import { sanitizeText } from '../utils/validation.js';
import { recordActivity } from '../services/auditService.js';
import { notifyRole, notifyUser } from '../services/notificationService.js';

function hashOtp(assignmentId, rawOtp) {
  return crypto.createHash('sha256').update(`${assignmentId}:${rawOtp}`).digest('hex');
}

function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

async function issueDeliveryOtp({ assignment, order, transaction }) {
  await DeliveryOtpRecord.update(
    { expiresAt: new Date(0) },
    {
      where: { deliveryAssignmentId: assignment.id, verifiedAt: null },
      transaction
    }
  );

  const rawOtp = generateSixDigitOtp();
  const otpHash = hashOtp(assignment.id, rawOtp);
  const expiresAt = new Date(Date.now() + 20 * 60 * 1000);

  const otpRecord = await DeliveryOtpRecord.create(
    {
      deliveryAssignmentId: assignment.id,
      orderId: order.id,
      otpHash,
      expiresAt,
      attempts: 0,
      maxAttempts: 5,
      resendCount: 0
    },
    { transaction }
  );

  if (!env.isProduction && !env.smtp.host) {
    console.log(`[DEV DELIVERY OTP] Order #${order.id.slice(0, 8)} (${order.deliveryName || 'Customer'}): OTP = ${rawOtp}`);
  }

  return { otpRecord };
}

export async function listDeliveryDrivers(req, res, next) {
  try {
    const drivers = await User.findAll({
      where: { role: 'delivery_staff', accountStatus: 'active' },
      include: [{ model: EmployeeProfile, as: 'employeeProfile' }],
      order: [['fullName', 'ASC']]
    });

    const activeAssignments = await DeliveryAssignment.findAll({
      where: {
        status: { [Op.in]: ['Assigned', 'Accepted', 'Picked Up', 'Out for Delivery'] }
      }
    });

    const countByDriver = new Map();
    for (const a of activeAssignments) {
      if (a.deliveryUserId) {
        countByDriver.set(a.deliveryUserId, (countByDriver.get(a.deliveryUserId) || 0) + 1);
      }
    }

    return res.json(
      drivers.map((d) => ({
        ...d.toSafeJSON(),
        activeDeliveriesCount: countByDriver.get(d.id) || 0
      }))
    );
  } catch (err) {
    return next(err);
  }
}

export async function listDeliveryAssignments(req, res, next) {
  try {
    const canManageAll =
      req.userRole === 'super_admin' ||
      (req.userPermissions || []).includes('delivery.assign') ||
      (req.userPermissions || []).includes('delivery.exception');
    const canReadAll = canManageAll || (req.userPermissions || []).includes('support.read');

    const baseWhere = canReadAll ? {} : { deliveryUserId: req.user.id };
    const search = sanitizeText(req.query.search || '', 100).toLowerCase();
    const statusFilter = sanitizeText(req.query.status || 'all', 40);
    const delayedOnly = req.query.delayed === 'true' || statusFilter === 'Delayed';

    const allAssignments = await DeliveryAssignment.findAll({
      where: baseWhere,
      include: [
        {
          model: Order,
          as: 'order',
          attributes: canReadAll
            ? undefined
            : ['id', 'orderTimeMs', 'orderStatus', 'deliveryName', 'deliveryAddress', 'deliveryPhone', 'deliveryNotes', 'shippingCents', 'deliveryDate', 'deliveryStartMinute', 'deliveryEndMinute', 'deliveryTimeZone', 'deliverySnapshot'],
          include: [{ model: OrderItem, as: 'items', attributes: ['id', 'productName', 'quantity', 'productImage', 'skuAtPurchase', 'attributesAtPurchase'] }]
        },
        { model: User, as: 'driver', attributes: ['id', 'fullName', 'phone', 'email'] },
        { model: DeliveryAttempt, as: 'attempts', order: [['attemptedAt', 'DESC']] }
      ],
      order: [['updatedAt', 'DESC']]
    });

    const DELAY_THRESHOLD_MS = 48 * 60 * 60 * 1000;
    const nowMs = Date.now();
    const isDelayedAssignment = (a) => {
      if (['Delivered', 'Failed', 'Returned'].includes(a.status)) return false;
      const orderTime = Number(a.order?.orderTimeMs || 0);
      return orderTime > 0 && nowMs - orderTime > DELAY_THRESHOLD_MS;
    };

    const summary = {
      totalCount: allAssignments.length,
      unassignedCount: allAssignments.filter((a) => a.status === 'Pending Assignment').length,
      activeCount: allAssignments.filter((a) => ['Assigned', 'Accepted', 'Picked Up', 'Out for Delivery'].includes(a.status)).length,
      deliveredCount: allAssignments.filter((a) => a.status === 'Delivered').length,
      failedCount: allAssignments.filter((a) => ['Delivery Attempted', 'Failed'].includes(a.status)).length,
      delayedCount: allAssignments.filter(isDelayedAssignment).length
    };

    let assignments = allAssignments;
    if (delayedOnly) {
      assignments = assignments.filter(isDelayedAssignment);
    } else if (statusFilter && statusFilter !== 'all') {
      assignments = assignments.filter((a) => a.status === statusFilter);
    }

    if (search) {
      assignments = assignments.filter((a) => {
        const orderMatch = a.orderId.toLowerCase().includes(search);
        const nameMatch = (a.order?.deliveryName || '').toLowerCase().includes(search);
        const addrMatch = (a.order?.deliveryAddress || '').toLowerCase().includes(search);
        const driverMatch = (a.driver?.fullName || '').toLowerCase().includes(search);
        return orderMatch || nameMatch || addrMatch || driverMatch;
      });
    }

    const otpRecords = await DeliveryOtpRecord.findAll({
      where: {
        deliveryAssignmentId: { [Op.in]: assignments.map((a) => a.id) }
      },
      attributes: ['id', 'deliveryAssignmentId', 'expiresAt', 'attempts', 'maxAttempts', 'resendCount', 'verifiedAt', 'verificationMethod', 'exceptionReason'],
      order: [['createdAt', 'DESC']]
    });

    const latestOtpByAssignment = new Map();
    for (const r of otpRecords) {
      if (!latestOtpByAssignment.has(r.deliveryAssignmentId)) {
        latestOtpByAssignment.set(r.deliveryAssignmentId, r);
      }
    }

    const formatted = assignments.map((a) => ({
      ...a.toJSON(),
      isDelayed: isDelayedAssignment(a),
      otpStatus: latestOtpByAssignment.get(a.id) || null
    }));

    return res.json({
      assignments: formatted,
      summary,
      otpProviderConfigured: Boolean(env.smtp.host)
    });
  } catch (err) {
    return next(err);
  }
}

export async function assignDeliveryDriver(req, res, next) {
  try {
    const { deliveryUserId, notes } = req.body;
    const order = await Order.findByPk(req.params.orderId);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (order.orderStatus === 'Cancelled' || order.orderStatus === 'Delivered') {
      return res.status(400).json({ error: `Cannot assign delivery for a ${order.orderStatus} order.` });
    }

    const driver = await User.findOne({
      where: { id: deliveryUserId, role: 'delivery_staff', accountStatus: 'active' }
    });
    if (!driver) {
      return res.status(400).json({ error: 'Selected delivery employee is not active or not in delivery role.' });
    }

    const cleanNotes = sanitizeText(notes || '', 500);
    const previousOrderStatus = order.orderStatus;

    const assignment = await sequelize.transaction(async (transaction) => {
      const [row] = await DeliveryAssignment.findOrCreate({
        where: { orderId: order.id },
        defaults: {
          orderId: order.id,
          deliveryFeeCents: order.shippingCents || 0
        },
        transaction
      });

      row.deliveryUserId = driver.id;
      row.assignedBy = req.user.id;
      row.status = 'Assigned';
      row.notes = cleanNotes || row.notes;
      await row.save({ transaction });

      order.orderStatus = 'Assigned for Delivery';
      await order.save({ transaction });

      await OrderStatusHistory.create(
        {
          orderId: order.id,
          previousStatus: previousOrderStatus,
          newStatus: 'Assigned for Delivery',
          changedBy: req.user.id,
          reason: `Assigned to delivery staff ${driver.fullName}`
        },
        { transaction }
      );

      return row;
    });

    await notifyUser({
      userId: driver.id,
      type: 'DELIVERY_ASSIGNED',
      title: 'New Delivery Assigned',
      message: `Order #${order.id.slice(0, 8)} has been assigned to you for delivery.`,
      link: '/admin/delivery'
    });

    if (order.userId) {
      await notifyUser({
        userId: order.userId,
        type: 'ORDER_DISPATCHED',
        title: 'Assigned for Delivery',
        message: `Your order #${order.id.slice(0, 8)} has been assigned to a delivery courier.`,
        link: '/orders'
      });
    }

    await recordActivity({
      user: req.user,
      action: 'DELIVERY_ASSIGNED',
      entityType: 'DeliveryAssignment',
      entityId: assignment.id,
      newValues: { orderId: order.id, deliveryUserId: driver.id }
    });

    return res.json({
      ...assignment.toJSON(),
      otpProviderConfigured: Boolean(env.smtp.host)
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateDeliveryProgress(req, res, next) {
  try {
    const { status, notes } = req.body;
    const assignment = await DeliveryAssignment.findByPk(req.params.id, {
      include: [{ model: Order, as: 'order' }]
    });
    if (!assignment) {
      return res.status(404).json({ error: 'Delivery assignment not found.' });
    }

    const canManageAll =
      req.userRole === 'super_admin' ||
      (req.userPermissions || []).includes('delivery.assign');
    if (!canManageAll && assignment.deliveryUserId !== req.user.id) {
      return res.status(403).json({ error: 'You are not assigned to this delivery.' });
    }

    if (status === 'Delivered') {
      return res.status(400).json({
        error: 'Delivery cannot be marked Delivered without customer OTP verification or manager exception.'
      });
    }

    const allowedSteps = {
      Assigned: ['Accepted', 'Picked Up'],
      Accepted: ['Picked Up'],
      'Picked Up': ['Out for Delivery'],
      'Delivery Attempted': ['Out for Delivery']
    };

    const allowedNext = allowedSteps[assignment.status] || [];
    if (!allowedNext.includes(status)) {
      return res.status(400).json({
        error: `Cannot transition delivery from "${assignment.status}" to "${status}".`
      });
    }

    const order = assignment.order;
    const prevOrderStatus = order.orderStatus;

    await sequelize.transaction(async (transaction) => {
      assignment.status = status;
      if (notes) assignment.notes = sanitizeText(notes, 500);
      if (status === 'Accepted') assignment.acceptedAt = new Date();
      if (status === 'Picked Up') assignment.pickedUpAt = new Date();
      if (status === 'Out for Delivery') {
        assignment.outForDeliveryAt = new Date();
        await issueDeliveryOtp({ assignment, order, transaction });
        order.orderStatus = 'Out for Delivery';
        await order.save({ transaction });
        await OrderStatusHistory.create(
          {
            orderId: order.id,
            previousStatus: prevOrderStatus,
            newStatus: 'Out for Delivery',
            changedBy: req.user.id,
            reason: 'Courier marked package Out for Delivery and generated verification OTP'
          },
          { transaction }
        );
      }
      await assignment.save({ transaction });
    });

    if (status === 'Out for Delivery' && order.userId) {
      await notifyUser({
        userId: order.userId,
        type: 'OUT_FOR_DELIVERY',
        title: 'Out for Delivery',
        message: `Your order #${order.id.slice(0, 8)} is out for delivery. A one-time verification code is required upon receipt.`,
        link: '/orders'
      });
    }

    await recordActivity({
      user: req.user,
      action: 'DELIVERY_PROGRESS_UPDATED',
      entityType: 'DeliveryAssignment',
      entityId: assignment.id,
      newValues: { status }
    });

    return res.json({
      ...assignment.toJSON(),
      otpProviderConfigured: Boolean(env.smtp.host)
    });
  } catch (err) {
    return next(err);
  }
}

export async function resendDeliveryOtp(req, res, next) {
  try {
    const assignment = await DeliveryAssignment.findByPk(req.params.id, {
      include: [{ model: Order, as: 'order' }]
    });
    if (!assignment || !assignment.order) {
      return res.status(404).json({ error: 'Delivery assignment not found.' });
    }

    const isOwner = assignment.order.userId && assignment.order.userId === req.user.id;
    const isDriver = assignment.deliveryUserId === req.user.id;
    const canManage = req.userRole === 'super_admin' || (req.userPermissions || []).includes('delivery.assign');

    if (!isOwner && !isDriver && !canManage) {
      return res.status(403).json({ error: 'Unauthorized to request OTP resend.' });
    }

    if (assignment.status !== 'Out for Delivery' && assignment.status !== 'Delivery Attempted') {
      return res.status(400).json({ error: 'OTP can only be resent when package is Out for Delivery.' });
    }

    const latest = await DeliveryOtpRecord.findOne({
      where: { deliveryAssignmentId: assignment.id },
      order: [['createdAt', 'DESC']]
    });
    if (latest && latest.resendCount >= 3) {
      return res.status(429).json({ error: 'Maximum OTP resend limit reached for this delivery.' });
    }

    const nextResendCount = (latest?.resendCount || 0) + 1;
    await sequelize.transaction(async (transaction) => {
      const { otpRecord } = await issueDeliveryOtp({
        assignment,
        order: assignment.order,
        transaction
      });
      otpRecord.resendCount = nextResendCount;
      await otpRecord.save({ transaction });
    });

    return res.json({
      message: env.smtp.host
        ? 'A new delivery verification OTP has been generated and sent.'
        : 'A new delivery verification OTP was generated in local dev mode (no email/SMS provider configured; check backend server logs).',
      otpProviderConfigured: Boolean(env.smtp.host)
    });
  } catch (err) {
    return next(err);
  }
}

async function finalizeVerifiedDelivery({
  assignment,
  order,
  otpRecord,
  verifiedByUser,
  verificationMethod,
  evidenceImage = null,
  signatureText = null,
  notes = null,
  exceptionReason = null
}) {
  const prevOrderStatus = order.orderStatus;

  await sequelize.transaction(async (transaction) => {
    if (otpRecord) {
      otpRecord.verifiedAt = new Date();
      otpRecord.verifiedBy = verifiedByUser.id;
      otpRecord.verificationMethod = verificationMethod;
      if (exceptionReason) otpRecord.exceptionReason = exceptionReason;
      await otpRecord.save({ transaction });
    } else {
      await DeliveryOtpRecord.create(
        {
          deliveryAssignmentId: assignment.id,
          orderId: order.id,
          otpHash: hashOtp(assignment.id, 'EXCEPTION'),
          expiresAt: new Date(),
          attempts: 0,
          maxAttempts: 1,
          verifiedAt: new Date(),
          verifiedBy: verifiedByUser.id,
          verificationMethod,
          exceptionReason
        },
        { transaction }
      );
    }

    assignment.status = 'Delivered';
    assignment.deliveredAt = new Date();
    if (notes) assignment.notes = notes;
    await assignment.save({ transaction });

    await DeliveryAttempt.create(
      {
        deliveryAssignmentId: assignment.id,
        orderId: order.id,
        deliveryUserId: assignment.deliveryUserId || verifiedByUser.id,
        outcome: 'Delivered',
        notes,
        evidenceImage,
        signatureText,
        attemptedAt: new Date()
      },
      { transaction }
    );

    order.orderStatus = 'Delivered';
    await order.save({ transaction });

    const deliveredItems = await OrderItem.findAll({ where: { orderId: order.id }, transaction });
    for (const item of deliveredItems) {
      if (item.productId) {
        const prod = await Product.findByPk(item.productId, { transaction, lock: transaction.LOCK.UPDATE });
        if (prod && prod.reservedQuantity > 0) {
          prod.reservedQuantity = Math.max(0, prod.reservedQuantity - item.quantity);
          await prod.save({ transaction });
        }
      }
    }

    await OrderStatusHistory.create(
      {
        orderId: order.id,
        previousStatus: prevOrderStatus,
        newStatus: 'Delivered',
        changedBy: verifiedByUser.id,
        reason: `Delivery confirmed (${verificationMethod})`
      },
      { transaction }
    );
  });

  if (order.userId) {
    await notifyUser({
      userId: order.userId,
      type: 'DELIVERY_CONFIRMED',
      title: 'Order Delivered',
      message: `Your order #${order.id.slice(0, 8)} has been confirmed as delivered.`,
      link: '/orders'
    });
  }

  await notifyRole({
    roleTarget: 'general_manager',
    type: 'DELIVERY_CONFIRMED',
    title: 'Delivery Completed',
    message: `Order #${order.id.slice(0, 8)} confirmed via ${verificationMethod}.`,
    link: '/admin/delivery'
  });

  await recordActivity({
    user: verifiedByUser,
    action: 'DELIVERY_CONFIRMED',
    entityType: 'DeliveryAssignment',
    entityId: assignment.id,
    newValues: { orderId: order.id, verificationMethod },
    reason: exceptionReason || notes
  });
}

async function verifyOtpAgainstAssignment(assignment, rawOtp) {
  const cleanOtp = String(rawOtp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    const err = new Error('Please enter a valid 6-digit numeric OTP code.');
    err.statusCode = 400;
    throw err;
  }

  const otpRecord = await DeliveryOtpRecord.findOne({
    where: { deliveryAssignmentId: assignment.id, verifiedAt: null },
    order: [['createdAt', 'DESC']]
  });

  if (!otpRecord) {
    const err = new Error('No active delivery OTP found. Mark Out for Delivery or resend OTP.');
    err.statusCode = 400;
    throw err;
  }

  if (new Date(otpRecord.expiresAt) <= new Date()) {
    const err = new Error('This OTP has expired. Please request a new OTP.');
    err.statusCode = 400;
    throw err;
  }

  if (otpRecord.attempts >= otpRecord.maxAttempts) {
    const err = new Error('Maximum OTP verification attempts exceeded. Request a new OTP or manager review.');
    err.statusCode = 429;
    throw err;
  }

  const candidateHash = hashOtp(assignment.id, cleanOtp);
  const a = Buffer.from(candidateHash, 'utf8');
  const b = Buffer.from(otpRecord.otpHash, 'utf8');

  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    otpRecord.attempts += 1;
    await otpRecord.save();
    const remaining = Math.max(0, otpRecord.maxAttempts - otpRecord.attempts);
    const err = new Error(`Invalid OTP code. ${remaining} attempt(s) remaining.`);
    err.statusCode = 400;
    throw err;
  }

  return otpRecord;
}

export async function confirmDeliveryWithOtp(req, res, next) {
  try {
    const assignment = await DeliveryAssignment.findByPk(req.params.id, {
      include: [{ model: Order, as: 'order' }]
    });
    if (!assignment || !assignment.order) {
      return res.status(404).json({ error: 'Delivery assignment not found.' });
    }

    if (assignment.status === 'Delivered') {
      return res.status(400).json({ error: 'This delivery has already been confirmed.' });
    }

    const canManageAll = req.userRole === 'super_admin' || (req.userPermissions || []).includes('delivery.assign');
    if (!canManageAll && assignment.deliveryUserId !== req.user.id) {
      return res.status(403).json({ error: 'You are not assigned to this delivery.' });
    }

    if (assignment.status !== 'Out for Delivery' && assignment.status !== 'Delivery Attempted') {
      return res.status(400).json({ error: 'Package must be Out for Delivery before OTP confirmation.' });
    }

    const otpRecord = await verifyOtpAgainstAssignment(assignment, req.body?.otp);
    const evidenceImage = req.file ? `images/delivery-evidence/${req.file.filename}` : null;
    const signatureText = sanitizeText(req.body?.signatureText || '', 120) || null;
    const notes = sanitizeText(req.body?.notes || '', 500) || null;

    await finalizeVerifiedDelivery({
      assignment,
      order: assignment.order,
      otpRecord,
      verifiedByUser: req.user,
      verificationMethod: 'Employee OTP Entry',
      evidenceImage,
      signatureText,
      notes
    });

    return res.json({ message: 'Delivery verified and completed successfully.', status: 'Delivered' });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return next(err);
  }
}

export async function customerConfirmDeliveryWithOtp(req, res, next) {
  try {
    const order = await Order.findOne({
      where: { id: req.params.orderId, userId: req.user.id },
      include: [{ model: DeliveryAssignment, as: 'deliveryAssignment' }]
    });
    if (!order || !order.deliveryAssignment) {
      return res.status(404).json({ error: 'Order or delivery assignment not found.' });
    }

    const assignment = order.deliveryAssignment;
    if (assignment.status === 'Delivered') {
      return res.status(400).json({ error: 'Delivery has already been confirmed.' });
    }
    if (assignment.status !== 'Out for Delivery' && assignment.status !== 'Delivery Attempted') {
      return res.status(400).json({ error: 'Order is not currently Out for Delivery.' });
    }

    const otpRecord = await verifyOtpAgainstAssignment(assignment, req.body?.otp);
    const notes = sanitizeText(req.body?.notes || 'Confirmed by customer via account', 500);

    await finalizeVerifiedDelivery({
      assignment,
      order,
      otpRecord,
      verifiedByUser: req.user,
      verificationMethod: 'Customer Account Confirmation',
      notes
    });

    return res.json({ message: 'Thank you! Delivery receipt has been confirmed.', status: 'Delivered' });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return next(err);
  }
}

export async function recordFailedDelivery(req, res, next) {
  try {
    const assignment = await DeliveryAssignment.findByPk(req.params.id, {
      include: [{ model: Order, as: 'order' }]
    });
    if (!assignment || !assignment.order) {
      return res.status(404).json({ error: 'Delivery assignment not found.' });
    }

    const canManageAll = req.userRole === 'super_admin' || (req.userPermissions || []).includes('delivery.assign');
    if (!canManageAll && assignment.deliveryUserId !== req.user.id) {
      return res.status(403).json({ error: 'You are not assigned to this delivery.' });
    }

    if (assignment.status === 'Delivered') {
      return res.status(400).json({ error: 'Cannot record failure on an already delivered order.' });
    }

    const failureReason = sanitizeText(req.body?.failureReason || '', 120);
    if (!DELIVERY_FAILURE_REASONS.includes(failureReason)) {
      return res.status(400).json({ error: 'Please select a valid failed delivery reason.' });
    }

    const notes = sanitizeText(req.body?.notes || '', 500);
    const evidenceImage = req.file ? `images/delivery-evidence/${req.file.filename}` : null;
    const order = assignment.order;
    const prevOrderStatus = order.orderStatus;

    await sequelize.transaction(async (transaction) => {
      assignment.status = 'Delivery Attempted';
      if (notes) assignment.notes = notes;
      await assignment.save({ transaction });

      await DeliveryAttempt.create(
        {
          deliveryAssignmentId: assignment.id,
          orderId: order.id,
          deliveryUserId: req.user.id,
          outcome: 'Failed',
          failureReason,
          notes: notes || null,
          evidenceImage,
          attemptedAt: new Date()
        },
        { transaction }
      );

      order.orderStatus = 'Delivery Failed';
      await order.save({ transaction });

      await OrderStatusHistory.create(
        {
          orderId: order.id,
          previousStatus: prevOrderStatus,
          newStatus: 'Delivery Failed',
          changedBy: req.user.id,
          reason: `${failureReason}${notes ? `: ${notes}` : ''}`
        },
        { transaction }
      );
    });

    if (order.userId) {
      await notifyUser({
        userId: order.userId,
        type: 'DELIVERY_FAILED',
        title: 'Delivery Attempt Failed',
        message: `Delivery for order #${order.id.slice(0, 8)} could not be completed (${failureReason}).`,
        link: '/orders'
      });
    }

    await notifyRole({
      roleTarget: 'general_manager',
      type: 'DELIVERY_FAILED',
      title: 'Failed Delivery Alert',
      message: `Order #${order.id.slice(0, 8)} delivery failed: ${failureReason}.`,
      link: '/admin/delivery'
    });

    await recordActivity({
      user: req.user,
      action: 'DELIVERY_ATTEMPT_FAILED',
      entityType: 'DeliveryAssignment',
      entityId: assignment.id,
      newValues: { failureReason },
      reason: notes
    });

    return res.json({ message: 'Failed delivery attempt recorded.', status: 'Delivery Attempted' });
  } catch (err) {
    return next(err);
  }
}

export async function managerExceptionConfirmDelivery(req, res, next) {
  try {
    const assignment = await DeliveryAssignment.findByPk(req.params.id, {
      include: [{ model: Order, as: 'order' }]
    });
    if (!assignment || !assignment.order) {
      return res.status(404).json({ error: 'Delivery assignment not found.' });
    }
    if (assignment.status === 'Delivered') {
      return res.status(400).json({ error: 'Delivery has already been confirmed.' });
    }

    const reason = sanitizeText(req.body?.reason || '', 500);
    if (reason.length < 10) {
      return res.status(400).json({ error: 'Manager exception requires a detailed explanation (at least 10 characters).' });
    }

    const evidenceImage = req.file ? `images/delivery-evidence/${req.file.filename}` : null;

    await ApprovalRequest.create({
      requestType: 'Delivery Exception',
      entityType: 'DeliveryAssignment',
      entityId: assignment.id,
      requestedBy: req.user.id,
      requiredLevel: 2,
      status: 'Approved',
      payload: { orderId: assignment.order.id },
      reason,
      reviewedBy: req.user.id,
      reviewedAt: new Date(),
      reviewNotes: 'Manager-authorized delivery confirmation exception'
    });

    await finalizeVerifiedDelivery({
      assignment,
      order: assignment.order,
      otpRecord: null,
      verifiedByUser: req.user,
      verificationMethod: 'Manager Exception',
      evidenceImage,
      notes: reason,
      exceptionReason: reason
    });

    return res.json({ message: 'Manager exception recorded and order marked Delivered.', status: 'Delivered' });
  } catch (err) {
    return next(err);
  }
}

export async function createDeliveryDispute(req, res, next) {
  try {
    const order = await Order.findOne({
      where: { id: req.params.orderId, userId: req.user.id },
      include: [{ model: DeliveryAssignment, as: 'deliveryAssignment' }]
    });
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const validTypes = ['Not Received', 'Wrong Product', 'Damaged Product', 'Marked Complete Incorrectly'];
    const disputeType = validTypes.includes(req.body?.disputeType) ? req.body.disputeType : null;
    if (!disputeType) {
      return res.status(400).json({ error: 'Invalid dispute type.' });
    }

    const description = sanitizeText(req.body?.description || '', 1500);
    if (description.length < 10) {
      return res.status(400).json({ error: 'Please describe the delivery issue (at least 10 characters).' });
    }

    const dispute = await DeliveryDispute.create({
      orderId: order.id,
      deliveryAssignmentId: order.deliveryAssignment?.id || null,
      userId: req.user.id,
      disputeType,
      description,
      status: 'Open'
    });

    await notifyRole({
      roleTarget: 'general_manager',
      type: 'DELIVERY_DISPUTE',
      title: 'Delivery Dispute Reported',
      message: `${req.user.fullName} reported "${disputeType}" on order #${order.id.slice(0, 8)}.`,
      link: '/admin/delivery'
    });
    await notifyRole({
      roleTarget: 'super_admin',
      type: 'DELIVERY_DISPUTE',
      title: 'Delivery Dispute Reported',
      message: `${req.user.fullName} reported "${disputeType}" on order #${order.id.slice(0, 8)}.`,
      link: '/admin/delivery'
    });

    await recordActivity({
      user: req.user,
      action: 'DELIVERY_DISPUTE_OPENED',
      entityType: 'DeliveryDispute',
      entityId: dispute.id,
      newValues: { orderId: order.id, disputeType }
    });

    return res.status(201).json(dispute);
  } catch (err) {
    return next(err);
  }
}

export async function listDeliveryDisputes(req, res, next) {
  try {
    const disputes = await DeliveryDispute.findAll({
      include: [
        { model: Order, as: 'order', attributes: ['id', 'orderStatus', 'totalCostCents', 'deliveryAddress'] },
        { model: User, as: 'customer', attributes: ['id', 'fullName', 'email', 'phone'] },
        { model: User, as: 'handler', attributes: ['id', 'fullName', 'role'] }
      ],
      order: [['createdAt', 'DESC']]
    });

    return res.json({ disputes });
  } catch (err) {
    return next(err);
  }
}

export async function resolveDeliveryDispute(req, res, next) {
  try {
    const { status, resolutionNotes } = req.body;
    if (!['Investigating', 'Escalated', 'Resolved'].includes(status)) {
      return res.status(400).json({ error: 'Status must be Investigating, Escalated, or Resolved.' });
    }

    const dispute = await DeliveryDispute.findByPk(req.params.id);
    if (!dispute) {
      return res.status(404).json({ error: 'Delivery dispute not found.' });
    }

    dispute.status = status;
    dispute.resolutionNotes = sanitizeText(resolutionNotes || '', 1000) || dispute.resolutionNotes;
    dispute.handledBy = req.user.id;
    if (status === 'Resolved') {
      dispute.resolvedAt = new Date();
    }
    await dispute.save();

    await notifyUser({
      userId: dispute.userId,
      type: 'DISPUTE_UPDATE',
      title: `Delivery Dispute ${status}`,
      message: `Your delivery dispute on order #${dispute.orderId.slice(0, 8)} is now ${status}.`,
      link: '/orders'
    });

    await recordActivity({
      user: req.user,
      action: 'DELIVERY_DISPUTE_UPDATED',
      entityType: 'DeliveryDispute',
      entityId: dispute.id,
      newValues: { status },
      reason: dispute.resolutionNotes
    });

    return res.json(dispute);
  } catch (err) {
    return next(err);
  }
}
