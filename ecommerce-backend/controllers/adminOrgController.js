import bcrypt from 'bcryptjs';
import { Op } from 'sequelize';
import {
  sequelize,
  User,
  Role,
  Permission,
  RolePermission,
  EmployeeProfile,
  Product,
  Order,
  OrderItem,
  Payment,
  RefundRequest,
  DeliveryAssignment,
  DeliveryDispute,
  SupportTicket,
  ApprovalRequest,
  PriceChangeRequest,
  ActivityLog,
  BusinessSetting,
  Expense
} from '../models/index.js';
import { isStaffRole, normalizeRoleSlug, ROLE_LEVELS } from '../config/rbac.js';
import { resolveRoleId } from '../services/rbacService.js';
import { recordActivity } from '../services/auditService.js';
import { notifyUser } from '../services/notificationService.js';
import {
  isValidEmail,
  isValidUsername,
  parsePositiveInt,
  sanitizeText,
  validatePasswordStrength
} from '../utils/validation.js';

function getDateRange(query) {
  const range = sanitizeText(query.range || 'all', 20);
  const now = new Date();
  let startMs = null;
  let endMs = null;

  if (range === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    startMs = start.getTime();
    endMs = now.getTime();
  } else if (range === '7d') {
    startMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    endMs = now.getTime();
  } else if (range === '30d') {
    startMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;
    endMs = now.getTime();
  } else if (range === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    startMs = start.getTime();
    endMs = now.getTime();
  } else if (range === 'custom' && query.startDate) {
    const parsedStart = Date.parse(query.startDate);
    if (!Number.isNaN(parsedStart)) startMs = parsedStart;
    if (query.endDate) {
      const parsedEnd = Date.parse(query.endDate);
      if (!Number.isNaN(parsedEnd)) {
        endMs = parsedEnd + 24 * 60 * 60 * 1000 - 1;
      }
    }
  }

  return { range, startMs, endMs };
}

function inRangeMs(timeMs, startMs, endMs) {
  const t = Number(timeMs);
  if (startMs !== null && t < startMs) return false;
  if (endMs !== null && t > endMs) return false;
  return true;
}

function validateBusinessSettingValue(settingKey, value) {
  if (settingKey === 'approval_policies') {
    const priceChangeThresholdPercent = Number(value.priceChangeThresholdPercent ?? 10);
    const refundApprovalThresholdCents = Number(value.refundApprovalThresholdCents ?? 10000);
    const expenseApprovalThresholdCents = Number(value.expenseApprovalThresholdCents ?? 50000);
    if (!Number.isFinite(priceChangeThresholdPercent) || priceChangeThresholdPercent < 0 || priceChangeThresholdPercent > 100) {
      throw Object.assign(new Error('Price change approval limit must be between 0 and 100 percent.'), { statusCode: 400 });
    }
    if (!Number.isSafeInteger(refundApprovalThresholdCents) || refundApprovalThresholdCents < 0) {
      throw Object.assign(new Error('Refund approval threshold must be a non-negative integer amount in cents.'), { statusCode: 400 });
    }
    if (!Number.isSafeInteger(expenseApprovalThresholdCents) || expenseApprovalThresholdCents < 0) {
      throw Object.assign(new Error('Expense approval threshold must be a non-negative integer amount in cents.'), { statusCode: 400 });
    }
    const refundApprovalRequired = value.refundApprovalRequired ?? true;
    const expenseApprovalRequired = value.expenseApprovalRequired ?? true;
    const deliveryExceptionRequiresManager = value.deliveryExceptionRequiresManager ?? true;
    if (typeof refundApprovalRequired !== 'boolean' || typeof expenseApprovalRequired !== 'boolean' || typeof deliveryExceptionRequiresManager !== 'boolean') {
      throw Object.assign(new Error('Approval policy switches must be true or false.'), { statusCode: 400 });
    }
    return {
      priceChangeThresholdPercent,
      refundApprovalRequired,
      refundApprovalThresholdCents,
      expenseApprovalRequired,
      expenseApprovalThresholdCents,
      deliveryExceptionRequiresManager
    };
  }

  if (settingKey === 'store_profile') {
    const storeName = sanitizeText(value.storeName || '', 100);
    const supportEmail = sanitizeText(value.supportEmail || '', 191).toLowerCase();
    if (storeName.length < 2 || !isValidEmail(supportEmail)) {
      throw Object.assign(new Error('Store name and a valid support email are required.'), { statusCode: 400 });
    }
    return {
      storeName,
      supportEmail,
      supportPhone: sanitizeText(value.supportPhone || '', 40),
      businessHours: sanitizeText(value.businessHours || '', 160)
    };
  }

  if (settingKey === 'order_policies') {
    const otpExpiryMinutes = Number(value.otpExpiryMinutes ?? 20);
    const maxOtpAttempts = Number(value.maxOtpAttempts ?? 5);
    const allowedCancellationStatuses = ['Pending', 'Confirmed', 'Processing', 'Packed'];
    const allowCustomerCancelBeforeStatus = sanitizeText(value.allowCustomerCancelBeforeStatus || 'Packed', 40);
    if (typeof value.allowBackordersDefault !== 'boolean') {
      throw Object.assign(new Error('Backorder policy must be true or false.'), { statusCode: 400 });
    }
    if (!Number.isInteger(otpExpiryMinutes) || otpExpiryMinutes < 1 || otpExpiryMinutes > 1440) {
      throw Object.assign(new Error('Delivery OTP expiry must be between 1 and 1440 minutes.'), { statusCode: 400 });
    }
    if (!Number.isInteger(maxOtpAttempts) || maxOtpAttempts < 1 || maxOtpAttempts > 10) {
      throw Object.assign(new Error('Maximum OTP attempts must be between 1 and 10.'), { statusCode: 400 });
    }
    if (!allowedCancellationStatuses.includes(allowCustomerCancelBeforeStatus)) {
      throw Object.assign(new Error('Choose a supported order status for customer cancellation.'), { statusCode: 400 });
    }
    return { allowBackordersDefault: value.allowBackordersDefault, otpExpiryMinutes, maxOtpAttempts, allowCustomerCancelBeforeStatus };
  }

  throw Object.assign(new Error('Unknown business setting.'), { statusCode: 400 });
}

export async function getUnifiedDashboard(req, res, next) {
  try {
    const permSet = new Set(req.userPermissions || []);
    const isOwner = req.userRole === 'super_admin';
    const { range, startMs, endMs } = getDateRange(req.query);

    const payload = {
      role: req.userRole,
      range,
      sections: {},
      stats: {}
    };

    if (isOwner || permSet.has('products.read') || permSet.has('inventory.read')) {
      const products = await Product.findAll({
        where: { isActive: true },
        order: [['stockQuantity', 'ASC']]
      });
      const lowStockProducts = products.filter((p) => p.stockQuantity <= p.lowStockThreshold);
      payload.stats.totalProducts = products.length;
      payload.stats.lowStockCount = lowStockProducts.length;
      payload.stats.outOfStockCount = products.filter((p) => p.stockQuantity === 0).length;
      payload.sections.lowStockProducts = lowStockProducts.slice(0, 8);
    }

    if (isOwner || permSet.has('orders.read') || permSet.has('orders.manage')) {
      const allOrders = await Order.unscoped().findAll({
        include: [
          { model: User, as: 'user', attributes: ['id', 'fullName', 'email'] },
          { model: OrderItem, as: 'items' }
        ],
        order: [['orderTimeMs', 'DESC']]
      });
      const filteredOrders = allOrders.filter((o) => inRangeMs(o.orderTimeMs, startMs, endMs));
      payload.stats.totalOrders = filteredOrders.length;
      payload.stats.pendingOrders = filteredOrders.filter((o) => o.orderStatus === 'Pending').length;
      payload.stats.completedOrders = filteredOrders.filter((o) => o.orderStatus === 'Delivered').length;
      payload.stats.cancelledOrders = filteredOrders.filter((o) => o.orderStatus === 'Cancelled').length;
      payload.sections.recentOrders = filteredOrders.slice(0, 8);

      if (isOwner || permSet.has('reports.view') || permSet.has('payments.read')) {
        const nonCancelled = filteredOrders.filter((o) => o.orderStatus !== 'Cancelled');
        const grossSalesCents = nonCancelled.reduce((s, o) => s + (o.totalCostCents || 0), 0);
        const unpaidOrdersCents = nonCancelled
          .filter((o) => o.paymentStatus === 'Pending' || o.paymentStatus === 'Failed')
          .reduce((s, o) => s + (o.totalCostCents || 0), 0);
        const refunds = await RefundRequest.findAll({ where: { status: 'Processed' } });
        const refundTotalsCents = refunds
          .filter((r) => inRangeMs(new Date(r.createdAt).getTime(), startMs, endMs))
          .reduce((s, r) => s + (r.amountCents || 0), 0);

        payload.stats.grossSalesCents = grossSalesCents;
        payload.stats.refundTotalsCents = refundTotalsCents;
        payload.stats.netRevenueCents = Math.max(0, grossSalesCents - refundTotalsCents);
        payload.stats.unpaidOrdersCents = unpaidOrdersCents;

        const dailyMap = new Map();
        for (const o of nonCancelled) {
          const d = new Date(Number(o.orderTimeMs)).toISOString().slice(0, 10);
          const entry = dailyMap.get(d) || { date: d, revenueCents: 0, orderCount: 0 };
          entry.revenueCents += o.totalCostCents || 0;
          entry.orderCount += 1;
          dailyMap.set(d, entry);
        }
        payload.sections.salesChart = Array.from(dailyMap.values())
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(-14);

        const topMap = new Map();
        for (const o of nonCancelled) {
          for (const item of o.items || []) {
            const key = item.productId || item.productName;
            const cur = topMap.get(key) || {
              productId: item.productId,
              name: item.productName,
              unitsSold: 0,
              revenueCents: 0
            };
            cur.unitsSold += item.quantity;
            cur.revenueCents += (item.priceAtPurchaseCents || 0) * item.quantity;
            topMap.set(key, cur);
          }
        }
        payload.sections.topSellingProducts = Array.from(topMap.values())
          .sort((a, b) => b.unitsSold - a.unitsSold)
          .slice(0, 5);
      }
    }

    if (isOwner || permSet.has('delivery.assign') || permSet.has('delivery.execute') || permSet.has('delivery.exception')) {
      const delWhere = isOwner || permSet.has('delivery.assign') || permSet.has('delivery.exception')
        ? {}
        : { deliveryUserId: req.user.id };
      const deliveries = await DeliveryAssignment.findAll({ where: delWhere });
      payload.stats.activeDeliveries = deliveries.filter((d) => ['Assigned', 'Accepted', 'Picked Up', 'Out for Delivery'].includes(d.status)).length;
      payload.stats.successfulDeliveries = deliveries.filter((d) => d.status === 'Delivered').length;
      payload.stats.failedDeliveries = deliveries.filter((d) => d.status === 'Failed' || d.status === 'Delivery Attempted').length;
      if (isOwner || permSet.has('delivery.exception')) {
        payload.stats.openDisputes = await DeliveryDispute.count({ where: { status: { [Op.ne]: 'Resolved' } } });
      }
    }

    if (isOwner || permSet.has('payments.read') || permSet.has('payments.verify')) {
      payload.stats.pendingPaymentsCount = await Payment.count({ where: { status: 'Pending' } });
      payload.stats.pendingRefundsCount = await RefundRequest.count({ where: { status: 'Pending' } });
    }

    if (isOwner || permSet.has('support.read') || permSet.has('support.reply')) {
      payload.stats.openSupportTickets = await SupportTicket.count({
        where: { status: { [Op.notIn]: ['Resolved', 'Closed'] } }
      });
      payload.stats.escalatedTickets = await SupportTicket.count({
        where: { status: 'Waiting for Management' }
      });
    }

    if (isOwner || permSet.has('customers.read')) {
      payload.stats.totalCustomers = await User.count({ where: { role: 'customer' } });
    }

    if (isOwner || permSet.has('employees.read')) {
      payload.stats.totalEmployees = await User.count({ where: { role: { [Op.ne]: 'customer' } } });
    }

    if (isOwner || permSet.has('approvals.review')) {
      payload.stats.pendingApprovals =
        (await ApprovalRequest.count({ where: { status: 'Pending' } })) +
        (await PriceChangeRequest.count({ where: { status: 'Pending' } }));
    }

    if (isOwner || permSet.has('logs.view')) {
      payload.sections.recentLogs = await ActivityLog.findAll({
        order: [['createdAt', 'DESC']],
        limit: 8
      });
    }

    return res.json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function getOwnerDashboard(req, res, next) {
  try {
    const { range, startMs, endMs } = getDateRange(req.query);

    const [
      allOrders,
      allPayments,
      allRefunds,
      allDeliveries,
      allDisputes,
      allTickets,
      allProducts,
      totalCustomers,
      totalEmployees,
      pendingApprovals,
      pendingPriceRequests,
      recentLogs
    ] = await Promise.all([
      Order.unscoped().findAll({
        include: [
          { model: User, as: 'user', attributes: ['id', 'fullName', 'email'] },
          { model: OrderItem, as: 'items' }
        ],
        order: [['orderTimeMs', 'DESC']]
      }),
      Payment.findAll({
        include: [{ model: User, as: 'customer', attributes: ['id', 'fullName', 'email'] }],
        order: [['createdAt', 'DESC']]
      }),
      RefundRequest.findAll(),
      DeliveryAssignment.findAll(),
      DeliveryDispute.findAll({ where: { status: { [Op.ne]: 'Resolved' } } }),
      SupportTicket.findAll({ where: { status: { [Op.notIn]: ['Resolved', 'Closed'] } } }),
      Product.findAll({ where: { isActive: true }, order: [['stockQuantity', 'ASC']] }),
      User.count({ where: { role: 'customer' } }),
      User.count({ where: { role: { [Op.ne]: 'customer' } } }),
      ApprovalRequest.count({ where: { status: 'Pending' } }),
      PriceChangeRequest.count({ where: { status: 'Pending' } }),
      ActivityLog.findAll({ order: [['createdAt', 'DESC']], limit: 10 })
    ]);

    const filteredOrders = allOrders.filter((o) => inRangeMs(o.orderTimeMs, startMs, endMs));
    const nonCancelled = filteredOrders.filter((o) => o.orderStatus !== 'Cancelled');
    const grossSalesCents = nonCancelled.reduce((s, o) => s + (o.totalCostCents || 0), 0);
    const unpaidOrdersCents = nonCancelled
      .filter((o) => o.paymentStatus === 'Pending' || o.paymentStatus === 'Failed')
      .reduce((s, o) => s + (o.totalCostCents || 0), 0);

    const filteredRefunds = allRefunds.filter((r) =>
      inRangeMs(new Date(r.createdAt).getTime(), startMs, endMs)
    );
    const refundTotalsCents = filteredRefunds
      .filter((r) => r.status === 'Processed')
      .reduce((s, r) => s + (r.amountCents || 0), 0);
    const netRevenueCents = Math.max(0, grossSalesCents - refundTotalsCents);

    const lowStockProducts = allProducts.filter((p) => p.stockQuantity <= p.lowStockThreshold);

    const topMap = new Map();
    for (const o of nonCancelled) {
      for (const item of o.items || []) {
        const key = item.productId || item.productName;
        const cur = topMap.get(key) || {
          productId: item.productId,
          name: item.productName,
          image: item.productImage,
          unitsSold: 0,
          revenueCents: 0
        };
        cur.unitsSold += item.quantity;
        cur.revenueCents += (item.priceAtPurchaseCents || 0) * item.quantity;
        topMap.set(key, cur);
      }
    }

    const dailyMap = new Map();
    for (const o of nonCancelled) {
      const d = new Date(Number(o.orderTimeMs)).toISOString().slice(0, 10);
      const entry = dailyMap.get(d) || { date: d, revenueCents: 0, orderCount: 0 };
      entry.revenueCents += o.totalCostCents || 0;
      entry.orderCount += 1;
      dailyMap.set(d, entry);
    }

    return res.json({
      range,
      stats: {
        grossSalesCents,
        refundTotalsCents,
        netRevenueCents,
        unpaidOrdersCents,
        totalOrders: filteredOrders.length,
        pendingOrders: filteredOrders.filter((o) => o.orderStatus === 'Pending').length,
        completedOrders: filteredOrders.filter((o) => o.orderStatus === 'Delivered').length,
        cancelledOrders: filteredOrders.filter((o) => o.orderStatus === 'Cancelled').length,
        totalCustomers,
        totalEmployees,
        totalProducts: allProducts.length,
        lowStockCount: lowStockProducts.length,
        outOfStockCount: allProducts.filter((p) => p.stockQuantity === 0).length,
        successfulDeliveries: allDeliveries.filter((d) => d.status === 'Delivered').length,
        failedDeliveries: allDeliveries.filter((d) => d.status === 'Failed' || d.status === 'Delivery Attempted').length,
        pendingPaymentsCount: allPayments.filter((p) => p.status === 'Pending').length,
        openSupportTickets: allTickets.length,
        openDisputes: allDisputes.length,
        pendingApprovals: pendingApprovals + pendingPriceRequests
      },
      lowStockProducts: lowStockProducts.slice(0, 8),
      topSellingProducts: Array.from(topMap.values())
        .sort((a, b) => b.unitsSold - a.unitsSold)
        .slice(0, 5),
      salesChart: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-14),
      recentOrders: filteredOrders.slice(0, 8),
      recentTransactions: allPayments.slice(0, 8),
      recentLogs
    });
  } catch (err) {
    return next(err);
  }
}

export async function getManagerDashboard(req, res, next) {
  try {
    const [
      orders,
      payments,
      assignments,
      tickets,
      products,
      approvals,
      employees,
      disputes
    ] = await Promise.all([
      Order.unscoped().findAll({ order: [['orderTimeMs', 'DESC']] }),
      Payment.findAll(),
      DeliveryAssignment.findAll({
        include: [{ model: User, as: 'driver', attributes: ['id', 'fullName'] }]
      }),
      SupportTicket.findAll(),
      Product.findAll({ where: { isActive: true }, order: [['stockQuantity', 'ASC']] }),
      ApprovalRequest.findAll({
        where: { status: 'Pending' },
        include: [{ model: User, as: 'requester', attributes: ['id', 'fullName', 'role'] }],
        order: [['createdAt', 'DESC']]
      }),
      User.findAll({
        where: { role: { [Op.notIn]: ['customer', 'super_admin'] } },
        include: [{ model: EmployeeProfile, as: 'employeeProfile' }]
      }),
      DeliveryDispute.findAll({ where: { status: { [Op.ne]: 'Resolved' } } })
    ]);

    const deptCounts = {};
    for (const emp of employees) {
      const dept = emp.employeeProfile?.department || emp.role;
      deptCounts[dept] = (deptCounts[dept] || 0) + 1;
    }

    const driverPerfMap = new Map();
    for (const a of assignments) {
      if (!a.deliveryUserId) continue;
      const cur = driverPerfMap.get(a.deliveryUserId) || {
        driverId: a.deliveryUserId,
        driverName: a.driver?.fullName || 'Courier',
        assigned: 0,
        delivered: 0,
        failed: 0
      };
      cur.assigned += 1;
      if (a.status === 'Delivered') cur.delivered += 1;
      if (a.status === 'Delivery Attempted' || a.status === 'Failed') cur.failed += 1;
      driverPerfMap.set(a.deliveryUserId, cur);
    }

    return res.json({
      stats: {
        ordersAwaitingProcessing: orders.filter((o) => ['Pending', 'Confirmed', 'Processing'].includes(o.orderStatus)).length,
        pendingPayments: payments.filter((p) => p.status === 'Pending').length,
        unassignedDeliveries: assignments.filter((a) => a.status === 'Pending Assignment').length,
        activeDeliveries: assignments.filter((a) => ['Assigned', 'Accepted', 'Picked Up', 'Out for Delivery'].includes(a.status)).length,
        failedDeliveries: assignments.filter((a) => a.status === 'Delivery Attempted' || a.status === 'Failed').length,
        unresolvedTickets: tickets.filter((t) => !['Resolved', 'Closed'].includes(t.status)).length,
        escalatedTickets: tickets.filter((t) => t.status === 'Waiting for Management').length,
        lowStockCount: products.filter((p) => p.stockQuantity <= p.lowStockThreshold).length,
        pendingApprovals: approvals.length,
        openDisputes: disputes.length,
        activeEmployees: employees.filter((e) => e.accountStatus === 'active').length
      },
      departmentBreakdown: deptCounts,
      deliveryPerformance: Array.from(driverPerfMap.values()),
      pendingApprovals: approvals.slice(0, 8),
      stockWarnings: products.filter((p) => p.stockQuantity <= p.lowStockThreshold).slice(0, 8)
    });
  } catch (err) {
    return next(err);
  }
}

export async function listEmployees(req, res, next) {
  try {
    const search = sanitizeText(req.query.search || '', 100).toLowerCase();
    const roleFilter = sanitizeText(req.query.role || 'all', 50);

    const where = {
      role: { [Op.ne]: 'customer' }
    };
    if (roleFilter !== 'all') {
      where.role = roleFilter;
    }

    let employees = await User.findAll({
      where,
      include: [{ model: EmployeeProfile, as: 'employeeProfile' }],
      order: [['createdAt', 'DESC']]
    });

    if (search) {
      employees = employees.filter(
        (e) =>
          e.fullName.toLowerCase().includes(search) ||
          e.email.toLowerCase().includes(search) ||
          (e.employeeProfile?.department || '').toLowerCase().includes(search)
      );
    }

    return res.json({
      employees: employees.map((e) => e.toSafeJSON())
    });
  } catch (err) {
    return next(err);
  }
}

export async function createEmployee(req, res, next) {
  try {
    const fullName = sanitizeText(req.body.fullName, 120);
    const username = req.body.username ? sanitizeText(req.body.username, 60).toLowerCase() : null;
    const email = sanitizeText(req.body.email, 191).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const role = normalizeRoleSlug(sanitizeText(req.body.role, 50));
    const department = sanitizeText(req.body.department, 80);
    const jobTitle = sanitizeText(req.body.jobTitle, 100);
    const phone = sanitizeText(req.body.phone || '', 30);

    if (fullName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (username && !isValidUsername(username)) {
      return res.status(400).json({ error: 'Username must be 3-40 characters (letters, numbers, dot, underscore, hyphen).' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    const pwErr = validatePasswordStrength(password);
    if (pwErr) {
      return res.status(400).json({ error: pwErr });
    }
    if (!isStaffRole(role) || role === 'super_admin') {
      return res.status(400).json({ error: 'Invalid employee role. Super Admin cannot be created via this endpoint.' });
    }
    if (!ROLE_LEVELS[role]) {
      return res.status(400).json({ error: 'Unknown role specified.' });
    }

    // Only Super Admin may appoint managers (level 2)
    if (ROLE_LEVELS[role] === 2 && req.userRole !== 'super_admin') {
      return res.status(403).json({ error: 'Only the Business Owner / Super Admin can appoint managers.' });
    }

    const existing = await User.findOne({
      where: username
        ? { [Op.or]: [{ email }, { username }] }
        : { email }
    });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email or username already exists.' });
    }

    const roleId = await resolveRoleId(role);
    const passwordHash = await bcrypt.hash(password, 12);
    const empCode = `EMP-${Date.now().toString().slice(-6)}`;

    const created = await sequelize.transaction(async (transaction) => {
      const user = await User.create(
        {
          fullName,
          username: username || null,
          email,
          passwordHash,
          mustChangePassword: true,
          role,
          roleId,
          phone: phone || null,
          accountStatus: 'active'
        },
        { transaction }
      );

      await EmployeeProfile.create(
        {
          userId: user.id,
          department: department || role.replace('_staff', '').replace('_', ' '),
          jobTitle: jobTitle || role,
          employeeCode: empCode,
          createdBy: req.user.id
        },
        { transaction }
      );

      return user;
    });

    await notifyUser({
      userId: created.id,
      type: 'ACCOUNT_CREATED',
      title: 'Welcome to Ecomerince Operations',
      message: `Your ${role.replace('_', ' ')} account has been created.`,
      link: '/admin'
    });

    await recordActivity({
      user: req.user,
      action: 'EMPLOYEE_CREATED',
      entityType: 'User',
      entityId: created.id,
      newValues: { email, role, department, jobTitle }
    });

    const full = await User.findByPk(created.id, {
      include: [{ model: EmployeeProfile, as: 'employeeProfile' }]
    });
    return res.status(201).json(full.toSafeJSON());
  } catch (err) {
    return next(err);
  }
}

export async function updateEmployee(req, res, next) {
  try {
    const target = await User.findByPk(req.params.id, {
      include: [{ model: EmployeeProfile, as: 'employeeProfile' }]
    });
    if (!target || target.role === 'customer') {
      return res.status(404).json({ error: 'Employee account not found.' });
    }

    const targetRole = normalizeRoleSlug(target.role);

    // Protect Owner / Super Admin from modification by managers or self-demotion
    if (targetRole === 'super_admin' && req.userRole !== 'super_admin') {
      return res.status(403).json({ error: 'Cannot modify the Business Owner / Super Admin account.' });
    }
    if (targetRole === 'super_admin' && req.body.accountStatus === 'suspended') {
      return res.status(400).json({ error: 'Cannot suspend the Business Owner / Super Admin account.' });
    }
    if (ROLE_LEVELS[targetRole] === 2 && req.userRole !== 'super_admin') {
      return res.status(403).json({ error: 'Only the Business Owner / Super Admin can modify a manager account.' });
    }

    const previousSnapshot = {
      role: targetRole,
      accountStatus: target.accountStatus,
      department: target.employeeProfile?.department
    };

    if (req.body.role !== undefined) {
      const nextRole = normalizeRoleSlug(sanitizeText(req.body.role, 50));
      if (targetRole === 'super_admin' && nextRole !== 'super_admin') {
        return res.status(403).json({ error: 'Super Admin ownership cannot be removed.' });
      }
      if (nextRole === 'super_admin' && targetRole !== 'super_admin') {
        return res.status(403).json({ error: 'Cannot elevate an employee to Super Admin via this API.' });
      }
      if (ROLE_LEVELS[nextRole] === 2 && req.userRole !== 'super_admin') {
        return res.status(403).json({ error: 'Only the Super Admin can assign manager roles.' });
      }
      if (!ROLE_LEVELS[nextRole] || nextRole === 'customer') {
        return res.status(400).json({ error: 'Invalid employee role.' });
      }
      target.role = nextRole;
      target.roleId = await resolveRoleId(nextRole);
    }

    if (req.body.accountStatus !== undefined) {
      if (req.body.accountStatus !== 'active' && req.body.accountStatus !== 'suspended') {
        return res.status(400).json({ error: 'Account status must be active or suspended.' });
      }
      if (target.id === req.user.id && req.body.accountStatus === 'suspended') {
        return res.status(400).json({ error: 'You cannot suspend your own account.' });
      }
      target.accountStatus = req.body.accountStatus;
    }

    if (req.body.fullName !== undefined) {
      const fn = sanitizeText(req.body.fullName, 120);
      if (fn.length >= 2) target.fullName = fn;
    }
    if (req.body.phone !== undefined) {
      target.phone = sanitizeText(req.body.phone, 30) || null;
    }

    await target.save();

    if (target.employeeProfile) {
      if (req.body.department !== undefined) {
        target.employeeProfile.department = sanitizeText(req.body.department, 80);
      }
      if (req.body.jobTitle !== undefined) {
        target.employeeProfile.jobTitle = sanitizeText(req.body.jobTitle, 100);
      }
      if (req.body.isAvailableForDelivery !== undefined) {
        target.employeeProfile.isAvailableForDelivery = Boolean(req.body.isAvailableForDelivery);
      }
      await target.employeeProfile.save();
    }

    await recordActivity({
      user: req.user,
      action: 'EMPLOYEE_UPDATED',
      entityType: 'User',
      entityId: target.id,
      previousValues: previousSnapshot,
      newValues: {
        role: target.role,
        accountStatus: target.accountStatus,
        department: target.employeeProfile?.department
      }
    });

    const refreshed = await User.findByPk(target.id, {
      include: [{ model: EmployeeProfile, as: 'employeeProfile' }]
    });
    return res.json(refreshed.toSafeJSON());
  } catch (err) {
    return next(err);
  }
}

export async function resetEmployeePassword(req, res, next) {
  try {
    const target = await User.findByPk(req.params.id);
    if (!target || target.role === 'customer') {
      return res.status(404).json({ error: 'Employee not found.' });
    }
    const targetRole = normalizeRoleSlug(target.role);
    if (targetRole === 'super_admin' && req.userRole !== 'super_admin') {
      return res.status(403).json({ error: 'Cannot reset the Super Admin password.' });
    }
    if (ROLE_LEVELS[targetRole] === 2 && req.userRole !== 'super_admin') {
      return res.status(403).json({ error: 'Only the Business Owner can reset a manager password.' });
    }

    const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
    const pwErr = validatePasswordStrength(newPassword);
    if (pwErr) {
      return res.status(400).json({ error: pwErr });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await User.update({ passwordHash, mustChangePassword: true }, { where: { id: target.id } });

    await recordActivity({
      user: req.user,
      action: 'EMPLOYEE_PASSWORD_RESET',
      entityType: 'User',
      entityId: target.id,
      reason: 'Administrative password reset'
    });

    return res.json({ message: `Password updated securely for ${target.email}.` });
  } catch (err) {
    return next(err);
  }
}

export async function listRolesAndPermissions(req, res, next) {
  try {
    const [roles, permissions] = await Promise.all([
      Role.findAll({
        include: [{ model: Permission, as: 'permissions', attributes: ['id', 'code', 'name', 'category'] }],
        order: [['level', 'ASC'], ['name', 'ASC']]
      }),
      Permission.findAll({ order: [['category', 'ASC'], ['code', 'ASC']] })
    ]);

    return res.json({ roles, permissions });
  } catch (err) {
    return next(err);
  }
}

export async function updateRolePermissions(req, res, next) {
  try {
    const role = await Role.findByPk(req.params.roleId);
    if (!role) {
      return res.status(404).json({ error: 'Role not found.' });
    }
    if (role.slug === 'super_admin') {
      return res.status(403).json({ error: 'Super Admin permissions are unrestricted and cannot be reduced.' });
    }
    if (role.slug === 'customer') {
      return res.status(400).json({ error: 'Customer role cannot be assigned staff permissions.' });
    }

    const permissionCodes = Array.isArray(req.body.permissionCodes) ? req.body.permissionCodes : null;
    if (!permissionCodes) {
      return res.status(400).json({ error: 'permissionCodes array is required.' });
    }

    const permissions = await Permission.findAll({
      where: { code: { [Op.in]: permissionCodes } }
    });

    await sequelize.transaction(async (transaction) => {
      await RolePermission.destroy({ where: { roleId: role.id }, transaction });
      for (const perm of permissions) {
        await RolePermission.create(
          { roleId: role.id, permissionId: perm.id },
          { transaction }
        );
      }
    });

    await recordActivity({
      user: req.user,
      action: 'ROLE_PERMISSIONS_UPDATED',
      entityType: 'Role',
      entityId: role.id,
      newValues: { role: role.slug, permissions: permissions.map((p) => p.code) }
    });

    const updated = await Role.findByPk(role.id, {
      include: [{ model: Permission, as: 'permissions', attributes: ['id', 'code', 'name', 'category'] }]
    });
    return res.json(updated);
  } catch (err) {
    return next(err);
  }
}

export async function listApprovals(req, res, next) {
  try {
    const status = sanitizeText(req.query.status || 'Pending', 20);
    const where = status === 'all' ? {} : { status };
    const approvals = await ApprovalRequest.findAll({
      where,
      include: [
        { model: User, as: 'requester', attributes: ['id', 'fullName', 'email', 'role'] },
        { model: User, as: 'reviewer', attributes: ['id', 'fullName', 'email', 'role'] }
      ],
      order: [['createdAt', 'DESC']]
    });

    return res.json({ approvals });
  } catch (err) {
    return next(err);
  }
}

export async function reviewApprovalRequest(req, res, next) {
  try {
    const { decision, reviewNotes } = req.body;
    if (decision !== 'Approved' && decision !== 'Rejected') {
      return res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
    }

    const cleanNotes = sanitizeText(reviewNotes || '', 500);
    const result = await sequelize.transaction(async (transaction) => {
      const approval = await ApprovalRequest.findByPk(req.params.id, {
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (!approval) return { error: { status: 404, message: 'Approval request not found.' } };
      if (approval.status !== 'Pending') {
        return { error: { status: 409, message: 'Approval request has already been reviewed.' } };
      }
      if (approval.requestedBy === req.user.id) {
        return { error: { status: 403, message: 'You cannot approve or reject an approval request you submitted.' } };
      }
      if (approval.requiredLevel === 1 && req.userRole !== 'super_admin') {
        return { error: { status: 403, message: 'This approval requires Super Admin authority.' } };
      }

      const reviewedAt = new Date();
      if (approval.entityType === 'RefundRequest') {
        const [updated] = await RefundRequest.update(
          { status: decision, reviewedBy: req.user.id, reviewedAt, reviewNotes: cleanNotes || null },
          { where: { id: approval.entityId, status: 'Pending' }, transaction }
        );
        if (!updated) return { error: { status: 409, message: 'The refund request is no longer pending.' } };
      }
      if (approval.entityType === 'Expense') {
        const [updated] = await Expense.update(
          {
            status: decision === 'Approved' ? 'Approved' : 'Rejected',
            approvedBy: req.user.id,
            reviewedAt,
            reviewNotes: cleanNotes || null
          },
          { where: { id: approval.entityId, status: 'Pending Approval' }, transaction }
        );
        if (!updated) return { error: { status: 409, message: 'The expense is no longer pending approval.' } };
      }

      approval.status = decision;
      approval.reviewedBy = req.user.id;
      approval.reviewedAt = reviewedAt;
      approval.reviewNotes = cleanNotes || null;
      await approval.save({ transaction });
      return { approval };
    });

    if (result.error) return res.status(result.error.status).json({ error: result.error.message });
    const { approval } = result;

    await notifyUser({
      userId: approval.requestedBy,
      type: 'APPROVAL_REVIEWED',
      title: `${approval.requestType} ${decision}`,
      message: `Your ${approval.requestType} request was ${decision.toLowerCase()} by ${req.user.fullName}.`,
      link: '/admin/approvals'
    });

    await recordActivity({
      user: req.user,
      action: `APPROVAL_${decision.toUpperCase()}`,
      entityType: 'ApprovalRequest',
      entityId: approval.id,
      newValues: { status: decision, requestType: approval.requestType },
      reason: cleanNotes,
      ipAddress: req.ip
    });

    return res.json(approval);
  } catch (err) {
    return next(err);
  }
}

export async function getBusinessReports(req, res, next) {
  try {
    const { range, startMs, endMs } = getDateRange(req.query);
    const permSet = new Set(req.userPermissions || []);
    const isOwner = req.userRole === 'super_admin';

    const report = { range };

    if (isOwner || permSet.has('expenses.read')) {
      const expenses = await Expense.findAll({ where: { status: 'Approved' } });
      const scopedExpenses = expenses.filter((expense) =>
        inRangeMs(new Date(expense.expenseDate).getTime(), startMs, endMs)
      );
      report.expenses = {
        approvedCount: scopedExpenses.length,
        approvedTotalCents: scopedExpenses.reduce((sum, expense) => sum + expense.amountCents, 0)
      };
    }

    if (isOwner || permSet.has('payments.read') || permSet.has('orders.read')) {
      const orders = await Order.unscoped().findAll({ include: [{ model: OrderItem, as: 'items' }] });
      const scopedOrders = orders.filter((o) => inRangeMs(o.orderTimeMs, startMs, endMs));
      const nonCancelled = scopedOrders.filter((o) => o.orderStatus !== 'Cancelled');

      if (isOwner || permSet.has('payments.read')) {
        const [payments, refunds] = await Promise.all([Payment.findAll(), RefundRequest.findAll()]);
        const grossSalesCents = nonCancelled.reduce((s, o) => s + (o.totalCostCents || 0), 0);
        const unpaidOrderValueCents = nonCancelled
          .filter((o) => o.paymentStatus !== 'Paid')
          .reduce((s, o) => s + (o.totalCostCents || 0), 0);
        const processedRefundsCents = refunds
          .filter((r) => r.status === 'Processed' && inRangeMs(new Date(r.createdAt).getTime(), startMs, endMs))
          .reduce((s, r) => s + (r.amountCents || 0), 0);

        const paymentsByStatus = {};
        for (const p of payments) {
          paymentsByStatus[p.status] = (paymentsByStatus[p.status] || 0) + 1;
        }
        const codCollectedCents = payments
          .filter((p) => p.status === 'Paid' && String(p.paymentMethod || '').toLowerCase().includes('cash'))
          .reduce((s, p) => s + (p.amountCents || 0), 0);

        report.revenue = {
          grossSalesCents,
          processedRefundsCents,
          netRevenueCents: Math.max(0, grossSalesCents - processedRefundsCents),
          unpaidOrderValueCents,
          codCollectedCents
        };
        report.payments = {
          total: payments.length,
          byStatus: paymentsByStatus
        };
      }

      if (isOwner || permSet.has('orders.read')) {
        const ordersByStatus = {};
        for (const o of scopedOrders) {
          ordersByStatus[o.orderStatus] = (ordersByStatus[o.orderStatus] || 0) + 1;
        }
        const topMap = new Map();
        for (const o of nonCancelled) {
          for (const item of o.items || []) {
            const key = item.productId || item.productName;
            const cur = topMap.get(key) || { productId: item.productId, name: item.productName, unitsSold: 0, revenueCents: 0 };
            cur.unitsSold += item.quantity || 0;
            cur.revenueCents += (item.priceAtPurchaseCents || 0) * (item.quantity || 0);
            topMap.set(key, cur);
          }
        }
        report.orders = {
          total: scopedOrders.length,
          byStatus: ordersByStatus
        };
        report.topSellingProducts = Array.from(topMap.values())
          .sort((a, b) => b.unitsSold - a.unitsSold)
          .slice(0, 5);
      }
    }

    if (isOwner || permSet.has('customers.read')) {
      const customers = await User.findAll({ where: { role: 'customer' }, attributes: ['id', 'accountStatus'] });
      report.customers = {
        totalCustomers: customers.length,
        activeCustomers: customers.filter((c) => c.accountStatus === 'active').length
      };
    }

    if (isOwner || permSet.has('inventory.read') || permSet.has('products.read')) {
      const products = await Product.findAll();
      const activeProductsList = products.filter((p) => p.isActive);
      const stockValuationCents = activeProductsList.reduce(
        (sum, p) => sum + (p.priceCents || 0) * (p.stockQuantity || 0),
        0
      );
      report.inventory = {
        totalProducts: products.length,
        activeProducts: activeProductsList.length,
        lowStock: activeProductsList.filter((p) => p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold).length,
        outOfStock: activeProductsList.filter((p) => p.stockQuantity === 0).length,
        stockValuationCents
      };
    }

    if (isOwner || permSet.has('delivery.assign') || permSet.has('delivery.exception')) {
      const assignments = await DeliveryAssignment.findAll({
        include: [{ model: User, as: 'driver', attributes: ['id', 'fullName'] }]
      });
      const driverPerfMap = new Map();
      for (const a of assignments) {
        if (!a.deliveryUserId) continue;
        const cur = driverPerfMap.get(a.deliveryUserId) || {
          driverId: a.deliveryUserId,
          driverName: a.driver?.fullName || 'Courier',
          total: 0,
          delivered: 0,
          failed: 0
        };
        cur.total += 1;
        if (a.status === 'Delivered') cur.delivered += 1;
        if (a.status === 'Delivery Attempted' || a.status === 'Failed') cur.failed += 1;
        driverPerfMap.set(a.deliveryUserId, cur);
      }
      report.deliveries = {
        total: assignments.length,
        delivered: assignments.filter((d) => d.status === 'Delivered').length,
        failed: assignments.filter((d) => d.status === 'Delivery Attempted' || d.status === 'Failed').length,
        inProgress: assignments.filter((d) => ['Assigned', 'Accepted', 'Picked Up', 'Out for Delivery'].includes(d.status)).length,
        driverPerformance: Array.from(driverPerfMap.values())
      };
    }

    if (isOwner || permSet.has('support.read')) {
      const tickets = await SupportTicket.findAll({
        include: [{ model: User, as: 'assignee', attributes: ['id', 'fullName'] }]
      });
      const ticketsByStatus = {};
      const agentPerfMap = new Map();
      for (const t of tickets) {
        ticketsByStatus[t.status] = (ticketsByStatus[t.status] || 0) + 1;
        if (t.assignedTo) {
          const cur = agentPerfMap.get(t.assignedTo) || {
            agentId: t.assignedTo,
            agentName: t.assignee?.fullName || 'Support Staff',
            assigned: 0,
            resolved: 0
          };
          cur.assigned += 1;
          if (t.status === 'Resolved' || t.status === 'Closed') cur.resolved += 1;
          agentPerfMap.set(t.assignedTo, cur);
        }
      }
      report.support = {
        totalTickets: tickets.length,
        unresolvedTickets: tickets.filter((t) => !['Resolved', 'Closed'].includes(t.status)).length,
        escalatedTickets: tickets.filter((t) => t.status === 'Waiting for Management').length,
        byStatus: ticketsByStatus,
        agentPerformance: Array.from(agentPerfMap.values())
      };
    }

    if (isOwner || permSet.has('employees.read')) {
      const employees = await User.findAll({ where: { role: { [Op.ne]: 'customer' } } });
      report.employees = {
        totalStaff: employees.length,
        activeStaff: employees.filter((e) => e.accountStatus === 'active').length
      };
    }

    return res.json(report);
  } catch (err) {
    return next(err);
  }
}

export async function listActivityLogs(req, res, next) {
  try {
    const page = parsePositiveInt(req.query.page) || 1;
    const limit = Math.min(parsePositiveInt(req.query.limit) || 25, 100);
    const actionFilter = sanitizeText(req.query.action || '', 100).toUpperCase();
    const roleFilter = sanitizeText(req.query.role || 'all', 50);

    const where = {};
    if (roleFilter !== 'all') where.userRole = roleFilter;
    if (actionFilter) where.action = { [Op.like]: `%${actionFilter}%` };

    const { count, rows } = await ActivityLog.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit,
      offset: (page - 1) * limit
    });

    return res.json({
      logs: rows,
      total: count,
      page,
      totalPages: Math.max(1, Math.ceil(count / limit))
    });
  } catch (err) {
    return next(err);
  }
}

export async function listBusinessSettings(req, res, next) {
  try {
    const settings = await BusinessSetting.findAll({ order: [['settingKey', 'ASC']] });
    return res.json({ settings });
  } catch (err) {
    return next(err);
  }
}

export async function updateBusinessSetting(req, res, next) {
  try {
    const { settingValue } = req.body;
    if (!settingValue || typeof settingValue !== 'object') {
      return res.status(400).json({ error: 'settingValue object is required.' });
    }

    const setting = await BusinessSetting.findByPk(req.params.key);
    if (!setting) {
      return res.status(404).json({ error: 'Business setting key not found.' });
    }

    const previous = setting.settingValue;
    setting.settingValue = validateBusinessSettingValue(setting.settingKey, settingValue);
    setting.updatedBy = req.user.id;
    await setting.save();

    await recordActivity({
      user: req.user,
      action: 'BUSINESS_SETTING_UPDATED',
      entityType: 'BusinessSetting',
      entityId: setting.settingKey,
      previousValues: previous,
      newValues: setting.settingValue,
      ipAddress: req.ip
    });

    return res.json(setting);
  } catch (err) {
    return next(err);
  }
}
