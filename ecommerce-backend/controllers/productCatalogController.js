import { createHash } from 'crypto';
import { Op } from 'sequelize';
import {
  sequelize,
  BusinessSetting,
  Category,
  CategoryProductAttribute,
  InventoryMovement,
  Product,
  ProductAttribute,
  ProductVariant
} from '../models/index.js';
import { parseNonNegativeInt, parsePositiveInt, sanitizeText } from '../utils/validation.js';
import { computeAvailabilityStatus, publishBackInStock, syncProductVariantStock } from '../services/inventoryService.js';
import { recordActivity } from '../services/auditService.js';

function normalizeSlug(value) {
  return sanitizeText(value, 110)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function normalizeOptions(raw) {
  if (!Array.isArray(raw)) return null;
  const values = raw.map((value) => sanitizeText(String(value), 120)).filter(Boolean);
  if (values.length > 100 || new Set(values.map((value) => value.toLowerCase())).size !== values.length) return null;
  return values;
}

async function getCategoryAttributes(categoryId, transaction) {
  if (!categoryId) return [];
  const category = await Category.findByPk(categoryId, {
    transaction,
    include: [{ model: ProductAttribute, as: 'productAttributes', through: { attributes: ['isRequired', 'sortOrder'] } }]
  });
  return (category?.productAttributes || [])
    .filter((attribute) => attribute.isActive)
    .sort((a, b) => (a.CategoryProductAttribute?.sortOrder || 0) - (b.CategoryProductAttribute?.sortOrder || 0))
    .map((attribute) => ({
      id: attribute.id,
      name: attribute.name,
      slug: attribute.slug,
      type: attribute.type,
      unit: attribute.unit,
      options: attribute.options || [],
      isRequired: Boolean(attribute.CategoryProductAttribute?.isRequired)
    }));
}

function validateAttributeValues(rawValues, definitions) {
  const values = rawValues && typeof rawValues === 'object' && !Array.isArray(rawValues) ? rawValues : {};
  const allowedIds = new Set(definitions.map((definition) => definition.id));
  if (Object.keys(values).some((id) => !allowedIds.has(id))) return { error: 'A product variation contains an attribute that is not assigned to its category.' };

  const normalized = {};
  for (const definition of definitions) {
    const raw = values[definition.id];
    const missing = raw === undefined || raw === null || raw === '' || (Array.isArray(raw) && raw.length === 0);
    if (missing) {
      if (definition.isRequired) return { error: `${definition.name} is required for this category.` };
      continue;
    }

    if (definition.type === 'text') {
      const value = sanitizeText(String(raw), 250);
      if (!value) return { error: `${definition.name} must be valid text.` };
      normalized[definition.id] = value;
    } else if (definition.type === 'number' || definition.type === 'decimal') {
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0 || (definition.type === 'number' && !Number.isInteger(value))) {
        return { error: `${definition.name} must be a valid non-negative ${definition.type}.` };
      }
      normalized[definition.id] = value;
    } else if (definition.type === 'boolean') {
      if (typeof raw !== 'boolean') return { error: `${definition.name} must be true or false.` };
      normalized[definition.id] = raw;
    } else if (definition.type === 'select') {
      const value = sanitizeText(String(raw), 120);
      if (!definition.options.includes(value)) return { error: `Choose a valid ${definition.name} option.` };
      normalized[definition.id] = value;
    } else if (definition.type === 'multi_select') {
      if (!Array.isArray(raw) || raw.some((value) => !definition.options.includes(String(value)))) {
        return { error: `Choose valid ${definition.name} options.` };
      }
      normalized[definition.id] = [...new Set(raw.map((value) => String(value)))].sort();
    } else if (definition.type === 'measurement') {
      const value = Number(raw.value);
      if (!Number.isFinite(value) || value < 0) return { error: `${definition.name} must be a non-negative measurement.` };
      normalized[definition.id] = { value, unit: definition.unit || '' };
    }
  }
  return { values: normalized };
}

function makeCombinationKey(values) {
  const canonical = Object.keys(values).sort().map((key) => [key, values[key]]);
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

function formatVariant(variant, definitions) {
  const plain = variant.toJSON ? variant.toJSON() : variant;
  plain.attributes = definitions
    .filter((definition) => Object.hasOwn(plain.attributeValues || {}, definition.id))
    .map((definition) => ({
      attributeId: definition.id,
      name: definition.name,
      type: definition.type,
      unit: definition.unit,
      value: plain.attributeValues[definition.id]
    }));
  plain.availableQuantity = plain.stockQuantity;
  plain.availabilityStatus = !plain.isActive
    ? 'Unavailable'
    : plain.stockQuantity <= 0
      ? 'Out of Stock'
      : plain.stockQuantity <= plain.lowStockThreshold
        ? 'Low Stock'
        : 'In Stock';
  return plain;
}

export async function listProductAttributes(req, res, next) {
  try {
    const categoryId = req.query.categoryId ? sanitizeText(req.query.categoryId, 64) : null;
    const where = {};
    if (req.query.includeInactive !== 'true') where.isActive = true;
    const attributes = await ProductAttribute.findAll({
      where,
      include: [{ model: Category, as: 'categories', through: { attributes: ['isRequired', 'sortOrder'] } }],
      order: [['name', 'ASC']]
    });
    const result = categoryId
      ? attributes.filter((attribute) => (attribute.categories || []).some((category) => category.id === categoryId))
      : attributes;
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function saveProductAttribute(req, res, next) {
  try {
    const id = req.params.id || null;
    const name = sanitizeText(req.body?.name, 100);
    const type = sanitizeText(req.body?.type || 'text', 24);
    const description = sanitizeText(req.body?.description || '', 500);
    const unit = sanitizeText(req.body?.unit || '', 30);
    const slug = normalizeSlug(req.body?.slug || name);
    const options = ['select', 'multi_select'].includes(type) ? normalizeOptions(req.body?.options) : [];
    const assignments = Array.isArray(req.body?.categoryAssignments) ? req.body.categoryAssignments : [];

    if (name.length < 2 || slug.length < 2) return res.status(400).json({ error: 'Attribute name and slug must contain at least two characters.' });
    if (!['text', 'number', 'decimal', 'boolean', 'select', 'multi_select', 'measurement'].includes(type)) {
      return res.status(400).json({ error: 'Choose a supported product attribute type.' });
    }
    if (['select', 'multi_select'].includes(type) && (!options || options.length === 0)) {
      return res.status(400).json({ error: 'Selectable attributes need at least one unique option.' });
    }
    if (!assignments.length) return res.status(400).json({ error: 'Assign this attribute to at least one category.' });

    const uniqueAssignments = new Map();
    for (const assignment of assignments) {
      const categoryId = sanitizeText(assignment?.categoryId, 64);
      if (!categoryId || uniqueAssignments.has(categoryId)) return res.status(400).json({ error: 'Category assignments must be valid and unique.' });
      uniqueAssignments.set(categoryId, {
        categoryId,
        isRequired: assignment.isRequired === true,
        sortOrder: parseNonNegativeInt(assignment.sortOrder ?? 0) ?? 0
      });
    }
    const categories = await Category.findAll({ where: { id: [...uniqueAssignments.keys()] }, attributes: ['id'] });
    if (categories.length !== uniqueAssignments.size) return res.status(400).json({ error: 'One or more selected categories do not exist.' });

    const attribute = await sequelize.transaction(async (transaction) => {
      const current = id ? await ProductAttribute.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE }) : null;
      if (id && !current) {
        const error = new Error('Product attribute not found.');
        error.statusCode = 404;
        throw error;
      }
      const existingSlug = await ProductAttribute.findOne({ where: { slug }, transaction });
      if (existingSlug && existingSlug.id !== id) {
        const error = new Error('An attribute with this slug already exists.');
        error.statusCode = 409;
        throw error;
      }
      if (current) {
        const previousAssignments = await CategoryProductAttribute.findAll({ where: { attributeId: current.id }, transaction });
        const previousCategoryIds = previousAssignments.map((assignment) => assignment.categoryId);
        const selectedCategoryIds = [...uniqueAssignments.keys()];
        const affectedCategoryIds = [...new Set([...previousCategoryIds, ...selectedCategoryIds])];
        const products = await Product.findAll({ where: { categoryId: affectedCategoryIds }, attributes: ['id', 'categoryId'], transaction });
        const variants = products.length
          ? await ProductVariant.findAll({ where: { productId: products.map((product) => product.id) }, attributes: ['productId', 'attributeValues'], transaction })
          : [];
        const inUse = variants.some((variant) => Object.hasOwn(variant.attributeValues || {}, current.id));
        if (inUse && current.type !== type) {
          const error = new Error('This attribute is used by product variations. Create a new attribute instead of changing its data type.');
          error.statusCode = 409;
          throw error;
        }
        if (inUse && ['select', 'multi_select'].includes(type)) {
          const retained = new Set(options || []);
          const invalidatesExisting = variants.some((variant) => {
            const value = variant.attributeValues?.[current.id];
            const values = Array.isArray(value) ? value : value === undefined ? [] : [value];
            return values.some((entry) => typeof entry === 'string' && !retained.has(entry));
          });
          if (invalidatesExisting) {
            const error = new Error('An allowed value is currently used by a product variation and cannot be removed.');
            error.statusCode = 409;
            throw error;
          }
        }
        const removedCategoryHasValues = previousCategoryIds.some((categoryId) => !selectedCategoryIds.includes(categoryId)
          && products.filter((product) => product.categoryId === categoryId).some((product) => variants.some((variant) => variant.productId === product.id && Object.hasOwn(variant.attributeValues || {}, current.id))));
        if (removedCategoryHasValues) {
          const error = new Error('This attribute is used by existing variations in a category and cannot be unassigned.');
          error.statusCode = 409;
          throw error;
        }
      }
      const data = {
        name, slug, description: description || null, type, unit: unit || null, options,
        isActive: req.body?.isActive !== false
      };
      const saved = current ? await current.update(data, { transaction }) : await ProductAttribute.create(data, { transaction });
      await CategoryProductAttribute.destroy({ where: { attributeId: saved.id }, transaction });
      await CategoryProductAttribute.bulkCreate(
        [...uniqueAssignments.values()].map((assignment) => ({ ...assignment, attributeId: saved.id })),
        { transaction }
      );
      return saved;
    });

    await recordActivity({
      user: req.user,
      action: id ? 'PRODUCT_ATTRIBUTE_UPDATED' : 'PRODUCT_ATTRIBUTE_CREATED',
      entityType: 'ProductAttribute',
      entityId: attribute.id,
      newValues: { name, type, categoryIds: [...uniqueAssignments.keys()] }
    });
    return res.status(id ? 200 : 201).json(attribute);
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
    return next(err);
  }
}

export async function listCategoryProductAttributes(req, res, next) {
  try {
    const category = await Category.findByPk(req.params.categoryId);
    if (!category) return res.status(404).json({ error: 'Category not found.' });
    const attributes = await getCategoryAttributes(category.id);
    return res.json(attributes);
  } catch (err) {
    return next(err);
  }
}

export async function listProductVariants(req, res, next) {
  try {
    const product = await Product.findByPk(req.params.productId);
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    const definitions = await getCategoryAttributes(product.categoryId);
    const variants = await ProductVariant.findAll({
      where: { productId: product.id },
      order: [['createdAt', 'ASC']]
    });
    return res.json({
      product: product.toJSON(),
      attributes: definitions,
      variants: variants.map((variant) => formatVariant(variant, definitions))
    });
  } catch (err) {
    return next(err);
  }
}

export async function createProductVariant(req, res, next) {
  try {
    const productId = sanitizeText(req.params.productId, 64);
    const sku = sanitizeText(req.body?.sku, 100);
    const barcode = sanitizeText(req.body?.barcode || '', 100);
    const priceCents = parseNonNegativeInt(req.body?.priceCents);
    const discountRaw = req.body?.discountPriceCents;
    const discountPriceCents = discountRaw === undefined || discountRaw === null || discountRaw === ''
      ? null
      : parseNonNegativeInt(discountRaw);
    const stockToAdd = parseNonNegativeInt(req.body?.stockQuantity ?? 0);
    const lowStockThreshold = parseNonNegativeInt(req.body?.lowStockThreshold ?? 10);
    const maxPerOrder = parsePositiveInt(req.body?.maxPerOrder ?? 99);
    const weightGrams = req.body?.weightGrams === '' || req.body?.weightGrams == null
      ? null
      : parseNonNegativeInt(req.body.weightGrams);
    const image = sanitizeText(req.body?.image || '', 255);

    if (!sku || priceCents === null || stockToAdd === null || lowStockThreshold === null || !maxPerOrder || maxPerOrder > 99) {
      return res.status(400).json({ error: 'Enter a SKU, valid price, non-negative stock and threshold, and a quantity limit from 1 to 99.' });
    }
    if (discountRaw !== undefined && discountRaw !== null && discountRaw !== '' && discountPriceCents === null) {
      return res.status(400).json({ error: 'Discount price must be a non-negative integer in cents.' });
    }
    if (discountPriceCents !== null && discountPriceCents >= priceCents) return res.status(400).json({ error: 'Discount price must be lower than the regular price.' });
    if (weightGrams === null && req.body?.weightGrams !== undefined && req.body.weightGrams !== '') return res.status(400).json({ error: 'Weight must be a non-negative whole number of grams.' });
    if (stockToAdd > 0 && req.userRole !== 'super_admin' && !(req.userPermissions || []).includes('inventory.adjust')) {
      return res.status(403).json({ error: 'Inventory adjustment permission is required to add initial variant stock.' });
    }

    const created = await sequelize.transaction(async (transaction) => {
      const product = await Product.findByPk(productId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!product) {
        const error = new Error('Product not found.');
        error.statusCode = 404;
        throw error;
      }
      const definitions = await getCategoryAttributes(product.categoryId, transaction);
      const validated = validateAttributeValues(req.body?.attributeValues, definitions);
      if (validated.error) {
        const error = new Error(validated.error);
        error.statusCode = 400;
        throw error;
      }
      const combinationKey = makeCombinationKey(validated.values);
      const existingCombination = await ProductVariant.findOne({
        where: { productId, combinationKey },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (existingCombination) {
        const error = new Error('A product variation with the same attribute combination already exists.');
        error.statusCode = 409;
        throw error;
      }
      const existingSku = await ProductVariant.findOne({ where: { sku }, transaction });
      if (existingSku) {
        const error = new Error('That SKU is already assigned to another variation.');
        error.statusCode = 409;
        throw error;
      }
      if (barcode) {
        const existingBarcode = await ProductVariant.findOne({ where: { barcode }, transaction });
        if (existingBarcode) {
          const error = new Error('That barcode is already assigned to another variation.');
          error.statusCode = 409;
          throw error;
        }
      }

      const existingVariants = await ProductVariant.count({ where: { productId }, transaction });
      const transferredLegacyStock = existingVariants === 0 ? product.stockQuantity : 0;
      const initialStock = stockToAdd + transferredLegacyStock;
      const variant = await ProductVariant.create({
        productId,
        sku,
        barcode: barcode || null,
        combinationKey,
        attributeValues: validated.values,
        priceCents,
        discountPriceCents,
        stockQuantity: initialStock,
        lowStockThreshold,
        maxPerOrder,
        availabilityStatus: initialStock <= 0 ? 'Out of Stock' : initialStock <= lowStockThreshold ? 'Low Stock' : 'In Stock',
        image: image || null,
        weightGrams,
        dimensions: req.body?.dimensions && typeof req.body.dimensions === 'object' ? req.body.dimensions : {},
        isActive: req.body?.isActive !== false
      }, { transaction });

      if (transferredLegacyStock > 0) {
        product.stockQuantity = 0;
        product.reservedQuantity = 0;
        product.availabilityStatus = computeAvailabilityStatus(product);
        await product.save({ transaction });
      }
      if (initialStock > 0) {
        const movement = await InventoryMovement.create({
          productId,
          variantId: variant.id,
          movementType: 'Incoming',
          quantityDelta: initialStock,
          previousStock: 0,
          newStock: initialStock,
          referenceType: transferredLegacyStock ? 'LegacyVariantTransfer' : 'ProductVariantCreate',
          referenceId: variant.id,
          reason: transferredLegacyStock
            ? `Initial stock ${stockToAdd} plus ${transferredLegacyStock} units transferred from the legacy product stock.`
            : 'Initial product variation stock',
          performedBy: req.user.id
        }, { transaction });
        await publishBackInStock({ product, variant, movement, previousStock: 0, newStock: initialStock, transaction });
      }
      await syncProductVariantStock(productId, transaction);
      return { variant, definitions, product };
    });

    await recordActivity({
      user: req.user,
      action: 'PRODUCT_VARIANT_CREATED',
      entityType: 'ProductVariant',
      entityId: created.variant.id,
      newValues: { productId, sku, priceCents, stockQuantity: created.variant.stockQuantity }
    });
    return res.status(201).json(formatVariant(created.variant, created.definitions));
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
    if (err.name === 'SequelizeUniqueConstraintError') return res.status(409).json({ error: 'SKU, barcode, or attribute combination is already in use.' });
    return next(err);
  }
}

export async function updateProductVariant(req, res, next) {
  try {
    const variant = await ProductVariant.findByPk(req.params.variantId);
    if (!variant) return res.status(404).json({ error: 'Product variation not found.' });
    const product = await Product.findByPk(variant.productId);
    const definitions = await getCategoryAttributes(product?.categoryId);
    const allowedFields = ['sku', 'barcode', 'priceCents', 'discountPriceCents', 'lowStockThreshold', 'maxPerOrder', 'image', 'weightGrams', 'dimensions', 'isActive'];
    const updates = {};
    for (const field of allowedFields) {
      if (req.body?.[field] === undefined) continue;
      if (field === 'priceCents' || field === 'lowStockThreshold') {
        const parsed = parseNonNegativeInt(req.body[field]);
        if (parsed === null) return res.status(400).json({ error: `${field} must be a non-negative integer.` });
        updates[field] = parsed;
      } else if (field === 'discountPriceCents') {
        const parsed = req.body[field] === null || req.body[field] === '' ? null : parseNonNegativeInt(req.body[field]);
        if (req.body[field] !== null && req.body[field] !== '' && parsed === null) return res.status(400).json({ error: 'Discount price must be a non-negative integer in cents.' });
        updates[field] = parsed;
      } else if (field === 'maxPerOrder') {
        const parsed = parsePositiveInt(req.body[field]);
        if (!parsed || parsed > 99) return res.status(400).json({ error: 'Maximum quantity must be from 1 to 99.' });
        updates[field] = parsed;
      } else if (field === 'weightGrams') {
        const parsed = req.body[field] === null || req.body[field] === '' ? null : parseNonNegativeInt(req.body[field]);
        if (req.body[field] !== null && req.body[field] !== '' && parsed === null) return res.status(400).json({ error: 'Weight must be a non-negative whole number of grams.' });
        updates[field] = parsed;
      } else if (field === 'sku') {
        const value = sanitizeText(req.body[field], 100);
        if (!value) return res.status(400).json({ error: 'SKU is required.' });
        updates[field] = value;
      } else if (field === 'barcode') {
        updates[field] = sanitizeText(req.body[field] || '', 100) || null;
      } else if (field === 'image') {
        updates[field] = sanitizeText(req.body[field] || '', 255) || null;
      } else if (field === 'dimensions') {
        updates[field] = req.body[field] && typeof req.body[field] === 'object' ? req.body[field] : {};
      } else if (field === 'isActive') {
        updates[field] = req.body[field] === true;
      }
    }
    const finalPriceCents = updates.priceCents ?? variant.priceCents;
    const finalDiscountCents = updates.discountPriceCents !== undefined
      ? updates.discountPriceCents
      : variant.discountPriceCents;
    if (finalDiscountCents !== null && finalDiscountCents !== undefined && finalDiscountCents >= finalPriceCents) {
      return res.status(400).json({ error: 'Discount price must be lower than the regular price.' });
    }

    const priceChanging = (updates.priceCents !== undefined && updates.priceCents !== variant.priceCents)
      || (updates.discountPriceCents !== undefined && updates.discountPriceCents !== variant.discountPriceCents);
    if (priceChanging) {
      const permSet = new Set(req.userPermissions || []);
      const canOverridePrice = req.userRole === 'super_admin' || permSet.has('prices.override') || permSet.has('prices.approve');
      if (!canOverridePrice) {
        const policies = await BusinessSetting.findByPk('approval_policies');
        const configuredLimit = Number(policies?.settingValue?.priceChangeThresholdPercent ?? 10);
        const limitPercent = Number.isFinite(configuredLimit)
          ? Math.max(0, Math.min(100, configuredLimit))
          : 10;
        const withinLimit = (current, next) => {
          const baseline = Math.max(1, Number(current) || 0);
          return (Math.abs(Number(next) - Number(current || 0)) / baseline) * 100 <= limitPercent;
        };
        const canChangeWithinLimit = req.userRole === 'store_manager';
        const priceExceeds = updates.priceCents !== undefined
          && !withinLimit(variant.priceCents, updates.priceCents);
        const currentDiscountBaseline = variant.discountPriceCents ?? variant.priceCents;
        const nextDiscountBasis = updates.discountPriceCents !== undefined
          ? (updates.discountPriceCents ?? (updates.priceCents ?? variant.priceCents))
          : currentDiscountBaseline;
        const discountExceeds = updates.discountPriceCents !== undefined
          && !withinLimit(currentDiscountBaseline, nextDiscountBasis);
        if (!canChangeWithinLimit || priceExceeds || discountExceeds) {
          return res.status(403).json({
            error: `Variation price changes require price approval or the Store & Inventory Manager limit of ${limitPercent}%. Ask the Owner/General Manager to update this variation price.`
          });
        }
      }
    }
    if (req.body?.attributeValues !== undefined) {
      const validated = validateAttributeValues(req.body.attributeValues, definitions);
      if (validated.error) return res.status(400).json({ error: validated.error });
      const combinationKey = makeCombinationKey(validated.values);
      const duplicate = await ProductVariant.findOne({ where: { productId: product.id, combinationKey } });
      if (duplicate && duplicate.id !== variant.id) return res.status(409).json({ error: 'A variation with that attribute combination already exists.' });
      updates.attributeValues = validated.values;
      updates.combinationKey = combinationKey;
    }
    if (updates.sku && await ProductVariant.findOne({ where: { sku: updates.sku, id: { [Op.ne]: variant.id } } })) {
      return res.status(409).json({ error: 'That SKU is already assigned to another variation.' });
    }
    const updated = await sequelize.transaction(async (transaction) => {
      const locked = await ProductVariant.findByPk(variant.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!locked) {
        const error = new Error('Product variation not found.');
        error.statusCode = 404;
        throw error;
      }
      await locked.update(updates, { transaction });
      if (updates.isActive !== undefined) await syncProductVariantStock(locked.productId, transaction);
      return locked;
    });
    await recordActivity({ user: req.user, action: 'PRODUCT_VARIANT_UPDATED', entityType: 'ProductVariant', entityId: variant.id, newValues: updates });
    return res.json(formatVariant(updated, definitions));
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') return res.status(409).json({ error: 'SKU, barcode, or attribute combination is already in use.' });
    return next(err);
  }
}
