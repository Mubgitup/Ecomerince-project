import express from 'express';
import { CartItem, Product, DeliveryOption } from '../models/index.js';
import { getOrCreateCart } from '../utils/cartHelper.js';
import { parsePositiveInt } from '../utils/validation.js';

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const cart = await getOrCreateCart(req, { createIfMissing: false });
    if (!cart) {
      return res.json([]);
    }

    const expand = req.query.expand;
    let cartItems = await CartItem.findAll({
      where: { cartId: cart.id }
    });

    if (expand === 'product') {
      const expanded = await Promise.all(
        cartItems.map(async (item) => {
          const product = await Product.findOne({
            where: { id: item.productId, isActive: true }
          });
          if (!product) return null;
          return {
            ...item.toJSON(),
            product
          };
        })
      );
      cartItems = expanded.filter(Boolean);
    }

    return res.json(cartItems);
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { productId, quantity } = req.body;
    const parsedQty = parsePositiveInt(quantity);

    if (!parsedQty || parsedQty > 10) {
      return res.status(400).json({ error: 'Quantity must be a whole number between 1 and 10.' });
    }

    const product = await Product.findOne({ where: { id: productId, isActive: true } });
    if (!product) {
      return res.status(404).json({ error: 'Product not found or unavailable.' });
    }

    if (product.availabilityStatus === 'Coming Soon' || product.availabilityStatus === 'Discontinued' || product.availabilityStatus === 'Inactive') {
      return res.status(400).json({ error: `${product.name} is currently "${product.availabilityStatus}" and cannot be purchased.` });
    }

    if (product.stockQuantity <= 0 && !product.allowBackorder) {
      return res.status(400).json({ error: `${product.name} is currently out of stock.` });
    }

    const cart = await getOrCreateCart(req, { createIfMissing: true });
    let cartItem = await CartItem.findOne({
      where: { cartId: cart.id, productId }
    });

    const newQuantity = (cartItem ? cartItem.quantity : 0) + parsedQty;
    if (newQuantity > product.stockQuantity && !product.allowBackorder) {
      return res.status(400).json({
        error: `Only ${product.stockQuantity} unit(s) of "${product.name}" available in stock.`
      });
    }
    if (newQuantity > 99) {
      return res.status(400).json({ error: 'Maximum cart quantity per item is 99.' });
    }

    if (cartItem) {
      cartItem.quantity = newQuantity;
      await cartItem.save();
    } else {
      cartItem = await CartItem.create({
        cartId: cart.id,
        productId,
        quantity: parsedQty,
        deliveryOptionId: '1'
      });
    }

    return res.status(201).json(cartItem);
  } catch (err) {
    return next(err);
  }
});

router.put('/:productId', async (req, res, next) => {
  try {
    const { productId } = req.params;
    const { quantity, deliveryOptionId } = req.body;

    const cart = await getOrCreateCart(req, { createIfMissing: false });
    if (!cart) {
      return res.status(404).json({ error: 'Cart item not found' });
    }

    const cartItem = await CartItem.findOne({
      where: { cartId: cart.id, productId }
    });
    if (!cartItem) {
      return res.status(404).json({ error: 'Cart item not found' });
    }

    if (quantity !== undefined) {
      const parsedQty = parsePositiveInt(quantity);
      if (!parsedQty || parsedQty > 99) {
        return res.status(400).json({ error: 'Quantity must be a whole number between 1 and 99.' });
      }
      const product = await Product.findOne({ where: { id: productId, isActive: true } });
      if (!product) {
        return res.status(404).json({ error: 'Product is no longer available.' });
      }
      if (parsedQty > product.stockQuantity && !product.allowBackorder) {
        return res.status(400).json({
          error: `Only ${product.stockQuantity} unit(s) available in stock.`
        });
      }
      cartItem.quantity = parsedQty;
    }

    if (deliveryOptionId !== undefined) {
      const deliveryOption = await DeliveryOption.findByPk(String(deliveryOptionId));
      if (!deliveryOption) {
        return res.status(400).json({ error: 'Invalid delivery option' });
      }
      cartItem.deliveryOptionId = String(deliveryOptionId);
    }

    await cartItem.save();
    return res.json(cartItem);
  } catch (err) {
    return next(err);
  }
});

router.delete('/:productId', async (req, res, next) => {
  try {
    const { productId } = req.params;
    const cart = await getOrCreateCart(req, { createIfMissing: false });
    if (!cart) {
      return res.status(404).json({ error: 'Cart item not found' });
    }

    const cartItem = await CartItem.findOne({
      where: { cartId: cart.id, productId }
    });
    if (!cartItem) {
      return res.status(404).json({ error: 'Cart item not found' });
    }

    await cartItem.destroy();
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

export default router;
