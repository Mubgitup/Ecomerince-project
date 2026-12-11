import { Op } from 'sequelize';
import {
  Category,
  CartItem,
  CustomerAddress,
  DeliveryBlackoutDate,
  DeliveryBooking,
  DeliveryProductRule,
  DeliveryTimeSlot,
  DeliveryZone,
  Order,
  Product,
  ProductVariant,
  sequelize
} from '../models/index.js';
import { getOrCreateCart } from '../utils/cartHelper.js';
import { parseNonNegativeInt, sanitizeText } from '../utils/validation.js';
import {
  calculateDeliveryCharge,
  dateTimeInZoneToEpoch,
  deliveryLeadMinutes,
  formatMinute,
  hasCapacity,
  parseDateOnly
} from '../services/deliveryScheduleService.js';
import { recordActivity } from '../services/auditService.js';

function addressSnapshot(address) {
  return {
    id: address.id,
    label: address.label,
    recipientName: address.recipientName,
    phone: address.phone,
    country: address.country,
    region: address.region,
    city: address.city,
    area: address.area,
    street: address.street,
    building: address.building,
    houseNumber: address.houseNumber,
    landmark: address.landmark,
    deliveryInstructions: address.deliveryInstructions,
    latitude: address.latitude,
    longitude: address.longitude
  };
}

function normalizeLocation(value) {
  return String(value || '').trim().toLocaleLowerCase();
}

async function resolveAddressZone(address, transaction) {
  const zones = await DeliveryZone.findAll({ where: { isActive: true }, transaction });
  const matches = zones.filter((zone) => normalizeLocation(zone.country) === normalizeLocation(address.country))
    .filter((zone) => !zone.region || normalizeLocation(zone.region) === normalizeLocation(address.region))
    .filter((zone) => !zone.city || normalizeLocation(zone.city) === normalizeLocation(address.city))
    .filter((zone) => !zone.area || normalizeLocation(zone.area) === normalizeLocation(address.area));
  matches.sort((left, right) => (
    Number(Boolean(right.area)) + Number(Boolean(right.city)) + Number(Boolean(right.region))
  ) - (
    Number(Boolean(left.area)) + Number(Boolean(left.city)) + Number(Boolean(left.region))
  ));
  return matches[0] || null;
}

async function loadCartItems(cartId, transaction) {
  const rows = await CartItem.findAll({ where: { cartId }, transaction });
  const items = [];
  for (const row of rows) {
    const product = await Product.findOne({ where: { id: row.productId, isActive: true }, transaction });
    if (!product) continue;
    const variant = row.variantId
      ? await ProductVariant.findOne({ where: { id: row.variantId, productId: product.id, isActive: true }, transaction })
      : null;
    items.push({ cartItem: row, product, variant, quantity: row.quantity });
  }
  return items;
}

async function findRuleForItem(item, transaction) {
  const specific = await DeliveryProductRule.findOne({
    where: { productId: item.product.id, isActive: true }, transaction,
    order: [['updatedAt', 'DESC']]
  });
  if (specific) return specific;
  if (!item.product.categoryId) return null;
  return DeliveryProductRule.findOne({
    where: { categoryId: item.product.categoryId, isActive: true }, transaction,
    order: [['updatedAt', 'DESC']]
  });
}

async function prepareDeliveryItems(items, transaction) {
  for (const item of items) {
    item.rule = await findRuleForItem(item, transaction);
    if (item.rule && !item.rule.isEligible) {
      const error = new Error(`"${item.product.name}" is not eligible for delivery.`);
      error.statusCode = 400;
      throw error;
    }
  }
  return items;
}

async function getScheduleContext({ addressId, userId, date, transaction, cartItems }) {
  const parsedDate = parseDateOnly(date);
  if (!parsedDate) {
    const error = new Error('Choose a valid delivery date in YYYY-MM-DD format.');
    error.statusCode = 400;
    throw error;
  }
  const address = await CustomerAddress.findOne({
    where: { id: addressId, userId },
    include: [{ model: DeliveryZone, as: 'zone' }],
    transaction
  });
  if (!address) {
    const error = new Error('Choose one of your saved delivery addresses.');
    error.statusCode = 400;
    throw error;
  }
  const zone = await resolveAddressZone(address, transaction);
  if (!zone) return { address, zone: null, parsedDate, items: cartItems, slots: [] };

  const items = await prepareDeliveryItems(cartItems, transaction);
  const rules = [...new Map(items.filter((item) => item.rule).map((item) => [item.rule.id, item.rule])).values()];
  const blockedItems = items.filter((item) => item.rule && !(item.rule.allowedWeekdays || []).includes(parsedDate.weekday));
  const weekdayAllowed = blockedItems.length === 0;
  const blackout = await DeliveryBlackoutDate.findOne({ where: { date }, transaction });
  const slots = await DeliveryTimeSlot.findAll({
    where: { dayOfWeek: parsedDate.weekday, isActive: true },
    order: [['startMinute', 'ASC']],
    transaction
  });
  const bookings = slots.length
    ? await DeliveryBooking.findAll({
        where: { deliveryDate: date, status: 'confirmed', timeSlotId: { [Op.in]: slots.map((slot) => slot.id) } },
        attributes: ['timeSlotId', 'capacityUnits'],
        transaction
      })
    : [];
  const usedBySlot = new Map();
  for (const booking of bookings) usedBySlot.set(booking.timeSlotId, (usedBySlot.get(booking.timeSlotId) || 0) + booking.capacityUnits);
  return { address, zone, parsedDate, items, rules, weekdayAllowed, blockedItems, blackout, slots, usedBySlot };
}

function toSlotResponse(context, subtotalCents, now = Date.now()) {
  const { zone, date, slots, usedBySlot, items, rules, weekdayAllowed, blockedItems, blackout } = context;
  const fee = calculateDeliveryCharge({ zone, rules, items, subtotalCents });
  const leadMinutes = deliveryLeadMinutes(rules);
  const blockedNames = (blockedItems || []).map((item) => item.product.name);
  const blockedSummary = blockedNames.length > 2
    ? `${blockedNames.slice(0, 2).join(', ')} and ${blockedNames.length - 2} more item(s)`
    : blockedNames.join(', ');
  return slots.map((slot) => {
    const startAtMs = dateTimeInZoneToEpoch(date, slot.startMinute, zone.timeZone || 'UTC');
    const endAtMs = dateTimeInZoneToEpoch(date, slot.endMinute % 1440, zone.timeZone || 'UTC');
    const used = usedBySlot.get(slot.id) || 0;
    const available = weekdayAllowed && !blackout && startAtMs !== null && startAtMs >= now + leadMinutes * 60000
      && hasCapacity(used, 1, slot.capacity);
    return {
      id: slot.id,
      name: slot.name,
      startMinute: slot.startMinute,
      endMinute: slot.endMinute,
      label: `${formatMinute(slot.startMinute)}–${formatMinute(slot.endMinute % 1440)}`,
      startAtMs,
      endAtMs,
      capacity: slot.capacity,
      capacityRemaining: Math.max(0, slot.capacity - used),
      available,
      unavailableReason: blackout ? 'No deliveries are scheduled for this date.'
        : !weekdayAllowed ? `${blockedSummary || 'One or more products'} cannot be delivered on this weekday. Choose another date.`
          : startAtMs === null ? 'This local time does not exist in the delivery timezone.'
            : startAtMs < now + leadMinutes * 60000 ? 'This time does not meet product preparation requirements.'
              : !hasCapacity(used, 1, slot.capacity) ? 'This delivery time has reached capacity.' : null,
      deliveryFeeCents: fee.totalCents,
      deliveryCharge: fee
    };
  });
}

export async function getCustomerDeliverySchedule(req, res, next) {
  try {
    const activeZoneCount = await DeliveryZone.count({ where: { isActive: true } });
    const activeSlotCount = await DeliveryTimeSlot.count({ where: { isActive: true } });
    if (activeZoneCount === 0 || activeSlotCount === 0) {
      return res.json({ supported: false, legacyOptions: true, slots: [] });
    }
    if (!req.query.addressId) {
      return res.json({ supported: true, covered: false, slots: [], error: 'Save a delivery address to see available dates and times.' });
    }
    const cart = await getOrCreateCart(req, { createIfMissing: false });
    const items = cart ? await loadCartItems(cart.id) : [];
    const subtotalCents = await calculateCartSubtotal(items);
    const context = await getScheduleContext({
      addressId: req.query.addressId,
      userId: req.user.id,
      date: req.query.date,
      cartItems: items
    });
    if (!context.zone) return res.json({ supported: true, covered: false, slots: [], error: 'This saved address is outside current delivery zones.' });
    const slots = toSlotResponse({ ...context, date: req.query.date }, subtotalCents);
    return res.json({
      supported: true,
      covered: true,
      date: req.query.date,
      timeZone: context.zone.timeZone || 'UTC',
      zone: { id: context.zone.id, name: context.zone.name },
      productRequirements: context.items.map((item) => ({
        productId: item.product.id,
        name: item.product.name,
        eligible: !item.rule || item.rule.isEligible,
        preparationMinutes: item.rule?.preparationMinutes || 0,
        handlingMinutes: item.rule?.handlingMinutes || 0,
        allowedWeekdays: item.rule?.allowedWeekdays || null,
        blockedOnSelectedDate: (context.blockedItems || []).some((blocked) => blocked.product.id === item.product.id),
        serviceMethod: item.rule?.serviceMethod || null
      })),
      schedulingConflicts: (context.blockedItems || []).map((item) => ({
        productId: item.product.id,
        name: item.product.name,
        allowedWeekdays: item.rule?.allowedWeekdays || [],
        reason: `${item.product.name} cannot be delivered on this weekday under its configured delivery rule.`
      })),
      slots
    });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
    return next(err);
  }
}

async function calculateCartSubtotal(items) {
  let subtotal = 0;
  for (const item of items) {
    const source = item.variant || item.product;
    const price = source.discountPriceCents !== null && source.discountPriceCents < source.priceCents
      ? source.discountPriceCents
      : source.priceCents;
    subtotal += price * item.quantity;
  }
  return subtotal;
}

export async function validateAndReserveDelivery({ addressId, deliveryDate, timeSlotId, userId, cartId, subtotalCents, transaction }) {
  const activeZoneCount = await DeliveryZone.count({ where: { isActive: true }, transaction });
  const activeSlotCount = await DeliveryTimeSlot.count({ where: { isActive: true }, transaction });
  if (activeZoneCount === 0 || activeSlotCount === 0) return { configured: false };

  const items = await loadCartItems(cartId, transaction);
  if (items.length === 0) {
    const error = new Error('Cart is empty.');
    error.statusCode = 400;
    throw error;
  }
  const context = await getScheduleContext({ addressId, userId, date: deliveryDate, transaction, cartItems: items });
  if (!context.zone) {
    const error = new Error('The selected address is outside the configured delivery zones.');
    error.statusCode = 400;
    throw error;
  }
  const slot = await DeliveryTimeSlot.findOne({
    where: { id: timeSlotId, dayOfWeek: context.parsedDate.weekday, isActive: true },
    transaction,
    lock: transaction.LOCK.UPDATE
  });
  if (!slot) {
    const error = new Error('The selected delivery time is unavailable. Choose another date and time.');
    error.statusCode = 409;
    throw error;
  }
  // The slot row lock serializes checkouts for this interval. Use a locking
  // read here so capacity sees bookings committed by the transaction ahead.
  const latestBookings = await DeliveryBooking.findAll({
    where: { deliveryDate, status: 'confirmed', timeSlotId: slot.id },
    attributes: ['capacityUnits'],
    transaction,
    lock: transaction.LOCK.UPDATE
  });
  context.usedBySlot.set(slot.id, latestBookings.reduce((sum, booking) => sum + booking.capacityUnits, 0));
  const responseSlots = toSlotResponse({ ...context, date: deliveryDate }, subtotalCents);
  const selected = responseSlots.find((entry) => entry.id === slot.id);
  if (!selected?.available) {
    const error = new Error(selected?.unavailableReason || 'The selected delivery time is no longer available.');
    error.statusCode = 409;
    throw error;
  }
  const charge = selected.deliveryCharge;
  return {
    configured: true,
    address: context.address,
    zone: context.zone,
    slot,
    date: deliveryDate,
    feeCents: charge.totalCents,
    charge,
    addressSnapshot: addressSnapshot(context.address),
    snapshot: {
      zoneId: context.zone.id,
      zoneName: context.zone.name,
      zoneTimeZone: context.zone.timeZone || 'UTC',
      timeSlotId: slot.id,
      timeSlotName: slot.name,
      startMinute: slot.startMinute,
      endMinute: slot.endMinute,
      timeLabel: selected.label,
      deliveryFeeCents: charge.totalCents,
      feeBreakdown: charge,
      productRequirements: items.map((item) => ({
        productId: item.product.id,
        variantId: item.variant?.id || null,
        name: item.product.name,
        sku: item.variant?.sku || null,
        preparationMinutes: item.rule?.preparationMinutes || 0,
        minimumLeadMinutes: item.rule?.minimumLeadMinutes || 0,
        handlingMinutes: item.rule?.handlingMinutes || 0,
        handlingFeeCents: item.rule?.handlingFeeCents || 0,
        allowedWeekdays: item.rule?.allowedWeekdays || null,
        serviceMethod: item.rule?.serviceMethod || null
      }))
    }
  };
}

export async function getDeliveryScheduleOverview(req, res, next) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const requestedDate = req.query.date ? sanitizeText(req.query.date, 10) : '';
    if (requestedDate && !parseDateOnly(requestedDate)) {
      return res.status(400).json({ error: 'Enter a valid date in YYYY-MM-DD format.' });
    }
    const where = { status: 'confirmed' };
    if (requestedDate) where.deliveryDate = requestedDate;
    else where.deliveryDate = { [Op.gte]: today };

    const bookings = await DeliveryBooking.findAll({
      where,
      include: [
        {
          model: DeliveryTimeSlot,
          as: 'timeSlot',
          attributes: ['id', 'name', 'dayOfWeek', 'startMinute', 'endMinute', 'capacity']
        },
        { model: DeliveryZone, as: 'zone', attributes: ['id', 'name', 'timeZone'] },
        {
          model: Order,
          as: 'order',
          attributes: [
            'id', 'orderStatus', 'deliveryName', 'deliveryPhone', 'deliveryAddress',
            'deliveryNotes', 'deliveryAddressSnapshot', 'shippingCents', 'deliveryDate',
            'deliveryStartMinute', 'deliveryEndMinute', 'deliveryTimeZone', 'userId'
          ]
        }
      ],
      order: [['deliveryDate', 'ASC'], ['createdAt', 'ASC']],
      limit: 500
    });

    const usage = new Map();
    for (const booking of bookings) {
      const key = `${booking.deliveryDate}|${booking.timeSlotId}`;
      const entry = usage.get(key) || {
        deliveryDate: booking.deliveryDate,
        timeSlotId: booking.timeSlotId,
        timeSlot: booking.timeSlot,
        usedUnits: 0,
        bookings: []
      };
      entry.usedUnits += booking.capacityUnits;
      entry.bookings.push(booking.id);
      usage.set(key, entry);
    }
    const conflicts = [...usage.values()]
      .filter((entry) => entry.timeSlot && entry.usedUnits > entry.timeSlot.capacity)
      .map((entry) => ({
        deliveryDate: entry.deliveryDate,
        timeSlotId: entry.timeSlotId,
        timeSlotName: entry.timeSlot?.name || 'Time slot',
        capacity: entry.timeSlot?.capacity || 0,
        bookedUnits: entry.usedUnits,
        overBy: entry.usedUnits - (entry.timeSlot?.capacity || 0),
        bookingIds: entry.bookings
      }));

    return res.json({
      date: requestedDate || null,
      fromDate: requestedDate ? null : today,
      totalBookings: bookings.length,
      totalCapacityUnits: bookings.reduce((sum, booking) => sum + booking.capacityUnits, 0),
      conflicts,
      bookings
    });
  } catch (err) {
    return next(err);
  }
}

export async function getDeliveryConfiguration(req, res, next) {  try {
    const [zones, slots, rules, blackouts] = await Promise.all([
      DeliveryZone.findAll({ order: [['country', 'ASC'], ['city', 'ASC'], ['name', 'ASC']] }),
      DeliveryTimeSlot.findAll({ order: [['dayOfWeek', 'ASC'], ['startMinute', 'ASC']] }),
      DeliveryProductRule.findAll({ include: [
        { model: Product, as: 'product', attributes: ['id', 'name'] },
        { model: Category, as: 'category', attributes: ['id', 'name'] }
      ], order: [['updatedAt', 'DESC']] }),
      DeliveryBlackoutDate.findAll({ order: [['date', 'ASC']] })
    ]);
    return res.json({ zones, slots, rules, blackouts });
  } catch (err) {
    return next(err);
  }
}

function parseMoney(value, field) {
  const parsed = parseNonNegativeInt(value);
  if (parsed === null) throw new Error(`${field} must be a non-negative integer in cents.`);
  return parsed;
}

export async function saveDeliveryZone(req, res, next) {
  try {
    const data = {
      name: sanitizeText(req.body?.name, 100),
      country: sanitizeText(req.body?.country, 100),
      region: sanitizeText(req.body?.region || '', 100) || null,
      city: sanitizeText(req.body?.city || '', 100) || null,
      area: sanitizeText(req.body?.area || '', 120) || null,
      timeZone: sanitizeText(req.body?.timeZone || 'UTC', 80),
      feeCents: parseMoney(req.body?.feeCents ?? 0, 'Base delivery fee'),
      perKilogramCents: parseMoney(req.body?.perKilogramCents ?? 0, 'Per-kilogram fee'),
      freeDeliveryThresholdCents: req.body?.freeDeliveryThresholdCents === '' || req.body?.freeDeliveryThresholdCents == null
        ? null : parseMoney(req.body.freeDeliveryThresholdCents, 'Free delivery threshold'),
      isActive: req.body?.isActive !== false
    };
    if (data.name.length < 2 || data.country.length < 2) return res.status(400).json({ error: 'Zone name and country are required.' });
    try { new Intl.DateTimeFormat('en', { timeZone: data.timeZone }); } catch { return res.status(400).json({ error: 'Enter a valid IANA timezone, such as Africa/Nairobi.' }); }
    const zone = req.params.id ? await DeliveryZone.findByPk(req.params.id) : null;
    if (req.params.id && !zone) return res.status(404).json({ error: 'Delivery zone not found.' });
    if (zone) await zone.update(data);
    else return res.status(201).json(await DeliveryZone.create(data));
    const saved = zone;
    await recordActivity({ user: req.user, action: zone ? 'DELIVERY_ZONE_UPDATED' : 'DELIVERY_ZONE_CREATED', entityType: 'DeliveryZone', entityId: saved?.id, newValues: data });
    return res.status(zone ? 200 : 201).json(saved);
  } catch (err) {
    if (err.message?.includes('cents.')) return res.status(400).json({ error: err.message });
    return next(err);
  }
}

export async function saveDeliveryTimeSlot(req, res, next) {
  try {
    const dayOfWeek = Number(req.body?.dayOfWeek);
    const startMinute = Number(req.body?.startMinute);
    const endMinute = Number(req.body?.endMinute);
    const capacity = Number(req.body?.capacity);
    const name = sanitizeText(req.body?.name, 80);
    if (!name || !Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6 || !Number.isInteger(startMinute) || startMinute < 0 || startMinute > 1439 || !Number.isInteger(endMinute) || endMinute <= startMinute || endMinute > 1440 || !Number.isInteger(capacity) || capacity < 1) {
      return res.status(400).json({ error: 'Enter a name, weekday 0–6, valid start/end minutes, and capacity of at least one.' });
    }
    const overlaps = await DeliveryTimeSlot.findAll({ where: { dayOfWeek, isActive: true, ...(req.params.id ? { id: { [Op.ne]: req.params.id } } : {}) } });
    if (overlaps.some((slot) => startMinute < slot.endMinute && endMinute > slot.startMinute)) {
      return res.status(409).json({ error: 'This time range overlaps another active slot for the same weekday.' });
    }
    const data = { name, dayOfWeek, startMinute, endMinute, capacity, isActive: req.body?.isActive !== false };
    const slot = req.params.id ? await DeliveryTimeSlot.findByPk(req.params.id) : null;
    if (req.params.id && !slot) return res.status(404).json({ error: 'Delivery time slot not found.' });
    if (slot) await slot.update(data);
    else return res.status(201).json(await DeliveryTimeSlot.create(data));
    await recordActivity({ user: req.user, action: 'DELIVERY_TIME_SLOT_UPDATED', entityType: 'DeliveryTimeSlot', entityId: slot.id, newValues: data });
    return res.json(slot);
  } catch (err) {
    return next(err);
  }
}

export async function saveDeliveryProductRule(req, res, next) {
  try {
    const productId = req.body?.productId ? sanitizeText(req.body.productId, 64) : null;
    const categoryId = req.body?.categoryId ? sanitizeText(req.body.categoryId, 64) : null;
    if (Boolean(productId) === Boolean(categoryId)) return res.status(400).json({ error: 'Choose either one product or one category for this delivery rule.' });
    if (productId && !(await Product.findByPk(productId))) return res.status(404).json({ error: 'Product not found.' });
    if (categoryId && !(await Category.findByPk(categoryId))) return res.status(404).json({ error: 'Category not found.' });
    const allowedWeekdays = req.body?.allowedWeekdays;
    if (allowedWeekdays !== undefined && (!Array.isArray(allowedWeekdays) || allowedWeekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6))) {
      return res.status(400).json({ error: 'Allowed delivery days must be weekdays numbered 0 through 6.' });
    }
    const nonnegative = (key, fallback = 0) => {
      const value = parseNonNegativeInt(req.body?.[key] ?? fallback);
      if (value === null) throw new Error(`${key} must be a non-negative whole number.`);
      return value;
    };
    const data = {
      productId, categoryId,
      isEligible: req.body?.isEligible !== false,
      preparationMinutes: nonnegative('preparationMinutes'),
      minimumLeadMinutes: nonnegative('minimumLeadMinutes'),
      handlingMinutes: nonnegative('handlingMinutes'),
      handlingFeeCents: nonnegative('handlingFeeCents'),
      handlingFeePerKilogramCents: nonnegative('handlingFeePerKilogramCents'),
      allowedWeekdays: allowedWeekdays || [0, 1, 2, 3, 4, 5, 6],
      serviceMethod: sanitizeText(req.body?.serviceMethod || '', 80) || null,
      restrictions: req.body?.restrictions && typeof req.body.restrictions === 'object' ? req.body.restrictions : {},
      isActive: req.body?.isActive !== false
    };
    const rule = req.params.id ? await DeliveryProductRule.findByPk(req.params.id) : null;
    if (req.params.id && !rule) return res.status(404).json({ error: 'Delivery rule not found.' });
    if (rule) await rule.update(data);
    else return res.status(201).json(await DeliveryProductRule.create(data));
    await recordActivity({ user: req.user, action: 'DELIVERY_RULE_UPDATED', entityType: 'DeliveryProductRule', entityId: rule.id, newValues: data });
    return res.json(rule);
  } catch (err) {
    if (err.message?.includes('whole number')) return res.status(400).json({ error: err.message });
    return next(err);
  }
}

export async function saveDeliveryBlackout(req, res, next) {
  try {
    if (!parseDateOnly(req.body?.date)) return res.status(400).json({ error: 'Enter a valid date in YYYY-MM-DD format.' });
    const data = { date: req.body.date, reason: sanitizeText(req.body?.reason || '', 250) || null };
    const [blackout, created] = await DeliveryBlackoutDate.findOrCreate({ where: { date: data.date }, defaults: data });
    if (!created) await blackout.update({ reason: data.reason });
    return res.status(created ? 201 : 200).json(blackout);
  } catch (err) {
    return next(err);
  }
}

export async function deleteDeliveryConfigurationRecord(req, res, next) {
  try {
    const { type, id } = req.params;
    const Model = type === 'zones' ? DeliveryZone : type === 'slots' ? DeliveryTimeSlot : type === 'rules' ? DeliveryProductRule : type === 'blackouts' ? DeliveryBlackoutDate : null;
    if (!Model) return res.status(404).json({ error: 'Configuration record not found.' });
    const record = await Model.findByPk(id);
    if (!record) return res.status(404).json({ error: 'Configuration record not found.' });
    if (type === 'zones' || type === 'slots' || type === 'rules') await record.update({ isActive: false });
    else await record.destroy();
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}
