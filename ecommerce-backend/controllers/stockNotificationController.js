import {
  InventoryMovement,
  Product,
  ProductVariant,
  StockNotificationDelivery,
  StockNotificationEvent,
  StockNotificationSubscription,
  User,
  sequelize
} from '../models/index.js';
import { adjustVariantStock } from '../services/inventoryService.js';
import { isEmailConfigured } from '../services/emailService.js';
import { retryStockNotificationDelivery as retryDelivery } from '../services/stockNotificationService.js';
import { INVENTORY_MOVEMENT_TYPES } from '../models/InventoryMovement.js';
import { parseNonNegativeInt, sanitizeText } from '../utils/validation.js';
import { recordActivity } from '../services/auditService.js';

export async function subscribeToStockNotification(req, res, next) {
  try {
    const productId = sanitizeText(req.body?.productId, 64);
    const variantId = req.body?.variantId ? sanitizeText(req.body.variantId, 64) : null;
    const product = await Product.findOne({ where: { id: productId, isActive: true } });
    if (!product) return res.status(404).json({ error: 'Product is not available.' });
    const variant = variantId
      ? await ProductVariant.findOne({ where: { id: variantId, productId, isActive: true } })
      : null;
    if (variantId && !variant) return res.status(404).json({ error: 'Product variation not found.' });
    if ((variant ? variant.stockQuantity : product.stockQuantity) > 0) {
      return res.status(409).json({ error: 'This item is already in stock.' });
    }

    const subscriptionKey = variant?.id || 'product';
    let subscription = await StockNotificationSubscription.findOne({
      where: { userId: req.user.id, productId, subscriptionKey, status: 'active' }
    });
    if (!subscription) {
      subscription = await StockNotificationSubscription.create({
        userId: req.user.id,
        productId,
        variantId: variant?.id || null,
        subscriptionKey,
        emailAddress: req.user.email,
        status: 'active'
      });
    }
    return res.status(201).json({ message: 'Restock notification saved to your account.', subscription });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') return res.status(409).json({ error: 'You already requested a notification for this item.' });
    return next(err);
  }
}

export async function cancelStockNotificationSubscription(req, res, next) {
  try {
    const subscription = await StockNotificationSubscription.findOne({
      where: { id: req.params.id, userId: req.user.id, status: 'active' }
    });
    if (!subscription) return res.status(404).json({ error: 'Active restock request not found.' });
    await subscription.update({ status: 'cancelled', cancelledAt: new Date() });
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

export async function listMyStockNotifications(req, res, next) {
  try {
    const subscriptions = await StockNotificationSubscription.findAll({
      where: { userId: req.user.id },
      include: [
        { model: Product, as: 'product', attributes: ['id', 'name', 'image', 'isActive'] },
        { model: ProductVariant, as: 'variant', attributes: ['id', 'sku', 'attributeValues', 'isActive'] },
        {
          model: StockNotificationDelivery,
          as: 'deliveryHistory',
          attributes: ['id', 'channel', 'status', 'attempts', 'lastError', 'sentAt', 'createdAt'],
          separate: false
        }
      ],
      order: [['createdAt', 'DESC'], [{ model: StockNotificationDelivery, as: 'deliveryHistory' }, 'createdAt', 'DESC']],
      limit: 200
    });
    return res.json(subscriptions);
  } catch (err) {
    return next(err);
  }
}

export async function listStockNotificationManagement(req, res, next) {
  try {
    const status = ['active', 'notified', 'cancelled'].includes(req.query.status) ? req.query.status : null;
    const subscriptions = await StockNotificationSubscription.findAll({
      ...(status ? { where: { status } } : {}),
      include: [
        { model: Product, as: 'product', attributes: ['id', 'name', 'image'] },
        { model: ProductVariant, as: 'variant', attributes: ['id', 'sku', 'attributeValues'] },
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email'] }
      ],
      order: [['createdAt', 'DESC']],
      limit: 500
    });
    const deliveries = await StockNotificationDelivery.findAll({
      include: [
        { model: StockNotificationEvent, as: 'event', attributes: ['id', 'productId', 'variantId', 'createdAt'] },
        { model: StockNotificationSubscription, as: 'subscription', attributes: ['id', 'emailAddress', 'status', 'userId'] }
      ],
      order: [['createdAt', 'DESC']],
      limit: 200
    });
    return res.json({ subscriptions, deliveries, emailProviderConfigured: isEmailConfigured() });
  } catch (err) {
    return next(err);
  }
}

export async function cancelManagedStockSubscription(req, res, next) {
  try {
    const subscription = await StockNotificationSubscription.findOne({ where: { id: req.params.subscriptionId, status: 'active' } });
    if (!subscription) return res.status(404).json({ error: 'Active restock request not found.' });
    await subscription.update({ status: 'cancelled', cancelledAt: new Date() });
    await recordActivity({ user: req.user, action: 'RESTOCK_SUBSCRIPTION_CANCELLED', entityType: 'StockNotificationSubscription', entityId: subscription.id, reason: 'Cancelled by inventory management' });
    return res.json({ message: 'Restock request cancelled.' });
  } catch (err) { return next(err); }
}

export async function adjustProductVariantInventory(req, res, next) {
  try {
    const variant = await ProductVariant.findByPk(req.params.variantId);
    if (!variant) return res.status(404).json({ error: 'Product variation not found.' });
    const { stockQuantity, delta, movementType, lowStockThreshold, reason } = req.body || {};
    let change = null;
    if (delta !== undefined && delta !== null && delta !== '') {
      const parsed = Number(delta);
      if (!Number.isInteger(parsed) || parsed === 0) return res.status(400).json({ error: 'Stock change must be a non-zero whole number.' });
      change = parsed;
    } else if (stockQuantity !== undefined) {
      const target = parseNonNegativeInt(stockQuantity);
      if (target === null) return res.status(400).json({ error: 'Stock must be a non-negative whole number.' });
      change = target - variant.stockQuantity;
    }
    if (lowStockThreshold !== undefined && parseNonNegativeInt(lowStockThreshold) === null) {
      return res.status(400).json({ error: 'Low-stock threshold must be a non-negative whole number.' });
    }
    const cleanReason = sanitizeText(reason || 'Manual variation inventory update', 400);
    const chosenType = INVENTORY_MOVEMENT_TYPES.includes(movementType) ? movementType : 'Adjustment';
    const updated = await sequelize.transaction(async (transaction) => {
      const locked = await ProductVariant.findByPk(variant.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (lowStockThreshold !== undefined) locked.lowStockThreshold = parseNonNegativeInt(lowStockThreshold);
      if (change !== null && change !== 0) {
        await adjustVariantStock({
          variant: locked,
          delta: change,
          movementType: chosenType,
          referenceType: 'ManualAdjustment',
          referenceId: locked.id,
          reason: cleanReason,
          performedBy: req.user.id,
          transaction
        });
      } else {
        await locked.save({ transaction });
      }
      return locked;
    });
    await recordActivity({
      user: req.user,
      action: 'VARIANT_INVENTORY_ADJUSTED',
      entityType: 'ProductVariant',
      entityId: updated.id,
      previousValues: { stockQuantity: variant.stockQuantity },
      newValues: { stockQuantity: updated.stockQuantity, movementType: chosenType },
      reason: cleanReason
    });
    return res.json(updated);
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
    return next(err);
  }
}

export async function getBackInStockHistory(req, res, next) {
  try {
    const events = await StockNotificationEvent.findAll({
      include: [
        { model: Product, as: 'product', attributes: ['id', 'name'] },
        { model: ProductVariant, as: 'variant', attributes: ['id', 'sku'] },
        { model: InventoryMovement, as: 'inventoryMovement', attributes: ['id', 'movementType', 'quantityDelta', 'createdAt'] },
        { model: StockNotificationDelivery, as: 'deliveries', include: [{ model: StockNotificationSubscription, as: 'subscription', attributes: ['emailAddress', 'status'] }] }
      ],
      order: [['createdAt', 'DESC']],
      limit: 200
    });
    return res.json(events);
  } catch (err) {
    return next(err);
  }
}

export async function retryStockNotificationDelivery(req, res, next) {
  try {
    const delivery = await retryDelivery(req.params.deliveryId);
    await recordActivity({
      user: req.user,
      action: 'STOCK_NOTIFICATION_RETRIED',
      entityType: 'StockNotificationDelivery',
      entityId: delivery.id,
      newValues: { status: delivery.status, attempts: delivery.attempts }
    });
    return res.json({
      message: 'Email notification sent.',
      delivery: {
        id: delivery.id,
        status: delivery.status,
        attempts: delivery.attempts,
        sentAt: delivery.sentAt
      }
    });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
    return next(err);
  }
}
