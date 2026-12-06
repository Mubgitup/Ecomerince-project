import express from 'express';
import { sequelize, Order, OrderItem, Product, DeliveryOption, CartItem } from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';
import { getOrCreateCart } from '../utils/cartHelper.js';
import { sanitizeText } from '../utils/validation.js';

const router = express.Router();

router.use(requireAuth);

function formatOrderResponse(order, expandProducts) {
  const plain = order.toJSON();
  const items = Array.isArray(plain.items) ? plain.items : [];

  if (expandProducts) {
    if (items.length > 0) {
      plain.products = items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        priceAtPurchaseCents: item.priceAtPurchaseCents,
        estimatedDeliveryTimeMs: item.estimatedDeliveryTimeMs,
        product: item.product || {
          id: item.productId,
          name: item.productName,
          image: item.productImage,
          priceCents: item.priceAtPurchaseCents
        }
      }));
    }
  }

  return plain;
}

router.get('/', async (req, res, next) => {
  try {
    const expand = req.query.expand;
    const orders = await Order.unscoped().findAll({
      where: { userId: req.user.id },
      include: [
        {
          model: OrderItem,
          as: 'items',
          include: [{ model: Product, as: 'product' }]
        }
      ],
      order: [['orderTimeMs', 'DESC']]
    });

    if (expand === 'products') {
      return res.json(orders.map((order) => formatOrderResponse(order, true)));
    }

    return res.json(orders.map((order) => formatOrderResponse(order, false)));
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const deliveryName = sanitizeText(req.body?.deliveryName || req.user.fullName, 120);
    const deliveryAddress = sanitizeText(
      req.body?.deliveryAddress || req.user.shippingAddress || '',
      500
    );
    const deliveryPhone = sanitizeText(req.body?.deliveryPhone || req.user.phone || '', 30);
    const deliveryNotes = sanitizeText(req.body?.deliveryNotes || '', 500);

    if (!deliveryName || deliveryName.length < 2) {
      return res.status(400).json({ error: 'Delivery recipient name is required.' });
    }
    if (req.body?.deliveryAddress !== undefined && deliveryAddress.length < 5) {
      return res.status(400).json({ error: 'Please provide a valid delivery address (at least 5 characters).' });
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

      for (const item of cartItems) {
        const product = await Product.findByPk(item.productId, {
          transaction,
          lock: transaction.LOCK.UPDATE
        });

        if (!product || !product.isActive) {
          const err = new Error('One of the products in your cart is no longer available.');
          err.statusCode = 400;
          throw err;
        }

        if (product.stockQuantity < item.quantity) {
          const err = new Error(
            `Insufficient stock for "${product.name}". Available: ${product.stockQuantity}.`
          );
          err.statusCode = 400;
          throw err;
        }

        const deliveryOption = await DeliveryOption.findByPk(item.deliveryOptionId, { transaction });
        if (!deliveryOption) {
          const err = new Error(`Invalid delivery option: ${item.deliveryOptionId}`);
          err.statusCode = 400;
          throw err;
        }

        subtotalCents += product.priceCents * item.quantity;
        shippingCents += deliveryOption.priceCents;

        const estimatedDeliveryTimeMs = now + deliveryOption.deliveryDays * 24 * 60 * 60 * 1000;

        product.stockQuantity -= item.quantity;
        await product.save({ transaction });

        orderItemsPayload.push({
          productId: product.id,
          productName: product.name,
          productImage: product.image,
          quantity: item.quantity,
          priceAtPurchaseCents: product.priceCents,
          deliveryOptionId: deliveryOption.id,
          estimatedDeliveryTimeMs
        });

        orderProductsJson.push({
          productId: product.id,
          quantity: item.quantity,
          priceAtPurchaseCents: product.priceCents,
          estimatedDeliveryTimeMs
        });
      }

      const beforeTaxCents = subtotalCents + shippingCents;
      const taxCents = Math.round(beforeTaxCents * 0.1);
      const totalCostCents = beforeTaxCents + taxCents;

      const order = await Order.create({
        userId: req.user.id,
        orderTimeMs: now,
        subtotalCents,
        shippingCents,
        taxCents,
        totalCostCents,
        orderStatus: 'Pending',
        paymentStatus: 'Pending',
        deliveryName,
        deliveryAddress: deliveryAddress || null,
        deliveryPhone: deliveryPhone || null,
        deliveryNotes: deliveryNotes || null,
        products: orderProductsJson
      }, { transaction });

      for (const itemPayload of orderItemsPayload) {
        await OrderItem.create({
          ...itemPayload,
          orderId: order.id
        }, { transaction });
      }

      await CartItem.destroy({
        where: { cartId: cart.id },
        transaction
      });

      return order;
    });

    const fullOrder = await Order.findByPk(createdOrder.id, {
      include: [{ model: OrderItem, as: 'items', include: [{ model: Product, as: 'product' }] }]
    });

    return res.status(201).json(formatOrderResponse(fullOrder, true));
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return next(err);
  }
});

router.get('/:orderId', async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const expand = req.query.expand;

    const where = req.user.role === 'admin'
      ? { id: orderId }
      : { id: orderId, userId: req.user.id };

    const order = await Order.findOne({
      where,
      include: [
        {
          model: OrderItem,
          as: 'items',
          include: [{ model: Product, as: 'product' }]
        }
      ]
    });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    return res.json(formatOrderResponse(order, expand === 'products'));
  } catch (err) {
    return next(err);
  }
});

export default router;
