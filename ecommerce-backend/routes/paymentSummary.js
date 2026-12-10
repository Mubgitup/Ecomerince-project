import express from 'express';
import { CartItem, Product, ProductVariant, DeliveryOption, DeliveryZone, DeliveryTimeSlot } from '../models/index.js';
import { getOrCreateCart } from '../utils/cartHelper.js';

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const cart = await getOrCreateCart(req, { createIfMissing: false });
    const cartItems = cart
      ? await CartItem.findAll({ where: { cartId: cart.id } })
      : [];

    let totalItems = 0;
    let productCostCents = 0;
    let shippingCostCents = 0;
    const deliveryConfigured = (await DeliveryZone.count({ where: { isActive: true } })) > 0
      && (await DeliveryTimeSlot.count({ where: { isActive: true } })) > 0;

    for (const item of cartItems) {
      const product = await Product.findOne({ where: { id: item.productId, isActive: true } });
      const variant = item.variantId
        ? await ProductVariant.findOne({ where: { id: item.variantId, productId: item.productId, isActive: true } })
        : null;
      const deliveryOption = deliveryConfigured ? null : await DeliveryOption.findByPk(item.deliveryOptionId);
      if (!product || (item.variantId && !variant) || (!deliveryConfigured && !deliveryOption)) continue;
      const priceSource = variant || product;

      const unitPrice =
        priceSource.discountPriceCents !== null &&
        priceSource.discountPriceCents !== undefined &&
        priceSource.discountPriceCents < priceSource.priceCents
          ? priceSource.discountPriceCents
          : priceSource.priceCents;

      totalItems += item.quantity;
      productCostCents += unitPrice * item.quantity;
      if (deliveryOption) shippingCostCents += deliveryOption.priceCents;
    }

    const totalCostBeforeTaxCents = productCostCents + shippingCostCents;
    const taxCents = Math.round(totalCostBeforeTaxCents * 0.1);
    const totalCostCents = totalCostBeforeTaxCents + taxCents;

    return res.json({
      totalItems,
      productCostCents,
      shippingCostCents,
      totalCostBeforeTaxCents,
      taxCents,
      totalCostCents
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
