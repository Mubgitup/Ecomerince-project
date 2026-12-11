import { Op } from 'sequelize';
import {
  sequelize,
  Product,
  ProductVariant,
  Category,
  OrderItem,
  CartItem,
  PriceHistory,
  PriceChangeRequest,
  InventoryMovement,
  ApprovalRequest,
  BusinessSetting,
  User
} from '../models/index.js';
import { AVAILABILITY_STATUSES } from '../models/Product.js';
import { INVENTORY_MOVEMENT_TYPES } from '../models/InventoryMovement.js';
import { parseNonNegativeInt, parsePositiveInt, sanitizeText } from '../utils/validation.js';
import { adjustProductStock, computeAvailabilityStatus } from '../services/inventoryService.js';
import { recordActivity } from '../services/auditService.js';
import { notifyRole, notifyUser } from '../services/notificationService.js';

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
        // fall through
      }
    }
    return trimmed.split(',').map((k) => sanitizeText(k, 40)).filter(Boolean);
  }
  return [];
}

export async function listStoreProducts(req, res, next) {
  try {
    const search = sanitizeText(req.query.search || '', 100).toLowerCase();
    const categoryId = sanitizeText(req.query.categoryId || '', 64);
    const stockFilter = sanitizeText(req.query.stock || 'all', 20);
    const statusFilter = sanitizeText(req.query.status || 'all', 30);
    const sortBy = sanitizeText(req.query.sort || 'newest', 30);
    const page = parsePositiveInt(req.query.page) || 1;
    const limit = Math.min(parsePositiveInt(req.query.limit) || 20, 100);

    const where = {};
    if (categoryId) where.categoryId = categoryId;
    if (statusFilter === 'active') where.isActive = true;
    else if (statusFilter === 'inactive') where.isActive = false;

    const orderMap = {
      newest: [['createdAt', 'DESC']],
      price_asc: [['priceCents', 'ASC']],
      price_desc: [['priceCents', 'DESC']],
      stock_asc: [['stockQuantity', 'ASC']],
      name_asc: [['name', 'ASC']]
    };

    let products = await Product.findAll({
      where,
      include: [
        { model: Category, as: 'category', attributes: ['id', 'name', 'slug'] },
        { model: OrderItem, as: 'orderItems', attributes: ['quantity', 'priceAtPurchaseCents'] }
      ],
      order: orderMap[sortBy] || orderMap.newest
    });

    if (search) {
      products = products.filter((p) => {
        const nameMatch = p.name.toLowerCase().includes(search);
        const brandMatch = (p.brand || '').toLowerCase().includes(search);
        const kwMatch = p.keywords.some((k) => k.toLowerCase().includes(search));
        return nameMatch || brandMatch || kwMatch;
      });
    }

    if (stockFilter === 'low') {
      products = products.filter((p) => p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold);
    } else if (stockFilter === 'out') {
      products = products.filter((p) => p.stockQuantity === 0);
    } else if (stockFilter === 'in') {
      products = products.filter((p) => p.stockQuantity > p.lowStockThreshold);
    }

    const enriched = products.map((p) => {
      const plain = p.toJSON();
      const salesItems = Array.isArray(plain.orderItems) ? plain.orderItems : [];
      plain.totalSoldUnits = salesItems.reduce((s, i) => s + (i.quantity || 0), 0);
      plain.totalSalesRevenueCents = salesItems.reduce(
        (s, i) => s + (i.quantity || 0) * (i.priceAtPurchaseCents || 0),
        0
      );
      delete plain.orderItems;
      return plain;
    });

    const total = enriched.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;

    return res.json({
      products: enriched.slice(offset, offset + limit),
      total,
      page,
      totalPages
    });
  } catch (err) {
    return next(err);
  }
}

export async function getStoreProduct(req, res, next) {
  try {
    const product = await Product.findByPk(req.params.id, {
      include: [
        { model: Category, as: 'category', attributes: ['id', 'name', 'slug'] },
        { model: ProductVariant, as: 'variants', attributes: ['id', 'sku', 'priceCents', 'stockQuantity', 'isActive'], required: false }
      ]
    });
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    return res.json(product);
  } catch (err) {
    return next(err);
  }
}

export async function createStoreProduct(req, res, next) {
  try {
    const name = sanitizeText(req.body.name, 255);
    const brand = sanitizeText(req.body.brand || '', 120);
    const description = sanitizeText(req.body.description || '', 2000);
    const priceCents = parseNonNegativeInt(req.body.priceCents);
    const discountRaw = req.body.discountPriceCents;
    const discountPriceCents =
      discountRaw === undefined || discountRaw === null || discountRaw === ''
        ? null
        : parseNonNegativeInt(discountRaw);
    const stockQuantity = parseNonNegativeInt(req.body.stockQuantity ?? 0);
    const lowStockThreshold = parseNonNegativeInt(req.body.lowStockThreshold ?? 10);
    const categoryId = req.body.categoryId ? sanitizeText(req.body.categoryId, 64) : null;
    const isActive = req.body.isActive === undefined ? true : req.body.isActive === true || req.body.isActive === 'true';
    const allowBackorder = req.body.allowBackorder === true || req.body.allowBackorder === 'true';
    const availabilityInput = sanitizeText(req.body.availabilityStatus || '', 40);
    const keywords = parseKeywordsInput(req.body.keywords);

    if (name.length < 2) {
      return res.status(400).json({ error: 'Product name must be at least 2 characters.' });
    }
    if (priceCents === null) {
      return res.status(400).json({ error: 'Price (in cents) must be a non-negative integer.' });
    }
    if (discountRaw !== undefined && discountRaw !== null && discountRaw !== '' && discountPriceCents === null) {
      return res.status(400).json({ error: 'Discount price must be a non-negative integer.' });
    }
    if (discountPriceCents !== null && discountPriceCents >= priceCents) {
      return res.status(400).json({ error: 'Discount price must be lower than regular price.' });
    }
    if (stockQuantity === null || lowStockThreshold === null) {
      return res.status(400).json({ error: 'Stock and low-stock threshold must be non-negative integers.' });
    }
    const canAdjustInventory = req.userRole === 'super_admin' || (req.userPermissions || []).includes('inventory.adjust');
    if (stockQuantity > 0 && !canAdjustInventory) {
      return res.status(403).json({ error: 'Inventory adjustment permission is required to set initial stock.' });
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

    const product = await sequelize.transaction(async (transaction) => {
      const created = await Product.create(
        {
          name,
          brand: brand || null,
          description,
          priceCents,
          discountPriceCents,
          stockQuantity,
          lowStockThreshold,
          categoryId: categoryId || null,
          isActive,
          allowBackorder: req.userRole === 'super_admin' ? allowBackorder : false,
          availabilityStatus: AVAILABILITY_STATUSES.includes(availabilityInput)
            ? availabilityInput
            : 'In Stock',
          image: imagePath,
          keywords,
          rating: { stars: 4.5, count: 0 }
        },
        { transaction }
      );

      created.availabilityStatus = computeAvailabilityStatus(created);
      await created.save({ transaction });

      if (stockQuantity > 0) {
        await InventoryMovement.create(
          {
            productId: created.id,
            movementType: 'Incoming',
            quantityDelta: stockQuantity,
            previousStock: 0,
            newStock: stockQuantity,
            referenceType: 'ProductCreate',
            referenceId: created.id,
            reason: 'Initial product stock',
            performedBy: req.user.id
          },
          { transaction }
        );
      }

      await PriceHistory.create(
        {
          productId: created.id,
          oldPriceCents: priceCents,
          newPriceCents: priceCents,
          oldDiscountPriceCents: discountPriceCents,
          newDiscountPriceCents: discountPriceCents,
          requestedBy: req.user.id,
          approvedBy: req.user.id,
          reason: 'Initial product price'
        },
        { transaction }
      );

      return created;
    });

    await recordActivity({
      user: req.user,
      action: 'PRODUCT_CREATED',
      entityType: 'Product',
      entityId: product.id,
      newValues: { name: product.name, priceCents: product.priceCents, stockQuantity: product.stockQuantity }
    });

    const full = await Product.findByPk(product.id, {
      include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'slug'] }]
    });
    return res.status(201).json(full);
  } catch (err) {
    return next(err);
  }
}

export async function updateStoreProduct(req, res, next) {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const previousSnapshot = {
      name: product.name,
      priceCents: product.priceCents,
      discountPriceCents: product.discountPriceCents,
      stockQuantity: product.stockQuantity,
      isActive: product.isActive,
      availabilityStatus: product.availabilityStatus
    };

    let requestedStockQuantity = null;
    if (req.body.stockQuantity !== undefined) {
      requestedStockQuantity = parseNonNegativeInt(req.body.stockQuantity);
      if (requestedStockQuantity === null) {
        return res.status(400).json({ error: 'Stock quantity must be a non-negative integer.' });
      }
      if (requestedStockQuantity !== product.stockQuantity) {
        const canAdjustInventory = req.userRole === 'super_admin' || (req.userPermissions || []).includes('inventory.adjust');
        if (!canAdjustInventory) {
          return res.status(403).json({
            error: 'Inventory adjustment permission is required to change stock from the product editor.'
          });
        }
      }
    }

    const permSet = new Set(req.userPermissions || []);
    const canOverridePrice = req.userRole === 'super_admin' || permSet.has('prices.override');
    const policies = await BusinessSetting.findByPk('approval_policies');
    const configuredLimit = Number(policies?.settingValue?.priceChangeThresholdPercent ?? 10);
    const priceChangeLimitPercent = Number.isFinite(configuredLimit)
      ? Math.max(0, Math.min(100, configuredLimit))
      : 10;
    const canUpdatePriceWithinLimit = req.userRole === 'store_manager';
    const isWithinPriceLimit = (current, next) => {
      const baseline = Math.max(1, Number(current) || 0);
      return (Math.abs(Number(next) - Number(current || 0)) / baseline) * 100 <= priceChangeLimitPercent;
    };
    const rejectUnauthorizedPriceChange = (current, next) => {
      if (canOverridePrice || next === current) return false;
      return !canUpdatePriceWithinLimit || !isWithinPriceLimit(current, next);
    };

    if (req.body.name !== undefined) {
      const name = sanitizeText(req.body.name, 255);
      if (name.length < 2) {
        return res.status(400).json({ error: 'Product name must be at least 2 characters.' });
      }
      product.name = name;
    }

    if (req.body.brand !== undefined) {
      product.brand = sanitizeText(req.body.brand, 120) || null;
    }

    if (req.body.description !== undefined) {
      product.description = sanitizeText(req.body.description, 2000);
    }

    // Controlled price changes: staff without override/approve permission must propose price changes instead!
    if (req.body.priceCents !== undefined) {
      const nextPrice = parseNonNegativeInt(req.body.priceCents);
      if (nextPrice === null) {
        return res.status(400).json({ error: 'Price must be a non-negative integer.' });
      }
      if (rejectUnauthorizedPriceChange(product.priceCents, nextPrice)) {
        return res.status(403).json({
          error: `This price change exceeds the Store & Inventory Manager limit of ${priceChangeLimitPercent}%. Submit a price change proposal for approval.`
        });
      }
      product.priceCents = nextPrice;
    }

    if (req.body.discountPriceCents !== undefined) {
      const rawDisc = req.body.discountPriceCents;
      const nextDisc = rawDisc === null || rawDisc === '' ? null : parseNonNegativeInt(rawDisc);
      if (rawDisc !== null && rawDisc !== '' && nextDisc === null) {
        return res.status(400).json({ error: 'Discount price must be a non-negative integer.' });
      }
      if (nextDisc !== null && nextDisc >= product.priceCents) {
        return res.status(400).json({ error: 'Discount price must be lower than regular price.' });
      }
      const currentDiscountBaseline = product.discountPriceCents ?? product.priceCents;
      if (rejectUnauthorizedPriceChange(currentDiscountBaseline, nextDisc ?? product.priceCents)) {
        return res.status(403).json({
          error: `This discount change exceeds the Store & Inventory Manager limit of ${priceChangeLimitPercent}%. Submit a price change proposal for approval.`
        });
      }
      product.discountPriceCents = nextDisc;
    }

    if (req.body.lowStockThreshold !== undefined) {
      const t = parseNonNegativeInt(req.body.lowStockThreshold);
      if (t === null) {
        return res.status(400).json({ error: 'Low-stock threshold must be a non-negative integer.' });
      }
      product.lowStockThreshold = t;
    }

    if (req.body.categoryId !== undefined) {
      const categoryId = req.body.categoryId ? sanitizeText(req.body.categoryId, 64) : null;
      if (categoryId) {
        const cat = await Category.findByPk(categoryId);
        if (!cat) return res.status(400).json({ error: 'Selected category does not exist.' });
      }
      product.categoryId = categoryId;
    }

    if (req.body.isActive !== undefined) {
      product.isActive = req.body.isActive === true || req.body.isActive === 'true';
    }

    if (req.body.allowBackorder !== undefined && req.userRole === 'super_admin') {
      product.allowBackorder = req.body.allowBackorder === true || req.body.allowBackorder === 'true';
    }

    if (req.body.availabilityStatus !== undefined) {
      const avail = sanitizeText(req.body.availabilityStatus, 40);
      if (!AVAILABILITY_STATUSES.includes(avail)) {
        return res.status(400).json({ error: 'Invalid availability status.' });
      }
      product.availabilityStatus = avail;
    }

    if (req.body.keywords !== undefined) {
      product.keywords = parseKeywordsInput(req.body.keywords);
    }

    if (req.file) {
      product.image = `images/products/${req.file.filename}`;
    } else if (req.body.image !== undefined && sanitizeText(req.body.image, 255)) {
      product.image = sanitizeText(req.body.image, 255);
    }

    await sequelize.transaction(async (transaction) => {
      if (requestedStockQuantity !== null) {
        const delta = requestedStockQuantity - product.stockQuantity;
        if (delta !== 0) {
          await adjustProductStock({
            product,
            delta,
            movementType: 'Adjustment',
            referenceType: 'ProductEdit',
            referenceId: product.id,
            reason: sanitizeText(req.body.stockReason || 'Updated via product editor', 250),
            performedBy: req.user.id,
            transaction
          });
        }
      }

      product.availabilityStatus = computeAvailabilityStatus(product);
      await product.save({ transaction });

      if (
        previousSnapshot.priceCents !== product.priceCents ||
        previousSnapshot.discountPriceCents !== product.discountPriceCents
      ) {
        await PriceHistory.create(
          {
            productId: product.id,
            oldPriceCents: previousSnapshot.priceCents,
            newPriceCents: product.priceCents,
            oldDiscountPriceCents: previousSnapshot.discountPriceCents,
            newDiscountPriceCents: product.discountPriceCents,
            requestedBy: req.user.id,
            approvedBy: canOverridePrice ? req.user.id : null,
            reason: sanitizeText(req.body.priceReason || 'Direct price update', 300)
          },
          { transaction }
        );
      }
    });

    await recordActivity({
      user: req.user,
      action: 'PRODUCT_UPDATED',
      entityType: 'Product',
      entityId: product.id,
      previousValues: previousSnapshot,
      newValues: {
        name: product.name,
        priceCents: product.priceCents,
        discountPriceCents: product.discountPriceCents,
        stockQuantity: product.stockQuantity,
        isActive: product.isActive,
        availabilityStatus: product.availabilityStatus
      }
    });

    const updated = await Product.findByPk(product.id, {
      include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'slug'] }]
    });
    return res.json(updated);
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return next(err);
  }
}

export async function deleteStoreProduct(req, res, next) {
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
        product.availabilityStatus = 'Inactive';
        await product.save({ transaction });
      } else {
        await product.destroy({ transaction });
      }
    });

    await recordActivity({
      user: req.user,
      action: orderItemCount > 0 ? 'PRODUCT_ARCHIVED' : 'PRODUCT_DELETED',
      entityType: 'Product',
      entityId: req.params.id,
      previousValues: { name: product.name }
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
}

export async function listPriceChangeRequests(req, res, next) {
  try {
    const requests = await PriceChangeRequest.findAll({
      include: [
        { model: Product, as: 'product', attributes: ['id', 'name', 'image', 'priceCents', 'discountPriceCents'] },
        { model: User, as: 'requester', attributes: ['id', 'fullName', 'email', 'role'] },
        { model: User, as: 'reviewer', attributes: ['id', 'fullName', 'email', 'role'] }
      ],
      order: [['createdAt', 'DESC']]
    });

    const history = await PriceHistory.findAll({
      include: [{ model: Product, as: 'product', attributes: ['id', 'name'] }],
      order: [['createdAt', 'DESC']],
      limit: 50
    });

    return res.json({ requests, history });
  } catch (err) {
    return next(err);
  }
}

export async function proposePriceChange(req, res, next) {
  try {
    const { productId, proposedPriceCents, proposedDiscountPriceCents, reason } = req.body;
    const product = await Product.findByPk(productId);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const parsedPrice = parseNonNegativeInt(proposedPriceCents);
    if (parsedPrice === null) {
      return res.status(400).json({ error: 'Proposed price must be a non-negative integer (cents).' });
    }

    const parsedDisc =
      proposedDiscountPriceCents === undefined || proposedDiscountPriceCents === null || proposedDiscountPriceCents === ''
        ? null
        : parseNonNegativeInt(proposedDiscountPriceCents);

    if (parsedDisc !== null && parsedDisc >= parsedPrice) {
      return res.status(400).json({ error: 'Proposed discount price must be lower than proposed regular price.' });
    }

    const cleanReason = sanitizeText(reason, 500);
    if (cleanReason.length < 3) {
      return res.status(400).json({ error: 'Please provide a reason for the price change.' });
    }

    const requestRecord = await sequelize.transaction(async (transaction) => {
      const reqRow = await PriceChangeRequest.create(
        {
          productId: product.id,
          currentPriceCents: product.priceCents,
          proposedPriceCents: parsedPrice,
          proposedDiscountPriceCents: parsedDisc,
          reason: cleanReason,
          status: 'Pending',
          requestedBy: req.user.id
        },
        { transaction }
      );

      await ApprovalRequest.create(
        {
          requestType: 'Price Change',
          entityType: 'PriceChangeRequest',
          entityId: reqRow.id,
          requestedBy: req.user.id,
          requiredLevel: 2,
          status: 'Pending',
          payload: {
            productId: product.id,
            productName: product.name,
            currentPriceCents: product.priceCents,
            proposedPriceCents: parsedPrice,
            proposedDiscountPriceCents: parsedDisc
          },
          reason: cleanReason
        },
        { transaction }
      );

      return reqRow;
    });

    await notifyRole({
      roleTarget: 'general_manager',
      type: 'PRICE_PROPOSAL',
      title: 'Price Change Request Submitted',
      message: `${req.user.fullName} proposed a price update for "${product.name}".`,
      link: '/admin/pricing'
    });
    await notifyRole({
      roleTarget: 'super_admin',
      type: 'PRICE_PROPOSAL',
      title: 'Price Change Request Submitted',
      message: `${req.user.fullName} proposed a price update for "${product.name}".`,
      link: '/admin/pricing'
    });

    await recordActivity({
      user: req.user,
      action: 'PRICE_CHANGE_PROPOSED',
      entityType: 'PriceChangeRequest',
      entityId: requestRecord.id,
      previousValues: { priceCents: product.priceCents },
      newValues: { proposedPriceCents: parsedPrice, proposedDiscountPriceCents: parsedDisc },
      reason: cleanReason
    });

    return res.status(201).json(requestRecord);
  } catch (err) {
    return next(err);
  }
}

export async function reviewPriceChange(req, res, next) {
  try {
    const { decision, reviewNotes } = req.body;
    if (decision !== 'Approved' && decision !== 'Rejected') {
      return res.status(400).json({ error: 'Decision must be "Approved" or "Rejected".' });
    }

    const requestRecord = await PriceChangeRequest.findByPk(req.params.id);
    if (!requestRecord) {
      return res.status(404).json({ error: 'Price change request not found.' });
    }
    if (requestRecord.status !== 'Pending') {
      return res.status(400).json({ error: 'This price change request has already been reviewed.' });
    }
    if (requestRecord.requestedBy === req.user.id) {
      return res.status(403).json({ error: 'You cannot approve or reject your own price change request.' });
    }

    const cleanNotes = sanitizeText(reviewNotes || '', 500);

    await sequelize.transaction(async (transaction) => {
      requestRecord.status = decision;
      requestRecord.reviewedBy = req.user.id;
      requestRecord.reviewedAt = new Date();
      requestRecord.reviewNotes = cleanNotes || null;
      await requestRecord.save({ transaction });

      await ApprovalRequest.update(
        {
          status: decision,
          reviewedBy: req.user.id,
          reviewedAt: new Date(),
          reviewNotes: cleanNotes || null
        },
        {
          where: { entityType: 'PriceChangeRequest', entityId: requestRecord.id, status: 'Pending' },
          transaction
        }
      );

      if (decision === 'Approved') {
        const product = await Product.findByPk(requestRecord.productId, {
          transaction,
          lock: transaction.LOCK.UPDATE
        });
        if (product) {
          const oldPriceCents = product.priceCents;
          const oldDiscountPriceCents = product.discountPriceCents;
          product.priceCents = requestRecord.proposedPriceCents;
          product.discountPriceCents = requestRecord.proposedDiscountPriceCents;
          await product.save({ transaction });

          await PriceHistory.create(
            {
              productId: product.id,
              oldPriceCents,
              newPriceCents: product.priceCents,
              oldDiscountPriceCents,
              newDiscountPriceCents: product.discountPriceCents,
              requestedBy: requestRecord.requestedBy,
              approvedBy: req.user.id,
              reason: requestRecord.reason
            },
            { transaction }
          );
        }
      }
    });

    await notifyUser({
      userId: requestRecord.requestedBy,
      type: 'PRICE_REVIEW',
      title: `Price Request ${decision}`,
      message: `Your price change proposal was ${decision.toLowerCase()} by ${req.user.fullName}.`,
      link: '/admin/pricing'
    });

    await recordActivity({
      user: req.user,
      action: `PRICE_CHANGE_${decision.toUpperCase()}`,
      entityType: 'PriceChangeRequest',
      entityId: requestRecord.id,
      newValues: { status: decision, proposedPriceCents: requestRecord.proposedPriceCents },
      reason: cleanNotes || requestRecord.reason
    });

    return res.json(requestRecord);
  } catch (err) {
    return next(err);
  }
}

export async function getStoreProductHistory(req, res, next) {
  try {
    const product = await Product.findByPk(req.params.id, {
      include: [{ model: Category, as: 'category', attributes: ['id', 'name', 'slug'] }]
    });
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const [priceHistory, movements] = await Promise.all([
      PriceHistory.findAll({
        where: { productId: product.id },
        include: [
          { model: User, as: 'requester', attributes: ['id', 'fullName', 'role'] },
          { model: User, as: 'approver', attributes: ['id', 'fullName', 'role'] }
        ],
        order: [['createdAt', 'DESC']],
        limit: 30
      }),
      InventoryMovement.findAll({
        where: { productId: product.id },
        include: [{ model: User, as: 'actor', attributes: ['id', 'fullName', 'role'] }],
        order: [['createdAt', 'DESC']],
        limit: 30
      })
    ]);

    return res.json({ product, priceHistory, movements });
  } catch (err) {
    return next(err);
  }
}

export async function listInventoryAndMovements(req, res, next) {
  try {
    const search = sanitizeText(req.query.search || '', 100).toLowerCase();
    const filter = sanitizeText(req.query.filter || 'all', 20);
    const movementType = sanitizeText(req.query.movementType || 'all', 30);

    const allProducts = await Product.findAll({
      include: [
        { model: Category, as: 'category', attributes: ['id', 'name', 'slug'] },
        { model: ProductVariant, as: 'variants', attributes: ['id', 'sku', 'stockQuantity'], where: { isActive: true }, required: false }
      ],
      order: [['stockQuantity', 'ASC'], ['name', 'ASC']]
    });
    for (const product of allProducts) product.setDataValue('hasVariants', (product.variants || []).length > 0);

    let products = allProducts;
    if (search) {
      products = products.filter((p) => p.name.toLowerCase().includes(search));
    }

    if (filter === 'low') {
      products = products.filter((p) => p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold);
    } else if (filter === 'out') {
      products = products.filter((p) => p.stockQuantity === 0);
    }

    const movWhere = {};
    if (movementType !== 'all' && INVENTORY_MOVEMENT_TYPES.includes(movementType)) {
      movWhere.movementType = movementType;
    }

    const [movements, allMovements] = await Promise.all([
      InventoryMovement.findAll({
        where: movWhere,
        include: [
          { model: Product, as: 'product', attributes: ['id', 'name'] },
          { model: User, as: 'actor', attributes: ['id', 'fullName', 'role'] }
        ],
        order: [['createdAt', 'DESC']],
        limit: 50
      }),
      InventoryMovement.findAll({ attributes: ['movementType', 'quantityDelta'] })
    ]);

    const summary = {
      totalProducts: allProducts.length,
      totalUnits: allProducts.reduce((s, p) => s + (p.stockQuantity || 0), 0),
      lowStockCount: allProducts.filter((p) => p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold).length,
      outOfStockCount: allProducts.filter((p) => p.stockQuantity === 0).length,
      incomingUnits: allMovements.filter((m) => m.movementType === 'Incoming').reduce((s, m) => s + Math.abs(m.quantityDelta || 0), 0),
      damagedUnits: allMovements.filter((m) => m.movementType === 'Damaged').reduce((s, m) => s + Math.abs(m.quantityDelta || 0), 0),
      expiredUnits: allMovements.filter((m) => m.movementType === 'Expired').reduce((s, m) => s + Math.abs(m.quantityDelta || 0), 0),
      missingUnits: allMovements.filter((m) => m.movementType === 'Missing').reduce((s, m) => s + Math.abs(m.quantityDelta || 0), 0),
      returnedUnits: allMovements.filter((m) => m.movementType === 'Return').reduce((s, m) => s + Math.abs(m.quantityDelta || 0), 0)
    };

    return res.json({ products, movements, summary });
  } catch (err) {
    return next(err);
  }
}

export async function adjustInventory(req, res, next) {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    if (await ProductVariant.count({ where: { productId: product.id, isActive: true } })) {
      return res.status(409).json({ error: 'This product uses variation-level inventory. Update stock from its Variations page.' });
    }

    const { stockQuantity, delta, movementType, lowStockThreshold, reason } = req.body;
    const chosenType = INVENTORY_MOVEMENT_TYPES.includes(movementType) ? movementType : 'Adjustment';
    const cleanReason = sanitizeText(reason || 'Manual inventory update', 400);

    let computedDelta = 0;
    if (delta !== undefined && delta !== null && delta !== '') {
      const parsedDelta = Number(delta);
      if (!Number.isInteger(parsedDelta) || parsedDelta === 0) {
        return res.status(400).json({ error: 'Stock delta must be a non-zero whole number.' });
      }
      computedDelta = parsedDelta;
    } else if (stockQuantity !== undefined) {
      const parsedTarget = parseNonNegativeInt(stockQuantity);
      if (parsedTarget === null) {
        return res.status(400).json({ error: 'Stock quantity must be a non-negative integer.' });
      }
      computedDelta = parsedTarget - product.stockQuantity;
    }

    await sequelize.transaction(async (transaction) => {
      const locked = await Product.findByPk(product.id, {
        transaction,
        lock: transaction.LOCK.UPDATE
      });

      if (lowStockThreshold !== undefined) {
        const parsedT = parseNonNegativeInt(lowStockThreshold);
        if (parsedT === null) {
          const err = new Error('Low-stock threshold must be a non-negative integer.');
          err.statusCode = 400;
          throw err;
        }
        locked.lowStockThreshold = parsedT;
      }

      if (computedDelta !== 0) {
        await adjustProductStock({
          product: locked,
          delta: computedDelta,
          movementType: chosenType,
          referenceType: 'ManualAdjustment',
          referenceId: locked.id,
          reason: cleanReason,
          performedBy: req.user.id,
          transaction
        });
      } else {
        locked.availabilityStatus = computeAvailabilityStatus(locked);
        await locked.save({ transaction });
      }
    });

    const updated = await Product.findByPk(product.id);

    if (updated.stockQuantity <= updated.lowStockThreshold) {
      await Promise.all([
        notifyRole({
          roleTarget: 'store_manager',
          type: 'LOW_STOCK',
          title: updated.stockQuantity === 0 ? 'Out of Stock Alert' : 'Low Stock Warning',
          message: `"${updated.name}" stock is now ${updated.stockQuantity}.`,
          link: '/admin/inventory'
        }),
        notifyRole({
          roleTarget: 'inventory_staff',
          type: 'LOW_STOCK',
          title: updated.stockQuantity === 0 ? 'Out of Stock Alert' : 'Low Stock Warning',
          message: `"${updated.name}" stock is now ${updated.stockQuantity}.`,
          link: '/admin/inventory'
        })
      ]);
    }

    await recordActivity({
      user: req.user,
      action: 'INVENTORY_ADJUSTED',
      entityType: 'Product',
      entityId: updated.id,
      previousValues: { stockQuantity: product.stockQuantity },
      newValues: { stockQuantity: updated.stockQuantity, movementType: chosenType },
      reason: cleanReason
    });

    return res.json(updated);
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return next(err);
  }
}

export async function notifyStockShortage(req, res, next) {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    const cleanNote = sanitizeText(req.body?.note || '', 300);
    const alertMsg = `${req.user.fullName} reported low/insufficient stock for "${product.name}" (Available: ${product.stockQuantity}, Reserved: ${product.reservedQuantity || 0})${cleanNote ? `: ${cleanNote}` : '.'}`;

    await Promise.all([
      notifyRole({
        roleTarget: 'store_manager',
        type: 'STOCK_SHORTAGE_ALERT',
        title: 'Stock Shortage Reported',
        message: alertMsg,
        link: '/admin/inventory'
      }),
      notifyRole({
        roleTarget: 'super_admin',
        type: 'STOCK_SHORTAGE_ALERT',
        title: 'Stock Shortage Reported',
        message: alertMsg,
        link: '/admin/inventory'
      })
    ]);

    await recordActivity({
      user: req.user,
      action: 'STOCK_SHORTAGE_NOTIFIED',
      entityType: 'Product',
      entityId: product.id,
      newValues: { stockQuantity: product.stockQuantity, reservedQuantity: product.reservedQuantity || 0 },
      reason: cleanNote || 'Insufficient stock alert from operations'
    });

    return res.json({ message: `Notified Store Manager and Owner about "${product.name}" stock.` });
  } catch (err) {
    return next(err);
  }
}

export async function listCategories(req, res, next) {
  try {
    const categories = await Category.findAll({
      include: [{ model: Category, as: 'subcategories', attributes: ['id', 'name', 'slug', 'parentId'] }]
    });
    return res.json(categories);
  } catch (err) {
    return next(err);
  }
}

export async function createCategory(req, res, next) {
  try {
    const name = sanitizeText(req.body.name, 80);
    const parentId = req.body.parentId ? sanitizeText(req.body.parentId, 64) : null;
    if (name.length < 2) {
      return res.status(400).json({ error: 'Category name must be at least 2 characters.' });
    }
    if (parentId) {
      const parent = await Category.findByPk(parentId);
      if (!parent) {
        return res.status(400).json({ error: 'Parent category does not exist.' });
      }
    }
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const existing = await Category.findOne({ where: { [Op.or]: [{ name }, { slug }] } });
    if (existing) {
      return res.status(409).json({ error: 'Category already exists.' });
    }
    const category = await Category.create({ name, slug, parentId });

    await recordActivity({
      user: req.user,
      action: 'CATEGORY_CREATED',
      entityType: 'Category',
      entityId: category.id,
      newValues: { name, slug, parentId }
    });

    return res.status(201).json(category);
  } catch (err) {
    return next(err);
  }
}
