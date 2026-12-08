import express from 'express';
import { CartItem, Product, DeliveryOption } from '../models/index.js';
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

    for (const item of cartItems) {
      const product = await Product.findOne({ where: { id: item.productId, isActive: true } });
      const deliveryOption = await DeliveryOption.findByPk(item.deliveryOptionId);
      if (!product || !deliveryOption) continue;

      const unitPrice =
        product.discountPriceCents !== null &&
        product.discountPriceCents !== undefined &&
        product.discountPriceCents < product.priceCents
          ? product.discountPriceCents
          : product.priceCents;

      totalItems += item.quantity;
      productCostCents += unitPrice * item.quantity;
      shippingCostCents += deliveryOption.priceCents;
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
