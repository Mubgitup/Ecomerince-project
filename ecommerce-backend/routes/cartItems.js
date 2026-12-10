import express from 'express';
import { CartItem, Category, DeliveryOption, Product, ProductAttribute, ProductVariant } from '../models/index.js';
import { getOrCreateCart } from '../utils/cartHelper.js';
import { parsePositiveInt } from '../utils/validation.js';
import { presentProduct, presentVariant } from '../services/productPresentation.js';

const router = express.Router();

function selectedVariantKey(variantId) {
  return variantId ? String(variantId) : 'legacy';
}

async function getPurchasableSelection(productId, variantId) {
  const product = await Product.findOne({ where: { id: productId, isActive: true } });
  if (!product) return { error: { status: 404, message: 'Product not found or unavailable.' } };
  if (['Coming Soon', 'Discontinued', 'Inactive'].includes(product.availabilityStatus)) {
    return { error: { status: 400, message: `${product.name} is currently "${product.availabilityStatus}" and cannot be purchased.` } };
  }

  const activeVariantCount = await ProductVariant.count({ where: { productId: product.id, isActive: true } });
  let variant = null;
  if (variantId) {
    variant = await ProductVariant.findOne({ where: { id: variantId, productId: product.id, isActive: true } });
    if (!variant) return { error: { status: 400, message: 'The selected product variation is no longer available.' } };
  } else if (activeVariantCount > 0) {
    return { error: { status: 400, message: 'Select a product variation before adding this item to your cart.' } };
  }

  const stock = variant ? variant.stockQuantity : product.stockQuantity;
  const canBackorder = !variant && product.allowBackorder;
  if (stock <= 0 && !canBackorder) return { error: { status: 400, message: `${product.name} is currently out of stock.` } };
  return { product, variant, stock, canBackorder, maxPerOrder: variant?.maxPerOrder || 99 };
}

router.get('/', async (req, res, next) => {
  try {
    const cart = await getOrCreateCart(req, { createIfMissing: false });
    if (!cart) return res.json([]);
    const items = await CartItem.findAll({ where: { cartId: cart.id } });
    if (req.query.expand !== 'product') return res.json(items);

    const expanded = await Promise.all(items.map(async (item) => {
      const product = await Product.findOne({
        where: { id: item.productId, isActive: true },
        include: [{
          model: Category,
          as: 'category',
          include: [{ model: ProductAttribute, as: 'productAttributes', through: { attributes: ['isRequired', 'sortOrder'] } }]
        }, { model: ProductVariant, as: 'variants', where: { isActive: true }, required: false }]
      });
      if (!product) return null;
      const variant = item.variantId ? product.variants.find((entry) => entry.id === item.variantId) : null;
      const definitions = (product.category?.productAttributes || []).filter((attribute) => attribute.isActive);
      return {
        ...item.toJSON(),
        product: presentProduct(product),
        variant: variant ? presentVariant(variant, definitions) : null
      };
    }));
    return res.json(expanded.filter(Boolean));
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { productId, quantity, variantId = null } = req.body;
    const parsedQty = parsePositiveInt(quantity);
    if (!parsedQty || parsedQty > 10) return res.status(400).json({ error: 'Quantity must be a whole number between 1 and 10.' });
    const selection = await getPurchasableSelection(productId, variantId);
    if (selection.error) return res.status(selection.error.status).json({ error: selection.error.message });

    const { product, variant, stock, canBackorder, maxPerOrder } = selection;
    const cart = await getOrCreateCart(req, { createIfMissing: true });
    const variantKey = selectedVariantKey(variant?.id);
    const where = { cartId: cart.id, productId: product.id, variantKey };
    const cartItem = await CartItem.findOne({ where });
    const newQuantity = (cartItem?.quantity || 0) + parsedQty;
    if (newQuantity > maxPerOrder) return res.status(400).json({ error: `Maximum cart quantity for this item is ${maxPerOrder}.` });
    if (newQuantity > stock && !canBackorder) {
      return res.status(400).json({ error: `Only ${stock} unit(s) of "${product.name}"${variant ? ` (${variant.sku})` : ''} available in stock.` });
    }

    const saved = cartItem
      ? await cartItem.update({ quantity: newQuantity })
      : await CartItem.create({
          ...where,
          variantId: variant?.id || null,
          quantity: parsedQty,
          deliveryOptionId: '1'
        });
    return res.status(201).json(saved);
  } catch (err) {
    return next(err);
  }
});

router.put('/:productId', async (req, res, next) => {
  try {
    const { productId } = req.params;
    const variantId = req.body?.variantId || null;
    const { quantity, deliveryOptionId } = req.body || {};
    const cart = await getOrCreateCart(req, { createIfMissing: false });
    if (!cart) return res.status(404).json({ error: 'Cart item not found.' });
    const cartItem = await CartItem.findOne({
      where: { cartId: cart.id, productId, variantKey: selectedVariantKey(variantId) }
    });
    if (!cartItem) return res.status(404).json({ error: 'Cart item not found.' });

    if (quantity !== undefined) {
      const parsedQty = parsePositiveInt(quantity);
      if (!parsedQty || parsedQty > 99) return res.status(400).json({ error: 'Quantity must be a whole number between 1 and 99.' });
      const selection = await getPurchasableSelection(productId, variantId);
      if (selection.error) return res.status(selection.error.status).json({ error: selection.error.message });
      if (parsedQty > selection.maxPerOrder) return res.status(400).json({ error: `Maximum cart quantity for this item is ${selection.maxPerOrder}.` });
      if (parsedQty > selection.stock && !selection.canBackorder) {
        return res.status(400).json({ error: `Only ${selection.stock} unit(s) available in stock.` });
      }
      cartItem.quantity = parsedQty;
    }
    if (deliveryOptionId !== undefined) {
      const deliveryOption = await DeliveryOption.findByPk(String(deliveryOptionId));
      if (!deliveryOption) return res.status(400).json({ error: 'Invalid delivery option.' });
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
    const variantId = req.query.variantId || null;
    const cart = await getOrCreateCart(req, { createIfMissing: false });
    if (!cart) return res.status(404).json({ error: 'Cart item not found.' });
    const cartItem = await CartItem.findOne({
      where: { cartId: cart.id, productId, variantKey: selectedVariantKey(variantId) }
    });
    if (!cartItem) return res.status(404).json({ error: 'Cart item not found.' });
    await cartItem.destroy();
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

export default router;
