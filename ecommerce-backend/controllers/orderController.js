import {
  sequelize,
  Order,
  OrderItem,
  OrderStatusHistory,
  Payment,
  RefundRequest,
  DeliveryAssignment,
  DeliveryDispute,
  Product,
  ProductVariant,
  DeliveryOption,
  CartItem,
  User,
  DeliveryZone,
  DeliveryTimeSlot,
  DeliveryBooking,
  Category,
  ProductAttribute
} from '../models/index.js';
import { ORDER_STATUSES, PAYMENT_METHODS } from '../models/Order.js';
import { getOrCreateCart } from '../utils/cartHelper.js';
import { parseNonNegativeInt, parsePositiveInt, sanitizeText } from '../utils/validation.js';
import { adjustProductStock, adjustVariantStock, syncProductVariantStock } from '../services/inventoryService.js';
import { dateTimeInZoneToEpoch } from '../services/deliveryScheduleService.js';
import { validateAndReserveDelivery } from './deliveryScheduleController.js';
import { recordActivity } from '../services/auditService.js';
import { notifyRole, notifyUser } from '../services/notificationService.js';

export const ALLOWED_ORDER_TRANSITIONS = {
  Pending: ['Confirmed', 'Processing', 'Cancelled'],
  Confirmed: ['Processing', 'Packed', 'Cancelled'],
  Processing: ['Packed', 'Cancelled'],
  Packed: ['Ready for Dispatch', 'Cancelled'],
  'Ready for Dispatch': ['Assigned for Delivery'],
  'Assigned for Delivery': ['Out for Delivery', 'Delivery Failed'],
  'Out for Delivery': ['Delivery Failed'],
  'Delivery Failed': ['Assigned for Delivery', 'Returned', 'Cancelled'],
  Delivered: ['Returned'],
  Cancelled: [],
  Returned: []
};

function formatOrderResponse(order, expandProducts) {
  const plain = order.toJSON();
  const items = Array.isArray(plain.items) ? plain.items : [];

  if (expandProducts && items.length > 0) {
    plain.products = items.map((item) => ({
      productId: item.productId,
      variantId: item.variantId || null,
      sku: item.skuAtPurchase || null,
      attributes: item.attributesAtPurchase || {},
      quantity: item.quantity,
      priceAtPurchaseCents: item.priceAtPurchaseCents,
      lineTotalCents: item.lineTotalCents ?? item.priceAtPurchaseCents * item.quantity,
      estimatedDeliveryTimeMs: item.estimatedDeliveryTimeMs,
      product: {
        id: item.productId,
        name: item.productName,
        image: item.productImage,
        priceCents: item.priceAtPurchaseCents,
        sku: item.skuAtPurchase || null,
        attributes: item.attributesAtPurchase || {}
      }
    }));
  }

  return plain;
}

export async function listCustomerOrders(req, res, next) {
  try {
    const expand = req.query.expand;
    const orders = await Order.unscoped().findAll({
      where: { userId: req.user.id },
      include: [
        { model: OrderItem, as: 'items', include: [{ model: Product, as: 'product' }] },
        { model: OrderStatusHistory, as: 'statusHistory', order: [['createdAt', 'ASC']] },
        { model: DeliveryAssignment, as: 'deliveryAssignment' },
        { model: Payment, as: 'payments' },
        { model: RefundRequest, as: 'refundRequests' },
        { model: DeliveryDispute, as: 'disputes' }
      ],
      order: [['orderTimeMs', 'DESC']]
    });

    return res.json(orders.map((order) => formatOrderResponse(order, expand === 'products')));
  } catch (err) {
    return next(err);
  }
}

export async function getCustomerOrder(req, res, next) {
  try {
    const { orderId } = req.params;
    const expand = req.query.expand;
    const canReadAll = req.userRole === 'super_admin' || (req.userPermissions || []).includes('orders.read');

    const where = canReadAll ? { id: orderId } : { id: orderId, userId: req.user.id };

    const order = await Order.findOne({
      where,
      include: [
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email', 'phone'] },
        { model: OrderItem, as: 'items', include: [{ model: Product, as: 'product' }] },
        { model: OrderStatusHistory, as: 'statusHistory' },
        { model: DeliveryAssignment, as: 'deliveryAssignment', include: [{ model: User, as: 'driver', attributes: ['id', 'fullName', 'phone'] }] },
        { model: Payment, as: 'payments' },
        { model: RefundRequest, as: 'refundRequests' },
        { model: DeliveryDispute, as: 'disputes' }
      ]
    });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    return res.json(formatOrderResponse(order, expand === 'products'));
  } catch (err) {
    return next(err);
  }
}

export async function createCustomerOrder(req, res, next) {
  try {
    let deliveryName = sanitizeText(req.body?.deliveryName || req.user.fullName, 120);
    let deliveryAddress = sanitizeText(
      req.body?.deliveryAddress || req.user.shippingAddress || '',
      500
    );
    let deliveryPhone = sanitizeText(req.body?.deliveryPhone || req.user.phone || '', 30);
    const deliveryNotes = sanitizeText(req.body?.deliveryNotes || '', 500);
    const paymentMethod = PAYMENT_METHODS.includes(req.body?.paymentMethod)
      ? req.body.paymentMethod
      : 'Cash on Delivery';
    const paymentReference = sanitizeText(req.body?.paymentReference || '', 120);

    if (!deliveryName || deliveryName.length < 2) {
      return res.status(400).json({ error: 'Delivery recipient name is required.' });
    }
    const createdOrder = await sequelize.transaction(async (transaction) => {
      const cart = await getOrCreateCart(req, { createIfMissing: false });
      if (!cart) {
        const err = new Error('Cart is empty');
        err.statusCode = 400;
        throw err;
      }

      const cartItems = await CartItem.findAll({
        where: { cartId: cart.id },
        transaction
      });

      if (cartItems.length === 0) {
        const err = new Error('Cart is empty');
        err.statusCode = 400;
        throw err;
      }

      let subtotalCents = 0;
      let shippingCents = 0;
      const now = Date.now();
      const orderItemsPayload = [];
      const orderProductsJson = [];
      const deliveryConfigured = (await DeliveryZone.count({ where: { isActive: true }, transaction })) > 0
        && (await DeliveryTimeSlot.count({ where: { isActive: true }, transaction })) > 0;

      for (const item of cartItems) {
        const product = await Product.findByPk(item.productId, {
          transaction,
          lock: transaction.LOCK.UPDATE
        });

        if (!product || !product.isActive || ['Inactive', 'Discontinued', 'Coming Soon'].includes(product.availabilityStatus)) {
          const err = new Error(`"${product?.name || 'Product'}" is not available for purchase right now.`);
          err.statusCode = 400;
          throw err;
        }

        const activeVariantCount = await ProductVariant.count({ where: { productId: product.id, isActive: true }, transaction });
        let variant = null;
        if (item.variantId) {
          variant = await ProductVariant.findOne({
            where: { id: item.variantId, productId: product.id, isActive: true },
            transaction,
            lock: transaction.LOCK.UPDATE
          });
          if (!variant) {
            const err = new Error(`A selected variation for "${product.name}" is no longer available.`);
            err.statusCode = 400;
            throw err;
          }
        } else if (activeVariantCount > 0) {
          const err = new Error(`Choose a variation for "${product.name}" again before checkout.`);
          err.statusCode = 409;
          throw err;
        }

        const inventory = variant || product;
        const availableStock = inventory.stockQuantity;
        const canBackorder = !variant && product.allowBackorder;
        if (availableStock < item.quantity && !canBackorder) {
          const err = new Error(`Insufficient stock for "${product.name}"${variant ? ` (${variant.sku})` : ''}. Available: ${availableStock}.`);
          err.statusCode = 400;
          throw err;
        }

        const deliveryOption = deliveryConfigured ? null : await DeliveryOption.findByPk(item.deliveryOptionId, { transaction });
        if (!deliveryConfigured && !deliveryOption) {
          const err = new Error(`Invalid delivery option: ${item.deliveryOptionId}`);
          err.statusCode = 400;
          throw err;
        }

        const unitPriceCents = inventory.discountPriceCents !== null
          && inventory.discountPriceCents !== undefined
          && inventory.discountPriceCents < inventory.priceCents
          ? inventory.discountPriceCents
          : inventory.priceCents;

        subtotalCents += unitPriceCents * item.quantity;
        if (deliveryOption) shippingCents += deliveryOption.priceCents;

        if (availableStock >= item.quantity) {
          if (variant) {
            await adjustVariantStock({
              variant,
              delta: -item.quantity,
              movementType: 'Sale',
              referenceType: 'Order',
              reason: 'Customer order placed',
              performedBy: req.user.id,
              transaction
            });
            variant.reservedQuantity = (variant.reservedQuantity || 0) + item.quantity;
            await variant.save({ transaction });
            await syncProductVariantStock(product.id, transaction);
          } else {
            await adjustProductStock({
              product,
              delta: -item.quantity,
              movementType: 'Sale',
              referenceType: 'Order',
              reason: 'Customer order placed',
              performedBy: req.user.id,
              transaction
            });
            product.reservedQuantity = (product.reservedQuantity || 0) + item.quantity;
            await product.save({ transaction });
          }
        }

        const category = variant && product.categoryId
          ? await Category.findByPk(product.categoryId, {
              transaction,
              include: [{ model: ProductAttribute, as: 'productAttributes', attributes: ['id', 'name', 'unit'] }]
            })
          : null;
        const attributesSnapshot = variant
          ? Object.fromEntries((category?.productAttributes || [])
              .filter((attribute) => Object.hasOwn(variant.attributeValues || {}, attribute.id))
              .map((attribute) => [attribute.id, {
                name: attribute.name,
                unit: attribute.unit,
                value: variant.attributeValues[attribute.id]
              }]))
          : {};

        orderItemsPayload.push({
          productId: product.id,
          variantId: variant?.id || null,
          skuAtPurchase: variant?.sku || null,
          attributesAtPurchase: attributesSnapshot,
          lineTotalCents: unitPriceCents * item.quantity,
          productName: product.name,
          productImage: variant?.image || product.image,
          quantity: item.quantity,
          priceAtPurchaseCents: unitPriceCents,
          deliveryOptionId: deliveryOption?.id || null,
          estimatedDeliveryTimeMs: deliveryOption ? now + deliveryOption.deliveryDays * 24 * 60 * 60 * 1000 : 0
        });

        orderProductsJson.push({
          productId: product.id,
          variantId: variant?.id || null,
          sku: variant?.sku || null,
          attributes: attributesSnapshot,
          quantity: item.quantity,
          priceAtPurchaseCents: unitPriceCents,
          lineTotalCents: unitPriceCents * item.quantity,
          estimatedDeliveryTimeMs: deliveryOption ? now + deliveryOption.deliveryDays * 24 * 60 * 60 * 1000 : 0
        });
      }

      const scheduledDelivery = await validateAndReserveDelivery({
        addressId: req.body?.addressId,
        deliveryDate: req.body?.deliveryDate,
        timeSlotId: req.body?.timeSlotId,
        userId: req.user.id,
        cartId: cart.id,
        subtotalCents,
        transaction
      });
      if (scheduledDelivery.configured) {
        shippingCents = scheduledDelivery.feeCents;
        deliveryName = scheduledDelivery.addressSnapshot.recipientName;
        deliveryPhone = scheduledDelivery.addressSnapshot.phone;
        deliveryAddress = [
          scheduledDelivery.addressSnapshot.street,
          scheduledDelivery.addressSnapshot.houseNumber,
          scheduledDelivery.addressSnapshot.building,
          scheduledDelivery.addressSnapshot.area,
          scheduledDelivery.addressSnapshot.city,
          scheduledDelivery.addressSnapshot.region,
          scheduledDelivery.addressSnapshot.country
        ].filter(Boolean).join(', ');
      } else if (deliveryAddress.length < 5) {
        const err = new Error('Please provide a valid delivery address (at least 5 characters).');
        err.statusCode = 400;
        throw err;
      }

      const estimatedDeliveryTimeMs = scheduledDelivery.configured
        ? dateTimeInZoneToEpoch(scheduledDelivery.date, scheduledDelivery.slot.startMinute, scheduledDelivery.zone.timeZone || 'UTC')
        : null;
      if (scheduledDelivery.configured) {
        for (const payload of orderItemsPayload) {
          payload.estimatedDeliveryTimeMs = estimatedDeliveryTimeMs;
          payload.deliveryDate = scheduledDelivery.date;
          payload.deliveryStartMinute = scheduledDelivery.slot.startMinute;
          payload.deliveryEndMinute = scheduledDelivery.slot.endMinute;
        }
        for (const payload of orderProductsJson) payload.estimatedDeliveryTimeMs = estimatedDeliveryTimeMs;
      }

      const beforeTaxCents = subtotalCents + shippingCents;
      const taxCents = Math.round(beforeTaxCents * 0.1);
      const totalCostCents = beforeTaxCents + taxCents;

      const order = await Order.create(
        {
          userId: req.user.id,
          orderTimeMs: now,
          subtotalCents,
          shippingCents,
          taxCents,
          totalCostCents,
          orderStatus: 'Pending',
          paymentStatus: 'Pending',
          paymentMethod,
          paymentReference: paymentReference || null,
          deliveryName,
          deliveryAddress: deliveryAddress || null,
          deliveryPhone: deliveryPhone || null,
          deliveryNotes: deliveryNotes || null,
          addressIdAtPurchase: scheduledDelivery.configured ? scheduledDelivery.address.id : null,
          deliveryAddressSnapshot: scheduledDelivery.configured
            ? scheduledDelivery.addressSnapshot
            : { addressText: deliveryAddress || null, recipientName: deliveryName, phone: deliveryPhone || null },
          deliveryDate: scheduledDelivery.configured ? scheduledDelivery.date : null,
          deliveryStartMinute: scheduledDelivery.configured ? scheduledDelivery.slot.startMinute : null,
          deliveryEndMinute: scheduledDelivery.configured ? scheduledDelivery.slot.endMinute : null,
          deliveryTimeZone: scheduledDelivery.configured ? scheduledDelivery.zone.timeZone || 'UTC' : null,
          deliveryZoneId: scheduledDelivery.configured ? scheduledDelivery.zone.id : null,
          deliveryTimeSlotId: scheduledDelivery.configured ? scheduledDelivery.slot.id : null,
          deliverySnapshot: scheduledDelivery.configured ? scheduledDelivery.snapshot : {},
          products: orderProductsJson
        },
        { transaction }
      );

      for (const itemPayload of orderItemsPayload) {
        await OrderItem.create(
          {
            ...itemPayload,
            orderId: order.id
          },
          { transaction }
        );
      }

      if (scheduledDelivery.configured) {
        await DeliveryBooking.create({
          orderId: order.id,
          timeSlotId: scheduledDelivery.slot.id,
          zoneId: scheduledDelivery.zone.id,
          deliveryDate: scheduledDelivery.date,
          capacityUnits: 1,
          status: 'confirmed',
          feeCents: scheduledDelivery.feeCents
        }, { transaction });
      }

      await OrderStatusHistory.create(
        {
          orderId: order.id,
          previousStatus: null,
          newStatus: 'Pending',
          changedBy: req.user.id,
          reason: 'Order placed by customer'
        },
        { transaction }
      );

      await Payment.create(
        {
          orderId: order.id,
          userId: req.user.id,
          amountCents: totalCostCents,
          paymentMethod,
          status: 'Pending',
          transactionReference: paymentReference || null
        },
        { transaction }
      );

      await DeliveryAssignment.create(
        {
          orderId: order.id,
          status: 'Pending Assignment',
          deliveryFeeCents: shippingCents
        },
        { transaction }
      );

      await CartItem.destroy({
        where: { cartId: cart.id },
        transaction
      });

      return order;
    });

    await notifyUser({
      userId: req.user.id,
      type: 'ORDER_PLACED',
      title: 'Order Received',
      message: `Your order #${createdOrder.id.slice(0, 8)} has been received and is pending confirmation.`,
      link: '/orders'
    });

    await notifyRole({
      roleTarget: 'order_staff',
      type: 'NEW_ORDER',
      title: 'New Customer Order',
      message: `Order #${createdOrder.id.slice(0, 8)} placed by ${req.user.fullName}.`,
      link: `/admin/orders/${createdOrder.id}`
    });

    if (createdOrder.paymentMethod !== 'Cash on Delivery') {
      await notifyRole({
        roleTarget: 'finance_staff',
        type: 'PAYMENT_PENDING',
        title: 'Payment Verification Required',
        message: `Order #${createdOrder.id.slice(0, 8)} uses ${createdOrder.paymentMethod}.`,
        link: '/admin/finance'
      });
    }

    await recordActivity({
      user: req.user,
      action: 'ORDER_CREATED',
      entityType: 'Order',
      entityId: createdOrder.id,
      newValues: { totalCostCents: createdOrder.totalCostCents, paymentMethod: createdOrder.paymentMethod }
    });

    const fullOrder = await Order.findByPk(createdOrder.id, {
      include: [
        { model: OrderItem, as: 'items', include: [{ model: Product, as: 'product' }] },
        { model: OrderStatusHistory, as: 'statusHistory' },
        { model: DeliveryAssignment, as: 'deliveryAssignment' },
        { model: Payment, as: 'payments' }
      ]
    });

    return res.status(201).json(formatOrderResponse(fullOrder, true));
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return next(err);
  }
}

export async function cancelCustomerOrder(req, res, next) {
  try {
    const order = await Order.findOne({
      where: { id: req.params.orderId, userId: req.user.id },
      include: [{ model: OrderItem, as: 'items' }]
    });
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const cancellable = ['Pending', 'Confirmed', 'Processing'];
    if (!cancellable.includes(order.orderStatus)) {
      return res.status(400).json({
        error: `Orders in "${order.orderStatus}" status can no longer be cancelled directly. Please submit a support or return request.`
      });
    }

    const reason = sanitizeText(req.body?.reason || 'Cancelled by customer', 400);
    const previousStatus = order.orderStatus;

    await sequelize.transaction(async (transaction) => {
      for (const item of order.items || []) {
        if (item.variantId) {
          const variant = await ProductVariant.findByPk(item.variantId, {
            transaction,
            lock: transaction.LOCK.UPDATE
          });
          if (variant) {
            await adjustVariantStock({
              variant,
              delta: item.quantity,
              movementType: 'CancellationRestore',
              referenceType: 'Order',
              referenceId: order.id,
              reason,
              performedBy: req.user.id,
              transaction
            });
            variant.reservedQuantity = Math.max(0, (variant.reservedQuantity || 0) - item.quantity);
            await variant.save({ transaction });
            await syncProductVariantStock(variant.productId, transaction);
          }
        } else if (item.productId) {
          const prod = await Product.findByPk(item.productId, {
            transaction,
            lock: transaction.LOCK.UPDATE
          });
          if (prod) {
            await adjustProductStock({
              product: prod,
              delta: item.quantity,
              movementType: 'CancellationRestore',
              referenceType: 'Order',
              referenceId: order.id,
              reason,
              performedBy: req.user.id,
              transaction
            });
            prod.reservedQuantity = Math.max(0, (prod.reservedQuantity || 0) - item.quantity);
            await prod.save({ transaction });
          }
        }
      }

      order.orderStatus = 'Cancelled';
      order.cancellationReason = reason;
      order.cancelledAt = new Date();
      await order.save({ transaction });

      await OrderStatusHistory.create(
        {
          orderId: order.id,
          previousStatus,
          newStatus: 'Cancelled',
          changedBy: req.user.id,
          reason
        },
        { transaction }
      );

      await DeliveryAssignment.update(
        { status: 'Returned', notes: 'Order cancelled by customer' },
        { where: { orderId: order.id }, transaction }
      );
      await DeliveryBooking.update(
        { status: 'cancelled' },
        { where: { orderId: order.id, status: 'confirmed' }, transaction }
      );
    });

    await notifyRole({
      roleTarget: 'order_staff',
      type: 'ORDER_CANCELLED',
      title: 'Order Cancelled by Customer',
      message: `Order #${order.id.slice(0, 8)} was cancelled by ${req.user.fullName}.`,
      link: `/admin/orders/${order.id}`
    });

    await recordActivity({
      user: req.user,
      action: 'ORDER_CANCELLED_BY_CUSTOMER',
      entityType: 'Order',
      entityId: order.id,
      previousValues: { orderStatus: previousStatus },
      newValues: { orderStatus: 'Cancelled' },
      reason
    });

    return res.json({ message: 'Order cancelled successfully.', orderStatus: 'Cancelled' });
  } catch (err) {
    return next(err);
  }
}

export async function createCustomerRefundRequest(req, res, next) {
  try {
    const order = await Order.findOne({
      where: { id: req.params.orderId, userId: req.user.id },
      include: [{ model: Payment, as: 'payments' }]
    });
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const requestType = ['Refund', 'Return', 'Exchange'].includes(req.body?.requestType)
      ? req.body.requestType
      : 'Refund';
    const reason = sanitizeText(req.body?.reason, 1000);
    if (reason.length < 5) {
      return res.status(400).json({ error: 'Please explain the reason for your request (at least 5 characters).' });
    }

    const requestedAmount = req.body?.amountCents !== undefined
      ? parseNonNegativeInt(req.body.amountCents)
      : order.totalCostCents;
    if (requestedAmount === null || requestedAmount > order.totalCostCents) {
      return res.status(400).json({ error: 'Requested amount cannot exceed order total.' });
    }

    const payment = (order.payments || [])[0] || null;
    const refundReq = await RefundRequest.create({
      orderId: order.id,
      paymentId: payment?.id || null,
      userId: req.user.id,
      requestType,
      amountCents: requestedAmount,
      reason,
      status: 'Pending'
    });

    await notifyRole({
      roleTarget: 'finance_staff',
      type: 'REFUND_REQUEST',
      title: `New ${requestType} Request`,
      message: `${req.user.fullName} requested a ${requestType.toLowerCase()} for order #${order.id.slice(0, 8)}.`,
      link: '/admin/finance'
    });
    await notifyRole({
      roleTarget: 'general_manager',
      type: 'REFUND_REQUEST',
      title: `New ${requestType} Request`,
      message: `${req.user.fullName} requested a ${requestType.toLowerCase()} for order #${order.id.slice(0, 8)}.`,
      link: '/admin/finance'
    });

    await recordActivity({
      user: req.user,
      action: 'REFUND_REQUEST_CREATED',
      entityType: 'RefundRequest',
      entityId: refundReq.id,
      newValues: { orderId: order.id, requestType, amountCents: requestedAmount },
      reason
    });

    return res.status(201).json(refundReq);
  } catch (err) {
    return next(err);
  }
}

export async function listManageOrders(req, res, next) {
  try {
    const search = sanitizeText(req.query.search || '', 100).toLowerCase();
    const status = sanitizeText(req.query.status || 'all', 40);
    const paymentStatus = sanitizeText(req.query.paymentStatus || 'all', 40);
    const page = parsePositiveInt(req.query.page) || 1;
    const limit = Math.min(parsePositiveInt(req.query.limit) || 20, 100);

    const allOrders = await Order.unscoped().findAll({
      include: [
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email', 'phone'] },
        { model: OrderItem, as: 'items', include: [{ model: Product, as: 'product' }] },
        { model: DeliveryAssignment, as: 'deliveryAssignment', include: [{ model: User, as: 'driver', attributes: ['id', 'fullName'] }] }
      ],
      order: [['orderTimeMs', 'DESC']]
    });

    const summary = {
      totalOrders: allOrders.length,
      pendingCount: allOrders.filter((o) => o.orderStatus === 'Pending').length,
      inProgressCount: allOrders.filter((o) => ['Confirmed', 'Processing', 'Packed'].includes(o.orderStatus)).length,
      readyForDispatchCount: allOrders.filter((o) => o.orderStatus === 'Ready for Dispatch').length,
      outForDeliveryCount: allOrders.filter((o) => ['Assigned for Delivery', 'Out for Delivery'].includes(o.orderStatus)).length,
      deliveredCount: allOrders.filter((o) => o.orderStatus === 'Delivered').length,
      cancelledOrFailedCount: allOrders.filter((o) => ['Cancelled', 'Delivery Failed', 'Returned'].includes(o.orderStatus)).length
    };

    let orders = allOrders;
    if (status && status !== 'all' && ORDER_STATUSES.includes(status)) {
      orders = orders.filter((o) => o.orderStatus === status);
    }
    if (paymentStatus && paymentStatus !== 'all') {
      orders = orders.filter((o) => o.paymentStatus === paymentStatus);
    }

    if (search) {
      orders = orders.filter((o) => {
        const idMatch = o.id.toLowerCase().includes(search);
        const nameMatch = (o.user?.fullName || o.deliveryName || '').toLowerCase().includes(search);
        const emailMatch = (o.user?.email || '').toLowerCase().includes(search);
        return idMatch || nameMatch || emailMatch;
      });
    }

    const total = orders.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;

    return res.json({
      orders: orders.slice(offset, offset + limit),
      total,
      page,
      totalPages,
      summary
    });
  } catch (err) {
    return next(err);
  }
}

export async function getManageOrder(req, res, next) {
  try {
    const order = await Order.findByPk(req.params.id, {
      include: [
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email', 'phone', 'shippingAddress'] },
        { model: OrderItem, as: 'items', include: [{ model: Product, as: 'product' }] },
        {
          model: OrderStatusHistory,
          as: 'statusHistory',
          include: [{ model: User, as: 'actor', attributes: ['id', 'fullName', 'role'] }]
        },
        { model: Payment, as: 'payments' },
        { model: RefundRequest, as: 'refundRequests' },
        {
          model: DeliveryAssignment,
          as: 'deliveryAssignment',
          include: [{ model: User, as: 'driver', attributes: ['id', 'fullName', 'email', 'phone'] }]
        },
        { model: DeliveryDispute, as: 'disputes' }
      ]
    });

    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    return res.json(order);
  } catch (err) {
    return next(err);
  }
}

export async function updateManageOrderStatus(req, res, next) {
  try {
    const { orderStatus, reason } = req.body;
    const cleanReason = sanitizeText(reason || '', 400);

    const order = await Order.findByPk(req.params.id, {
      include: [{ model: OrderItem, as: 'items' }]
    });
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    if (!ORDER_STATUSES.includes(orderStatus)) {
      return res.status(400).json({ error: 'Invalid order status.' });
    }

    if (orderStatus === 'Delivered') {
      return res.status(400).json({
        error: 'Orders must be marked Delivered via OTP delivery verification or manager-authorized exception.'
      });
    }

    const previousStatus = order.orderStatus;
    if (orderStatus !== previousStatus) {
      const allowedNext = ALLOWED_ORDER_TRANSITIONS[previousStatus] || [];
      if (!allowedNext.includes(orderStatus)) {
        return res.status(400).json({
          error: `Cannot transition order from "${previousStatus}" to "${orderStatus}".`
        });
      }
    }

    await sequelize.transaction(async (transaction) => {
      if (orderStatus === 'Cancelled' && previousStatus !== 'Cancelled') {
        for (const item of order.items || []) {
          if (item.variantId) {
            const variant = await ProductVariant.findByPk(item.variantId, {
              transaction,
              lock: transaction.LOCK.UPDATE
            });
            if (variant) {
              await adjustVariantStock({
                variant,
                delta: item.quantity,
                movementType: 'CancellationRestore',
                referenceType: 'Order',
                referenceId: order.id,
                reason: cleanReason || 'Order cancelled by staff',
                performedBy: req.user.id,
                transaction
              });
              variant.reservedQuantity = Math.max(0, (variant.reservedQuantity || 0) - item.quantity);
              await variant.save({ transaction });
              await syncProductVariantStock(variant.productId, transaction);
            }
          } else if (item.productId) {
            const prod = await Product.findByPk(item.productId, {
              transaction,
              lock: transaction.LOCK.UPDATE
            });
            if (prod) {
              await adjustProductStock({
                product: prod,
                delta: item.quantity,
                movementType: 'CancellationRestore',
                referenceType: 'Order',
                referenceId: order.id,
                reason: cleanReason || 'Order cancelled by staff',
                performedBy: req.user.id,
                transaction
              });
              prod.reservedQuantity = Math.max(0, (prod.reservedQuantity || 0) - item.quantity);
              await prod.save({ transaction });
            }
          }
        }
        order.cancellationReason = cleanReason || 'Cancelled by staff';
        order.cancelledAt = new Date();
        await DeliveryBooking.update(
          { status: 'cancelled' },
          { where: { orderId: order.id, status: 'confirmed' }, transaction }
        );
      }

      order.orderStatus = orderStatus;
      await order.save({ transaction });

      if (orderStatus !== previousStatus) {
        await OrderStatusHistory.create(
          {
            orderId: order.id,
            previousStatus,
            newStatus: orderStatus,
            changedBy: req.user.id,
            reason: cleanReason || `Status updated to ${orderStatus}`
          },
          { transaction }
        );
      }

      if (orderStatus === 'Ready for Dispatch') {
        await DeliveryAssignment.findOrCreate({
          where: { orderId: order.id },
          defaults: {
            orderId: order.id,
            status: 'Pending Assignment',
            deliveryFeeCents: order.shippingCents || 0
          },
          transaction
        });
        await notifyRole({
          roleTarget: 'delivery_staff',
          type: 'ORDER_READY_DISPATCH',
          title: 'Order Ready for Dispatch',
          message: `Order #${order.id.slice(0, 8)} is packed and ready for delivery assignment.`,
          link: '/admin/delivery'
        });
      }
    });

    if (order.userId && orderStatus !== previousStatus) {
      await notifyUser({
        userId: order.userId,
        type: 'ORDER_STATUS',
        title: `Order ${orderStatus}`,
        message: `Your order #${order.id.slice(0, 8)} is now ${orderStatus}.`,
        link: '/orders'
      });
    }

    await recordActivity({
      user: req.user,
      action: 'ORDER_STATUS_UPDATED',
      entityType: 'Order',
      entityId: order.id,
      previousValues: { orderStatus: previousStatus },
      newValues: { orderStatus },
      reason: cleanReason
    });

    return getManageOrder(req, res, next);
  } catch (err) {
    return next(err);
  }
}
