import express from 'express';
import {
  User,
  Category,
  Product,
  Order,
  OrderItem,
  SupportTicket
} from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { uploadProductImage, validateUploadedImage } from '../middleware/upload.js';
import { parsePositiveInt, sanitizeText } from '../utils/validation.js';
import {
  listStoreProducts,
  createStoreProduct,
  updateStoreProduct,
  deleteStoreProduct,
  listInventoryAndMovements,
  adjustInventory,
  listCategories,
  createCategory
} from '../controllers/storeController.js';
import {
  listManageOrders,
  getManageOrder,
  updateManageOrderStatus
} from '../controllers/orderController.js';
import { recordActivity } from '../services/auditService.js';

const router = express.Router();

function handleUpload(req, res, next) {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('multipart/form-data')) {
    return validateUploadedImage(req, res, next);
  }
  return uploadProductImage.single('imageFile')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Invalid image upload.' });
    }
    return validateUploadedImage(req, res, next);
  });
}

// Legacy-compatible dashboard summary (requires owner/manager/reports view)
router.get('/dashboard', requirePermission('dashboard.owner', 'dashboard.manager', 'reports.view'), async (req, res, next) => {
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
    const lowStockProducts = allActiveProducts.filter((p) => p.stockQuantity <= p.lowStockThreshold);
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

    const salesByProduct = new Map();
    for (const order of nonCancelledOrders) {
      for (const item of order.items || []) {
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

    const dailyMap = new Map();
    for (const order of nonCancelledOrders) {
      const dateStr = new Date(Number(order.orderTimeMs)).toISOString().slice(0, 10);
      const entry = dailyMap.get(dateStr) || { date: dateStr, revenueCents: 0, orderCount: 0 };
      entry.revenueCents += order.totalCostCents || 0;
      entry.orderCount += 1;
      dailyMap.set(dateStr, entry);
    }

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
      salesChart: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-14)
    });
  } catch (err) {
    return next(err);
  }
});

// Store & Inventory delegation with strict RBAC permission enforcement
router.get('/categories', requirePermission('products.read', 'inventory.read'), listCategories);
router.post('/categories', requirePermission('products.write'), createCategory);

router.get('/products', requirePermission('products.read', 'inventory.read'), listStoreProducts);
router.post('/products', requirePermission('products.write'), handleUpload, createStoreProduct);
router.put('/products/:id', requirePermission('products.write'), handleUpload, updateStoreProduct);
router.delete('/products/:id', requirePermission('products.delete'), deleteStoreProduct);

router.get('/inventory', requirePermission('inventory.read', 'products.read'), listInventoryAndMovements);
router.put('/inventory/:id', requirePermission('inventory.adjust'), adjustInventory);

// Orders delegation with strict RBAC permission enforcement
router.get('/orders', requirePermission('orders.read', 'orders.manage'), listManageOrders);
router.get('/orders/:id', requirePermission('orders.read', 'orders.manage'), getManageOrder);
router.put('/orders/:id/status', requirePermission('orders.manage'), updateManageOrderStatus);

// Customers management
router.get('/customers', requirePermission('customers.read', 'customers.manage'), async (req, res, next) => {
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
      include: [{ model: Order, as: 'orders', attributes: ['id', 'totalCostCents', 'orderStatus', 'orderTimeMs'] }],
      order: [['createdAt', 'DESC']]
    });

    if (search) {
      customers = customers.filter(
        (c) => c.fullName.toLowerCase().includes(search) || c.email.toLowerCase().includes(search)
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

router.get('/customers/:id', requirePermission('customers.read', 'customers.manage'), async (req, res, next) => {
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

    const supportTickets = await SupportTicket.findAll({
      where: { userId: customer.id },
      attributes: ['id', 'ticketNumber', 'subject', 'category', 'status', 'priority', 'createdAt'],
      order: [['createdAt', 'DESC']]
    });

    return res.json({
      ...customer.toSafeJSON(),
      orders: customer.orders || [],
      supportTickets
    });
  } catch (err) {
    return next(err);
  }
});

router.put('/customers/:id', requirePermission('customers.edit'), async (req, res, next) => {
  try {
    const customer = await User.findOne({ where: { id: req.params.id, role: 'customer' } });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const fullName = sanitizeText(req.body.fullName ?? customer.fullName, 120);
    const phone = sanitizeText(req.body.phone ?? customer.phone ?? '', 30);
    const shippingAddress = sanitizeText(req.body.shippingAddress ?? customer.shippingAddress ?? '', 1000);
    if (fullName.length < 2) return res.status(400).json({ error: 'Customer name must be at least 2 characters.' });

    const previousValues = {
      fullName: customer.fullName,
      phone: customer.phone || '',
      shippingAddress: customer.shippingAddress || ''
    };
    customer.fullName = fullName;
    customer.phone = phone || null;
    customer.shippingAddress = shippingAddress || null;
    await customer.save();

    await recordActivity({
      user: req.user,
      action: 'CUSTOMER_PROFILE_UPDATED',
      entityType: 'User',
      entityId: customer.id,
      previousValues,
      newValues: { fullName, phone, shippingAddress },
      ipAddress: req.ip
    });

    return res.json(customer.toSafeJSON());
  } catch (err) {
    return next(err);
  }
});

router.put('/customers/:id/status', requirePermission('customers.manage'), async (req, res, next) => {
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

    const prevStatus = customer.accountStatus;
    customer.accountStatus = accountStatus;
    await customer.save();

    await recordActivity({
      user: req.user,
      action: 'CUSTOMER_STATUS_UPDATED',
      entityType: 'User',
      entityId: customer.id,
      previousValues: { accountStatus: prevStatus },
      newValues: { accountStatus }
    });

    return res.json(customer.toSafeJSON());
  } catch (err) {
    return next(err);
  }
});

export default router;
