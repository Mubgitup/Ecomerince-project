import { InventoryMovement } from '../models/index.js';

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

  return { product, movement };
}
