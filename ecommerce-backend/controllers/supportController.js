import crypto from 'crypto';
import { Op } from 'sequelize';
import {
  sequelize,
  SupportTicket,
  SupportMessage,
  Order,
  Product,
  User,
  BusinessSetting,
  RefundRequest,
  Payment
} from '../models/index.js';
import { TICKET_STATUSES } from '../models/SupportTicket.js';
import { isValidEmail, parsePositiveInt, sanitizeText } from '../utils/validation.js';
import { recordActivity } from '../services/auditService.js';
import { notifyRole, notifyUser } from '../services/notificationService.js';

function getSupportRangeStartMs(range) {
  const now = new Date();
  if (range === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (range === '7d') return Date.now() - 7 * 24 * 60 * 60 * 1000;
  if (range === '30d') return Date.now() - 30 * 24 * 60 * 60 * 1000;
  if (range === 'month') return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return null;
}

function generateTicketNumber() {
  const randomCode = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `TKT-${Date.now().toString().slice(-4)}${randomCode}`;
}

export async function getPublicBusinessInfo(req, res, next) {
  try {
    const setting = await BusinessSetting.findByPk('store_profile');
    return res.json(
      setting?.settingValue || {
        storeName: 'Ecomerince Store',
        supportEmail: 'support@ecomerince.local',
        supportPhone: '+1 (555) 010-2000',
        businessHours: 'Mon-Sat, 9:00 AM - 6:00 PM'
      }
    );
  } catch (err) {
    return next(err);
  }
}

export async function createSupportTicket(req, res, next) {
  try {
    const category = ['General', 'Order', 'Delivery', 'Product', 'Return & Refund'].includes(req.body?.category)
      ? req.body.category
      : 'General';
    const subject = sanitizeText(req.body?.subject, 200);
    const message = sanitizeText(req.body?.message, 3000);
    const priority = ['Low', 'Normal', 'High', 'Urgent'].includes(req.body?.priority)
      ? req.body.priority
      : 'Normal';
    const orderId = req.body?.orderId ? sanitizeText(req.body.orderId, 64) : null;
    const productId = req.body?.productId ? sanitizeText(req.body.productId, 64) : null;

    if (subject.length < 3) {
      return res.status(400).json({ error: 'Subject must be at least 3 characters.' });
    }
    if (message.length < 10) {
      return res.status(400).json({ error: 'Message must be at least 10 characters.' });
    }

    let guestName = null;
    let guestEmail = null;
    if (!req.user) {
      guestName = sanitizeText(req.body?.guestName, 120);
      guestEmail = sanitizeText(req.body?.guestEmail, 191).toLowerCase();
      if (guestName.length < 2) {
        return res.status(400).json({ error: 'Your name is required.' });
      }
      if (!isValidEmail(guestEmail)) {
        return res.status(400).json({ error: 'A valid email address is required.' });
      }
      if (orderId) {
        return res.status(401).json({ error: 'Please log in to submit order-specific support requests.' });
      }
    }

    if (orderId) {
      const order = await Order.findOne({ where: { id: orderId, userId: req.user.id } });
      if (!order) {
        return res.status(404).json({ error: 'Referenced order was not found in your account.' });
      }
    }

    if (productId) {
      const prod = await Product.findByPk(productId);
      if (!prod) {
        return res.status(404).json({ error: 'Referenced product was not found.' });
      }
    }

    const ticket = await sequelize.transaction(async (transaction) => {
      const created = await SupportTicket.create(
        {
          ticketNumber: generateTicketNumber(),
          userId: req.user?.id || null,
          guestName: req.user ? null : guestName,
          guestEmail: req.user ? null : guestEmail,
          orderId,
          productId,
          category,
          subject,
          status: 'New',
          priority
        },
        { transaction }
      );

      await SupportMessage.create(
        {
          ticketId: created.id,
          senderId: req.user?.id || null,
          senderName: req.user ? req.user.fullName : guestName,
          senderRole: req.user ? req.userRole : 'guest',
          message,
          isInternalNote: false
        },
        { transaction }
      );

      return created;
    });

    await notifyRole({
      roleTarget: 'support_staff',
      type: 'NEW_SUPPORT_TICKET',
      title: `New Support Ticket ${ticket.ticketNumber}`,
      message: `[${category}] ${subject}`,
      link: '/admin/support'
    });

    if (priority === 'Urgent') {
      await notifyRole({
        roleTarget: 'general_manager',
        type: 'URGENT_SUPPORT',
        title: `Urgent Ticket ${ticket.ticketNumber}`,
        message: subject,
        link: '/admin/support'
      });
    }

    await recordActivity({
      user: req.user || null,
      action: 'SUPPORT_TICKET_CREATED',
      entityType: 'SupportTicket',
      entityId: ticket.id,
      newValues: { ticketNumber: ticket.ticketNumber, category, priority }
    });

    return res.status(201).json(ticket);
  } catch (err) {
    return next(err);
  }
}

export async function listSupportTickets(req, res, next) {
  try {
    const isStaffSupport =
      req.userRole === 'super_admin' ||
      req.userRole === 'general_manager' ||
      (req.userPermissions || []).includes('support.read');

    const baseWhere = isStaffSupport ? {} : { userId: req.user.id };

    const allTickets = await SupportTicket.findAll({
      where: baseWhere,
      include: [
        { model: User, as: 'customer', attributes: ['id', 'fullName', 'email'] },
        { model: User, as: 'assignee', attributes: ['id', 'fullName', 'role'] },
        { model: Order, as: 'order', attributes: ['id', 'orderStatus', 'paymentStatus', 'totalCostCents'] },
        { model: Product, as: 'product', attributes: ['id', 'name'] },
        {
          model: SupportMessage,
          as: 'messages',
          where: isStaffSupport ? undefined : { isInternalNote: false },
          required: false,
          order: [['createdAt', 'ASC']]
        }
      ],
      order: [['updatedAt', 'DESC']]
    });

    const summary = {
      totalTickets: allTickets.length,
      newCount: allTickets.filter((t) => t.status === 'New').length,
      openCount: allTickets.filter((t) => t.status === 'Open').length,
      assignedCount: allTickets.filter((t) => t.status === 'Assigned').length,
      waitingCustomerCount: allTickets.filter((t) => t.status === 'Waiting for Customer').length,
      escalatedCount: allTickets.filter((t) => t.status === 'Waiting for Management').length,
      resolvedCount: allTickets.filter((t) => t.status === 'Resolved').length,
      closedCount: allTickets.filter((t) => t.status === 'Closed').length
    };

    let tickets = allTickets;
    if (isStaffSupport) {
      const status = sanitizeText(req.query.status || 'all', 40);
      const category = sanitizeText(req.query.category || 'all', 40);
      const priority = sanitizeText(req.query.priority || 'all', 20);
      const search = sanitizeText(req.query.search || '', 100).toLowerCase();
      const range = sanitizeText(req.query.range || 'all', 20);
      const startMs = getSupportRangeStartMs(range);

      if (status !== 'all') tickets = tickets.filter((t) => t.status === status);
      if (category !== 'all') tickets = tickets.filter((t) => t.category === category);
      if (priority !== 'all') tickets = tickets.filter((t) => t.priority === priority);
      if (startMs) {
        tickets = tickets.filter((t) => new Date(t.createdAt).getTime() >= startMs);
      }
      if (search) {
        tickets = tickets.filter((t) => {
          const numMatch = (t.ticketNumber || '').toLowerCase().includes(search);
          const subMatch = (t.subject || '').toLowerCase().includes(search);
          const nameMatch = (t.customer?.fullName || t.guestName || '').toLowerCase().includes(search);
          const emailMatch = (t.customer?.email || t.guestEmail || '').toLowerCase().includes(search);
          return numMatch || subMatch || nameMatch || emailMatch;
        });
      }
    }

    return res.json({ tickets, summary });
  } catch (err) {
    return next(err);
  }
}

export async function getSupportTicket(req, res, next) {
  try {
    const isStaffSupport =
      req.userRole === 'super_admin' ||
      req.userRole === 'general_manager' ||
      (req.userPermissions || []).includes('support.read');

    const where = isStaffSupport
      ? { id: req.params.id }
      : { id: req.params.id, userId: req.user.id };

    const ticket = await SupportTicket.findOne({
      where,
      include: [
        { model: User, as: 'customer', attributes: ['id', 'fullName', 'email', 'phone'] },
        { model: User, as: 'assignee', attributes: ['id', 'fullName', 'role'] },
        { model: Order, as: 'order', attributes: ['id', 'orderStatus', 'paymentStatus', 'totalCostCents'] },
        { model: Product, as: 'product', attributes: ['id', 'name'] },
        {
          model: SupportMessage,
          as: 'messages',
          where: isStaffSupport ? undefined : { isInternalNote: false },
          required: false
        }
      ],
      order: [[{ model: SupportMessage, as: 'messages' }, 'createdAt', 'ASC']]
    });

    if (!ticket) {
      return res.status(404).json({ error: 'Support ticket not found.' });
    }

    return res.json(ticket);
  } catch (err) {
    return next(err);
  }
}

export async function addSupportMessage(req, res, next) {
  try {
    const isStaffSupport =
      req.userRole === 'super_admin' ||
      req.userRole === 'general_manager' ||
      (req.userPermissions || []).includes('support.reply');

    const ticket = await SupportTicket.findOne({
      where: isStaffSupport
        ? { id: req.params.id }
        : { id: req.params.id, userId: req.user.id }
    });

    if (!ticket) {
      return res.status(404).json({ error: 'Support ticket not found.' });
    }

    const message = sanitizeText(req.body?.message, 3000);
    if (message.length < 2) {
      return res.status(400).json({ error: 'Reply message cannot be empty.' });
    }

    const isInternalNote = isStaffSupport && Boolean(req.body?.isInternalNote);

    const msgRow = await sequelize.transaction(async (transaction) => {
      const created = await SupportMessage.create(
        {
          ticketId: ticket.id,
          senderId: req.user.id,
          senderName: req.user.fullName,
          senderRole: req.userRole,
          message,
          isInternalNote
        },
        { transaction }
      );

      if (!isInternalNote) {
        ticket.status = isStaffSupport ? 'Waiting for Customer' : 'Open';
        await ticket.save({ transaction });
      }

      return created;
    });

    if (!isInternalNote && isStaffSupport && ticket.userId) {
      await notifyUser({
        userId: ticket.userId,
        type: 'SUPPORT_REPLY',
        title: `Reply on ${ticket.ticketNumber}`,
        message: `${req.user.fullName} replied to your support ticket "${ticket.subject}".`,
        link: '/support'
      });
    } else if (!isStaffSupport && ticket.assignedTo) {
      await notifyUser({
        userId: ticket.assignedTo,
        type: 'SUPPORT_CUSTOMER_REPLY',
        title: `Customer Reply on ${ticket.ticketNumber}`,
        message: `${req.user.fullName} replied to "${ticket.subject}".`,
        link: '/admin/support'
      });
    }

    return res.status(201).json(msgRow);
  } catch (err) {
    return next(err);
  }
}

export async function manageSupportTicket(req, res, next) {
  try {
    const ticket = await SupportTicket.findByPk(req.params.id);
    if (!ticket) {
      return res.status(404).json({ error: 'Support ticket not found.' });
    }

    const { status, assignedTo, escalatedTo, priority } = req.body;
    const prevStatus = ticket.status;

    if (status !== undefined) {
      if (!TICKET_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid ticket status.' });
      }
      ticket.status = status;
    }

    if (priority !== undefined && ['Low', 'Normal', 'High', 'Urgent'].includes(priority)) {
      ticket.priority = priority;
    }

    if (assignedTo !== undefined) {
      if (assignedTo === null || assignedTo === '') {
        ticket.assignedTo = null;
      } else {
        const staff = await User.findOne({
          where: {
            id: assignedTo,
            role: { [Op.in]: ['support_staff', 'support_manager', 'general_manager', 'super_admin'] },
            accountStatus: 'active'
          }
        });
        if (!staff) {
          return res.status(400).json({ error: 'Assignee must be an active support staff or manager.' });
        }
        ticket.assignedTo = staff.id;
        if (ticket.status === 'New' || ticket.status === 'Open') {
          ticket.status = 'Assigned';
        }
        await notifyUser({
          userId: staff.id,
          type: 'SUPPORT_ASSIGNED',
          title: `Ticket Assigned: ${ticket.ticketNumber}`,
          message: ticket.subject,
          link: '/admin/support'
        });
      }
    }

    if (escalatedTo !== undefined) {
      if (escalatedTo === 'general_manager' || escalatedTo === 'super_admin') {
        ticket.escalatedTo = escalatedTo;
        ticket.status = 'Waiting for Management';
        await notifyRole({
          roleTarget: escalatedTo,
          type: 'SUPPORT_ESCALATION',
          title: `Escalated Ticket ${ticket.ticketNumber}`,
          message: `${ticket.subject} escalated by ${req.user.fullName}.`,
          link: '/admin/support'
        });
      } else if (escalatedTo === null || escalatedTo === '') {
        ticket.escalatedTo = null;
      }
    }

    await ticket.save();

    await recordActivity({
      user: req.user,
      action: 'SUPPORT_TICKET_UPDATED',
      entityType: 'SupportTicket',
      entityId: ticket.id,
      previousValues: { status: prevStatus },
      newValues: { status: ticket.status, assignedTo: ticket.assignedTo, escalatedTo: ticket.escalatedTo }
    });

    return getSupportTicket(req, res, next);
  } catch (err) {
    return next(err);
  }
}

export async function listSupportStaff(req, res, next) {
  try {
    const staff = await User.findAll({
      where: {
        role: { [Op.in]: ['support_staff', 'support_manager', 'general_manager', 'super_admin'] },
        accountStatus: 'active'
      },
      attributes: ['id', 'fullName', 'email', 'role']
    });
    return res.json(staff);
  } catch (err) {
    return next(err);
  }
}

export async function forwardTicketRefundRequest(req, res, next) {
  try {
    const ticket = await SupportTicket.findByPk(req.params.id, {
      include: [{ model: Order, as: 'order' }]
    });
    if (!ticket) {
      return res.status(404).json({ error: 'Support ticket not found.' });
    }
    if (!ticket.orderId || !ticket.order) {
      return res.status(400).json({ error: 'This ticket is not linked to an order.' });
    }
    if (!ticket.userId) {
      return res.status(400).json({ error: 'Only registered customer orders can be forwarded as refund requests.' });
    }

    const requestType = ['Refund', 'Return', 'Exchange'].includes(req.body?.requestType)
      ? req.body.requestType
      : 'Refund';
    const reason = sanitizeText(req.body?.reason || `Forwarded from support ticket ${ticket.ticketNumber}`, 500);
    const parsedAmt = req.body?.amountCents !== undefined ? parsePositiveInt(req.body.amountCents) : ticket.order.totalCostCents;
    const amountCents = Math.min(parsedAmt || ticket.order.totalCostCents, ticket.order.totalCostCents);

    if (!amountCents || amountCents <= 0) {
      return res.status(400).json({ error: 'Valid refund amount is required.' });
    }

    const payment = await Payment.findOne({ where: { orderId: ticket.order.id } });

    const created = await sequelize.transaction(async (transaction) => {
      const reqRow = await RefundRequest.create(
        {
          orderId: ticket.order.id,
          paymentId: payment?.id || null,
          userId: ticket.userId,
          requestType,
          amountCents,
          reason,
          status: 'Pending'
        },
        { transaction }
      );

      await SupportMessage.create(
        {
          ticketId: ticket.id,
          senderId: req.user.id,
          senderName: req.user.fullName,
          senderRole: req.userRole,
          message: `Forwarded ${requestType} request ($${(amountCents / 100).toFixed(2)}) for order #${ticket.order.id.slice(0, 8)} to Finance Department. Reason: ${reason}`,
          isInternalNote: true
        },
        { transaction }
      );

      return reqRow;
    });

    await Promise.all([
      notifyRole({
        roleTarget: 'finance_manager',
        type: 'REFUND_REQUEST',
        title: `Support Forwarded ${requestType}`,
        message: `Ticket ${ticket.ticketNumber} forwarded a ${requestType.toLowerCase()} request for order #${ticket.order.id.slice(0, 8)}.`,
        link: '/admin/finance'
      }),
      notifyRole({
        roleTarget: 'finance_staff',
        type: 'REFUND_REQUEST',
        title: `Support Forwarded ${requestType}`,
        message: `Ticket ${ticket.ticketNumber} forwarded a ${requestType.toLowerCase()} request for order #${ticket.order.id.slice(0, 8)}.`,
        link: '/admin/finance'
      })
    ]);

    await recordActivity({
      user: req.user,
      action: 'SUPPORT_FORWARDED_REFUND',
      entityType: 'RefundRequest',
      entityId: created.id,
      newValues: { ticketId: ticket.id, orderId: ticket.order.id, requestType, amountCents },
      reason
    });

    return res.status(201).json({
      refundRequest: created,
      message: `${requestType} request forwarded to Finance for authorized review.`
    });
  } catch (err) {
    return next(err);
  }
}
