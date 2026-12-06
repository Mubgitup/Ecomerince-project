import express from 'express';
import { Op } from 'sequelize';
import {
  sequelize,
  User,
  Category,
  Product,
  Order,
  OrderItem,
  CartItem
} from '../models/index.js';
import { ORDER_STATUSES, PAYMENT_STATUSES } from '../models/Order.js';
import { requireAdmin } from '../middleware/auth.js';
import { uploadProductImage } from '../middleware/upload.js';
import { parseNonNegativeInt, parsePositiveInt, sanitizeText } from '../utils/validation.js';

const router = express.Router();

router.use(requireAdmin);

const ALLOWED_ORDER_TRANSITIONS = {
  Pending: ['Confirmed', 'Processing', 'Cancelled'],
  Confirmed: ['Processing', 'Shipped', 'Cancelled'],
  Processing: ['Shipped', 'Delivered', 'Cancelled'],
  Shipped: ['Delivered'],
  Delivered: [],
  Cancelled: []
};

function handleUpload(req, res, next) {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('multipart/form-data')) {
    return next();
  }
  return uploadProductImage.single('imageFile')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Invalid image upload.' });
    }
    return next();
  });
}

function parseKeywordsInput(raw) {
  if (Array.isArray(raw)) {
    return raw.map((k) => sanitizeText(String(k), 40)).filter(Boolean);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((k) => sanitizeText(String(k), 40)).filter(Boolean);
        }
      } catch {
        // fall through to comma split
      }
    }
    return trimmed.split(',').map((k) => sanitizeText(k, 40)).filter(Boolean);
  }
  return [];
}

router.get('/dashboard', async (req, res, next) => {
  try {
    const [
      totalOrders,
      pendingOrders,
      completedOrders,
      totalCustomers,
      totalProducts,
      allActiveProducts,
      allOrders
    ] = await Promise.all([
      Order.count(),
      Order.count({ where: { orderStatus: 'Pending' } }),
      Order.count({ where: { orderStatus: 'Delivered' } }),
      User.count({ where: { role: 'customer' } }),
      Product.count({ where: { isActive: true } }),
      Product.findAll({
        where: { isActive: true },
        include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'slug'] }],
        order: [['stockQuantity', 'ASC']]
      }),
      Order.unscoped().findAll({
        include: [
          { model: User, as: 'user', attributes: ['id', 'fullName', 'email'] },
          { model: OrderItem, as: 'items' }
        ],
        order: [['orderTimeMs', 'DESC']]
      })
    ]);

    const nonCancelledOrders = allOrders.filter((o) => o.orderStatus !== 'Cancelled');
    const totalRevenueCents = nonCancelledOrders.reduce((sum, o) => sum + (o.totalCostCents || 0), 0);

    const lowStockProducts = allActiveProducts.filter(
      (p) => p.stockQuantity <= p.lowStockThreshold
    );
    const outOfStockCount = allActiveProducts.filter((p) => p.stockQuantity === 0).length;

    const recentOrders = allOrders.slice(0, 8).map((o) => ({
      id: o.id,
      orderTimeMs: o.orderTimeMs,
      totalCostCents: o.totalCostCents,
      orderStatus: o.orderStatus,
      paymentStatus: o.paymentStatus,
      customerName: o.user?.fullName || o.deliveryName || 'Legacy / Guest Order',
      customerEmail: o.user?.email || '',
      itemCount: Array.isArray(o.items) && o.items.length > 0
        ? o.items.reduce((s, item) => s + item.quantity, 0)
        : (Array.isArray(o.products) ? o.products.reduce((s, item) => s + (item.quantity || 1), 0) : 0)
    }));

    // Best-selling products calculated from real OrderItems
    const salesByProduct = new Map();
    for (const order of nonCancelledOrders) {
      const items = Array.isArray(order.items) ? order.items : [];
      for (const item of items) {
        const key = item.productId || item.productName;
        const current = salesByProduct.get(key) || {
          productId: item.productId,
          name: item.productName,
          image: item.productImage,
          unitsSold: 0,
          revenueCents: 0
        };
        current.unitsSold += item.quantity;
        current.revenueCents += (item.priceAtPurchaseCents || 0) * item.quantity;
        salesByProduct.set(key, current);
      }
    }

    const bestSellingProducts = Array.from(salesByProduct.values())
      .sort((a, b) => b.unitsSold - a.unitsSold || b.revenueCents - a.revenueCents)
      .slice(0, 5);

    // Real daily sales grouped by date
    const dailyMap = new Map();
    for (const order of nonCancelledOrders) {
      const dateStr = new Date(Number(order.orderTimeMs)).toISOString().slice(0, 10);
      const entry = dailyMap.get(dateStr) || { date: dateStr, revenueCents: 0, orderCount: 0 };
      entry.revenueCents += order.totalCostCents || 0;
      entry.orderCount += 1;
      dailyMap.set(dateStr, entry);
    }

    const salesChart = Array.from(dailyMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14);

    return res.json({
      stats: {
        totalRevenueCents,
        totalOrders,
        totalCustomers,
        totalProducts,
        pendingOrders,
        completedOrders,
        lowStockCount: lowStockProducts.length,
        outOfStockCount
      },
      recentOrders,
      lowStockProducts: lowStockProducts.slice(0, 10),
      bestSellingProducts,
      salesChart
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/categories', async (req, res, next) => {
  try {
    const categories = await Category.findAll();
    return res.json(categories);
  } catch (err) {
    return next(err);
  }
});

router.post('/categories', async (req, res, next) => {
  try {
    const name = sanitizeText(req.body.name, 80);
    if (name.length < 2) {
      return res.status(400).json({ error: 'Category name must be at least 2 characters.' });
    }
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const existing = await Category.findOne({ where: { [Op.or]: [{ name }, { slug }] } });
    if (existing) {
      return res.status(409).json({ error: 'Category already exists.' });
    }
    const category = await Category.create({ name, slug });
    return res.status(201).json(category);
  } catch (err) {
    return next(err);
  }
});

router.get('/products', async (req, res, next) => {
  try {
    const search = sanitizeText(req.query.search || '', 100).toLowerCase();
    const categoryId = sanitizeText(req.query.categoryId || '', 64);
    const stockFilter = sanitizeText(req.query.stock || 'all', 20);
    const statusFilter = sanitizeText(req.query.status || 'all', 20);
    const page = parsePositiveInt(req.query.page) || 1;
    const limit = Math.min(parsePositiveInt(req.query.limit) || 20, 100);

    const where = {};
    if (categoryId) {
      where.categoryId = categoryId;
    }
    if (statusFilter === 'active') {
      where.isActive = true;
    } else if (statusFilter === 'inactive') {
      where.isActive = false;
    }

    let products = await Product.findAll({
      where,
      include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'slug'] }],
      order: [['createdAt', 'DESC']]
    });

    if (search) {
      products = products.filter((p) => {
        const nameMatch = p.name.toLowerCase().includes(search);
        const kwMatch = p.keywords.some((k) => k.toLowerCase().includes(search));
        return nameMatch || kwMatch;
      });
    }

    if (stockFilter === 'low') {
      products = products.filter((p) => p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold);
    } else if (stockFilter === 'out') {
      products = products.filter((p) => p.stockQuantity === 0);
    } else if (stockFilter === 'in') {
      products = products.filter((p) => p.stockQuantity > p.lowStockThreshold);
    }

    const total = products.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const paginated = products.slice(offset, offset + limit);

    return res.json({
      products: paginated,
      total,
      page,
      totalPages
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/products', handleUpload, async (req, res, next) => {
  try {
    const name = sanitizeText(req.body.name, 255);
    const description = sanitizeText(req.body.description || '', 2000);
    const priceCents = parseNonNegativeInt(req.body.priceCents);
    const stockQuantity = parseNonNegativeInt(req.body.stockQuantity ?? 0);
    const lowStockThreshold = parseNonNegativeInt(req.body.lowStockThreshold ?? 10);
    const categoryId = req.body.categoryId ? sanitizeText(req.body.categoryId, 64) : null;
    const isActive = req.body.isActive === undefined ? true : req.body.isActive === true || req.body.isActive === 'true';
    const keywords = parseKeywordsInput(req.body.keywords);

    if (name.length < 2) {
      return res.status(400).json({ error: 'Product name must be at least 2 characters.' });
    }
    if (priceCents === null) {
      return res.status(400).json({ error: 'Price (in cents) must be a non-negative integer.' });
    }
    if (stockQuantity === null) {
      return res.status(400).json({ error: 'Stock quantity must be a non-negative integer.' });
    }
    if (lowStockThreshold === null) {
      return res.status(400).json({ error: 'Low-stock threshold must be a non-negative integer.' });
    }

    let imagePath = sanitizeText(req.body.image || '', 255);
    if (req.file) {
      imagePath = `images/products/${req.file.filename}`;
    }
    if (!imagePath) {
      return res.status(400).json({ error: 'Product image file or image path is required.' });
    }

    if (categoryId) {
      const cat = await Category.findByPk(categoryId);
      if (!cat) {
        return res.status(400).json({ error: 'Selected category does not exist.' });
      }
    }

    const product = await Product.create({
      name,
      description,
      priceCents,
      stockQuantity,
      lowStockThreshold,
      categoryId: categoryId || null,
      isActive,
      image: imagePath,
      keywords,
      rating: { stars: 4.5, count: 0 }
    });

    const full = await Product.findByPk(product.id, {
      include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'slug'] }]
    });

    return res.status(201).json(full);
  } catch (err) {
    return next(err);
  }
});

router.put('/products/:id', handleUpload, async (req, res, next) => {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    if (req.body.name !== undefined) {
      const name = sanitizeText(req.body.name, 255);
      if (name.length < 2) {
        return res.status(400).json({ error: 'Product name must be at least 2 characters.' });
      }
      product.name = name;
    }

    if (req.body.description !== undefined) {
      product.description = sanitizeText(req.body.description, 2000);
    }

    if (req.body.priceCents !== undefined) {
      const priceCents = parseNonNegativeInt(req.body.priceCents);
      if (priceCents === null) {
        return res.status(400).json({ error: 'Price (in cents) must be a non-negative integer.' });
      }
      product.priceCents = priceCents;
    }

    if (req.body.stockQuantity !== undefined) {
      const stockQuantity = parseNonNegativeInt(req.body.stockQuantity);
      if (stockQuantity === null) {
        return res.status(400).json({ error: 'Stock quantity must be a non-negative integer.' });
      }
      product.stockQuantity = stockQuantity;
    }

    if (req.body.lowStockThreshold !== undefined) {
      const lowStockThreshold = parseNonNegativeInt(req.body.lowStockThreshold);
      if (lowStockThreshold === null) {
        return res.status(400).json({ error: 'Low-stock threshold must be a non-negative integer.' });
      }
      product.lowStockThreshold = lowStockThreshold;
    }

    if (req.body.categoryId !== undefined) {
      const categoryId = req.body.categoryId ? sanitizeText(req.body.categoryId, 64) : null;
      if (categoryId) {
        const cat = await Category.findByPk(categoryId);
        if (!cat) {
          return res.status(400).json({ error: 'Selected category does not exist.' });
        }
      }
      product.categoryId = categoryId;
    }

    if (req.body.isActive !== undefined) {
      product.isActive = req.body.isActive === true || req.body.isActive === 'true';
    }

    if (req.body.keywords !== undefined) {
      product.keywords = parseKeywordsInput(req.body.keywords);
    }

    if (req.file) {
      product.image = `images/products/${req.file.filename}`;
    } else if (req.body.image !== undefined && sanitizeText(req.body.image, 255)) {
      product.image = sanitizeText(req.body.image, 255);
    }

    await product.save();

    const updated = await Product.findByPk(product.id, {
      include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'slug'] }]
    });

    return res.json(updated);
  } catch (err) {
    return next(err);
  }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const orderItemCount = await OrderItem.count({ where: { productId: product.id } });

    await sequelize.transaction(async (transaction) => {
      await CartItem.destroy({ where: { productId: product.id }, transaction });
      if (orderItemCount > 0) {
        product.isActive = false;
        await product.save({ transaction });
      } else {
        await product.destroy({ transaction });
      }
    });

    if (orderItemCount > 0) {
      return res.json({
        deleted: false,
        archived: true,
        message: 'Product is linked to historical orders, so it was archived instead of deleted to preserve order history.'
      });
    }

    return res.json({
      deleted: true,
      archived: false,
      message: 'Product deleted permanently.'
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/inventory', async (req, res, next) => {
  try {
    const search = sanitizeText(req.query.search || '', 100).toLowerCase();
    const filter = sanitizeText(req.query.filter || 'all', 20);

    let products = await Product.findAll({
      include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'slug'] }],
      order: [['stockQuantity', 'ASC'], ['name', 'ASC']]
    });

    if (search) {
      products = products.filter((p) => p.name.toLowerCase().includes(search));
    }

    if (filter === 'low') {
      products = products.filter((p) => p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold);
    } else if (filter === 'out') {
      products = products.filter((p) => p.stockQuantity === 0);
    }

    return res.json({ products });
  } catch (err) {
    return next(err);
  }
});

router.put('/inventory/:id', async (req, res, next) => {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const stockQuantity = parseNonNegativeInt(req.body.stockQuantity);
    if (stockQuantity === null) {
      return res.status(400).json({ error: 'Stock quantity must be a non-negative integer.' });
    }

    product.stockQuantity = stockQuantity;

    if (req.body.lowStockThreshold !== undefined) {
      const lowStockThreshold = parseNonNegativeInt(req.body.lowStockThreshold);
      if (lowStockThreshold === null) {
        return res.status(400).json({ error: 'Low-stock threshold must be a non-negative integer.' });
      }
      product.lowStockThreshold = lowStockThreshold;
    }

    await product.save();
    return res.json(product);
  } catch (err) {
    return next(err);
  }
});

router.get('/orders', async (req, res, next) => {
  try {
    const search = sanitizeText(req.query.search || '', 100).toLowerCase();
    const status = sanitizeText(req.query.status || 'all', 30);
    const page = parsePositiveInt(req.query.page) || 1;
    const limit = Math.min(parsePositiveInt(req.query.limit) || 20, 100);

    const where = {};
    if (status && status !== 'all' && ORDER_STATUSES.includes(status)) {
      where.orderStatus = status;
    }

    let orders = await Order.unscoped().findAll({
      where,
      include: [
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email', 'phone'] },
        { model: OrderItem, as: 'items', include: [{ model: Product, as: 'product' }] }
      ],
      order: [['orderTimeMs', 'DESC']]
    });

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
    const paginated = orders.slice(offset, offset + limit);

    return res.json({
      orders: paginated,
      total,
      page,
      totalPages
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/orders/:id', async (req, res, next) => {
  try {
    const order = await Order.findByPk(req.params.id, {
      include: [
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email', 'phone', 'shippingAddress'] },
        { model: OrderItem, as: 'items', include: [{ model: Product, as: 'product' }] }
      ]
    });

    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    return res.json(order);
  } catch (err) {
    return next(err);
  }
});

router.put('/orders/:id/status', async (req, res, next) => {
  try {
    const { orderStatus, paymentStatus } = req.body;

    const order = await Order.findByPk(req.params.id, {
      include: [{ model: OrderItem, as: 'items' }]
    });
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    if (orderStatus !== undefined) {
      if (!ORDER_STATUSES.includes(orderStatus)) {
        return res.status(400).json({ error: 'Invalid order status.' });
      }
      if (orderStatus !== order.orderStatus) {
        const allowedNext = ALLOWED_ORDER_TRANSITIONS[order.orderStatus] || [];
        if (!allowedNext.includes(orderStatus)) {
          return res.status(400).json({
            error: `Cannot change order status from "${order.orderStatus}" to "${orderStatus}".`
          });
        }
      }
    }

    if (paymentStatus !== undefined && !PAYMENT_STATUSES.includes(paymentStatus)) {
      return res.status(400).json({ error: 'Invalid payment status.' });
    }

    await sequelize.transaction(async (transaction) => {
      if (orderStatus === 'Cancelled' && order.orderStatus !== 'Cancelled') {
        for (const item of order.items || []) {
          if (item.productId) {
            const prod = await Product.findByPk(item.productId, {
              transaction,
              lock: transaction.LOCK.UPDATE
            });
            if (prod) {
              prod.stockQuantity += item.quantity;
              await prod.save({ transaction });
            }
          }
        }
      }

      if (orderStatus !== undefined) {
        order.orderStatus = orderStatus;
      }
      // Payment status only updates if explicitly sent (never auto-marked Paid on status change)
      if (paymentStatus !== undefined) {
        order.paymentStatus = paymentStatus;
      }
      await order.save({ transaction });
    });

    const updated = await Order.findByPk(order.id, {
      include: [
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email', 'phone'] },
        { model: OrderItem, as: 'items', include: [{ model: Product, as: 'product' }] }
      ]
    });

    return res.json(updated);
  } catch (err) {
    return next(err);
  }
});

router.get('/customers', async (req, res, next) => {
  try {
    const search = sanitizeText(req.query.search || '', 100).toLowerCase();
    const status = sanitizeText(req.query.status || 'all', 20);
    const page = parsePositiveInt(req.query.page) || 1;
    const limit = Math.min(parsePositiveInt(req.query.limit) || 20, 100);

    const where = { role: 'customer' };
    if (status === 'active' || status === 'suspended') {
      where.accountStatus = status;
    }

    let customers = await User.findAll({
      where,
      include: [
        {
          model: Order,
          as: 'orders',
          attributes: ['id', 'totalCostCents', 'orderStatus', 'orderTimeMs']
        }
      ],
      order: [['createdAt', 'DESC']]
    });

    if (search) {
      customers = customers.filter(
        (c) =>
          c.fullName.toLowerCase().includes(search) ||
          c.email.toLowerCase().includes(search)
      );
    }

    const formatted = customers.map((c) => {
      const orders = Array.isArray(c.orders) ? c.orders : [];
      const totalSpentCents = orders
        .filter((o) => o.orderStatus !== 'Cancelled')
        .reduce((sum, o) => sum + (o.totalCostCents || 0), 0);
      return {
        ...c.toSafeJSON(),
        orderCount: orders.length,
        totalSpentCents
      };
    });

    const total = formatted.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;

    return res.json({
      customers: formatted.slice(offset, offset + limit),
      total,
      page,
      totalPages
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/customers/:id', async (req, res, next) => {
  try {
    const customer = await User.findOne({
      where: { id: req.params.id, role: 'customer' },
      include: [
        {
          model: Order,
          as: 'orders',
          include: [{ model: OrderItem, as: 'items' }],
          order: [['orderTimeMs', 'DESC']]
        }
      ]
    });

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    return res.json({
      ...customer.toSafeJSON(),
      orders: customer.orders || []
    });
  } catch (err) {
    return next(err);
  }
});

router.put('/customers/:id/status', async (req, res, next) => {
  try {
    const { accountStatus } = req.body;
    if (accountStatus !== 'active' && accountStatus !== 'suspended') {
      return res.status(400).json({ error: 'Account status must be "active" or "suspended".' });
    }

    const customer = await User.findOne({
      where: { id: req.params.id, role: 'customer' }
    });
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    customer.accountStatus = accountStatus;
    await customer.save();

    return res.json(customer.toSafeJSON());
  } catch (err) {
    return next(err);
  }
});

export default router;
