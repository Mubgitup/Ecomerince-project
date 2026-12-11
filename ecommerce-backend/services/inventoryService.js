import {
  InventoryMovement,
  Notification,
  Product,
  ProductVariant,
  StockNotificationDelivery,
  StockNotificationEvent,
  StockNotificationSubscription
} from '../models/index.js';
import { Op } from 'sequelize';
import { processPendingStockNotificationEmails } from './stockNotificationService.js';

export function computeAvailabilityStatus(product) {
  if (!product.isActive) {
    return 'Inactive';
  }
  if (product.availabilityStatus === 'Coming Soon' || product.availabilityStatus === 'Discontinued') {
    return product.availabilityStatus;
  }
  if (product.stockQuantity <= 0) {
    return 'Out of Stock';
  }
  if (product.stockQuantity <= (product.lowStockThreshold ?? 10)) {
    return 'Low Stock';
  }
  return 'In Stock';
}

export async function adjustProductStock({
  product,
  delta,
  movementType,
  referenceType = null,
  referenceId = null,
  reason = null,
  performedBy = null,
  transaction = null
}) {
  const previousStock = product.stockQuantity;
  const newStock = previousStock + delta;
  if (newStock < 0) {
    const err = new Error(`Insufficient stock for "${product.name}". Available: ${previousStock}.`);
    err.statusCode = 400;
    throw err;
  }

  product.stockQuantity = newStock;
  product.availabilityStatus = computeAvailabilityStatus(product);
  await product.save({ transaction });

  const movement = await InventoryMovement.create(
    {
      productId: product.id,
      variantId: null,
      movementType,
      quantityDelta: delta,
      previousStock,
      newStock,
      referenceType,
      referenceId: referenceId ? String(referenceId) : null,
      reason,
      performedBy
    },
    { transaction }
  );

  if (previousStock <= 0 && newStock > 0) {
    await publishBackInStock({ product, variant: null, movement, previousStock, newStock, transaction });
  }

  return { product, movement };
}

export async function syncProductVariantStock(productId, transaction) {
  const product = await Product.findByPk(productId, {
    transaction,
    ...(transaction ? { lock: transaction.LOCK.UPDATE } : {})
  });
  if (!product) return null;
  const variants = await ProductVariant.findAll({ where: { productId, isActive: true }, attributes: ['stockQuantity', 'reservedQuantity'], transaction });
  product.stockQuantity = variants.reduce((sum, variant) => sum + variant.stockQuantity, 0);
  product.reservedQuantity = variants.reduce((sum, variant) => sum + (variant.reservedQuantity || 0), 0);
  product.availabilityStatus = computeAvailabilityStatus(product);
  await product.save({ transaction });
  return product;
}

export async function publishBackInStock({ product, variant, movement, previousStock, newStock, transaction }) {
  if (previousStock > 0 || newStock <= 0 || !movement) return null;
  const event = await StockNotificationEvent.create({
    productId: product.id,
    variantId: variant?.id || null,
    inventoryMovementId: movement.id,
    previousStock,
    newStock
  }, { transaction });

  const subscriptions = await StockNotificationSubscription.findAll({
    where: {
      productId: product.id,
      status: 'active',
      [Op.or]: variant
        ? [{ variantId: variant.id }, { variantId: null, subscriptionKey: 'product' }]
        : [{ variantId: null, subscriptionKey: 'product' }]
    },
    order: [['createdAt', 'ASC']],
    transaction,
    ...(transaction ? { lock: transaction.LOCK.UPDATE } : {})
  });

  const variantLabel = variant?.sku ? ` (${variant.sku})` : '';
  for (const subscription of subscriptions) {
    await Notification.create({
      userId: subscription.userId,
      type: 'BACK_IN_STOCK',
      title: 'Back in stock',
      message: `${product.name}${variantLabel} is available again.`,
      link: `/products/${product.id}`
    }, { transaction });
    await StockNotificationDelivery.create({
      eventId: event.id,
      subscriptionId: subscription.id,
      channel: 'in_app',
      status: 'sent',
      attempts: 1,
      sentAt: new Date()
    }, { transaction });
    // Email is recorded as pending inside the inventory transaction. It is sent
    // after commit so a slow/unconfigured mail provider cannot hold stock locks.
    await StockNotificationDelivery.create({
      eventId: event.id,
      subscriptionId: subscription.id,
      channel: 'email',
      status: 'pending',
      attempts: 0
    }, { transaction });
    await subscription.update({ status: 'notified', notifiedAt: new Date() }, { transaction });
  }

  const processEmails = () => {
    processPendingStockNotificationEmails(event.id).catch((err) => {
      console.error(`[Restock Email] Event ${event.id}:`, err.message);
    });
  };
  if (transaction && typeof transaction.afterCommit === 'function') {
    transaction.afterCommit(processEmails);
  } else if (subscriptions.length > 0) {
    processEmails();
  }
  return event;
}

export async function adjustVariantStock({
  variant,
  delta,
  movementType,
  referenceType = null,
  referenceId = null,
  reason = null,
  performedBy = null,
  transaction
}) {
  const previousStock = variant.stockQuantity;
  const newStock = previousStock + delta;
  if (newStock < 0) {
    const error = new Error(`Insufficient stock for variation "${variant.sku}". Available: ${previousStock}.`);
    error.statusCode = 400;
    throw error;
  }
  variant.stockQuantity = newStock;
  variant.availabilityStatus = !variant.isActive
    ? 'Unavailable'
    : newStock <= 0
      ? 'Out of Stock'
      : newStock <= variant.lowStockThreshold
        ? 'Low Stock'
        : 'In Stock';
  await variant.save({ transaction });
  const movement = await InventoryMovement.create({
    productId: variant.productId,
    variantId: variant.id,
    movementType,
    quantityDelta: delta,
    previousStock,
    newStock,
    referenceType,
    referenceId: referenceId ? String(referenceId) : null,
    reason,
    performedBy
  }, { transaction });

  if (previousStock <= 0 && newStock > 0) {
    const product = await Product.findByPk(variant.productId, { transaction });
    if (product) await publishBackInStock({ product, variant, movement, previousStock, newStock, transaction });
  }
  await syncProductVariantStock(variant.productId, transaction);
  return { variant, movement };
}
