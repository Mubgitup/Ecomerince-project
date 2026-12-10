export function presentVariant(variant, definitions = []) {
  const plain = variant?.toJSON ? variant.toJSON() : { ...variant };
  const values = plain.attributeValues || {};
  plain.attributes = definitions
    .filter((definition) => Object.hasOwn(values, definition.id))
    .map((definition) => ({
      attributeId: definition.id,
      name: definition.name,
      type: definition.type,
      unit: definition.unit,
      value: values[definition.id]
    }));
  plain.availableQuantity = plain.stockQuantity || 0;
  plain.availabilityStatus = !plain.isActive
    ? 'Unavailable'
    : plain.stockQuantity <= 0
      ? 'Out of Stock'
      : plain.stockQuantity <= (plain.lowStockThreshold || 0)
        ? 'Low Stock'
        : 'In Stock';
  return plain;
}

export function presentProduct(product) {
  const plain = product?.toJSON ? product.toJSON() : { ...product };
  const definitions = (plain.category?.productAttributes || []).filter((attribute) => attribute.isActive);
  const variants = (plain.variants || [])
    .filter((variant) => variant.isActive)
    .map((variant) => presentVariant(variant, definitions));

  plain.variants = variants;
  plain.hasVariants = variants.length > 1 || variants.some((variant) => variant.attributes.length > 0);
  if (variants.length > 0) {
    const availableVariants = variants.filter((variant) => variant.stockQuantity > 0);
    const prices = variants.map((variant) => (
      variant.discountPriceCents !== null && variant.discountPriceCents < variant.priceCents
        ? variant.discountPriceCents
        : variant.priceCents
    ));
    plain.priceCents = Math.min(...prices);
    plain.discountPriceCents = null;
    plain.priceRangeCents = { min: Math.min(...prices), max: Math.max(...prices) };
    plain.stockQuantity = variants.reduce((total, variant) => total + variant.stockQuantity, 0);
    plain.reservedQuantity = variants.reduce((total, variant) => total + (variant.reservedQuantity || 0), 0);
    plain.lowStockThreshold = variants.reduce((total, variant) => total + (variant.lowStockThreshold || 0), 0);
    plain.availabilityStatus = !plain.isActive
      ? 'Inactive'
      : availableVariants.length === 0
        ? 'Out of Stock'
        : plain.stockQuantity <= plain.lowStockThreshold
          ? 'Low Stock'
          : 'In Stock';
    plain.allowBackorder = false;
  }
  return plain;
}
