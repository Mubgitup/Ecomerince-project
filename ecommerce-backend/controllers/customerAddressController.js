import { Op } from 'sequelize';
import { CustomerAddress, DeliveryZone } from '../models/index.js';
import { sanitizeText } from '../utils/validation.js';

const addressFields = [
  'label', 'recipientName', 'phone', 'country', 'region', 'city', 'area',
  'street', 'building', 'houseNumber', 'landmark', 'deliveryInstructions'
];

function parseCoordinate(value, minimum, maximum) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < minimum || parsed > maximum) return Number.NaN;
  return Number(parsed.toFixed(7));
}

function cleanAddress(body = {}) {
  const result = {};
  for (const field of addressFields) {
    const max = field === 'deliveryInstructions' || field === 'landmark' ? 500 : 180;
    result[field] = sanitizeText(body[field] ?? '', max);
  }
  result.label = result.label || 'Other';
  result.latitude = parseCoordinate(body.latitude, -90, 90);
  result.longitude = parseCoordinate(body.longitude, -180, 180);
  return result;
}

function normalize(value) {
  return String(value || '').trim().toLocaleLowerCase();
}

async function matchZone(address) {
  const zones = await DeliveryZone.findAll({ where: { isActive: true } });
  return zones
    .filter((zone) => normalize(zone.country) === normalize(address.country))
    .filter((zone) => !zone.region || normalize(zone.region) === normalize(address.region))
    .filter((zone) => !zone.city || normalize(zone.city) === normalize(address.city))
    .filter((zone) => !zone.area || normalize(zone.area) === normalize(address.area))
    .sort((left, right) => {
      const specificity = (zone) => Number(Boolean(zone.region)) + Number(Boolean(zone.city)) + Number(Boolean(zone.area));
      return specificity(right) - specificity(left);
    })[0] || null;
}

function validateAddress(address) {
  const required = ['recipientName', 'phone', 'country', 'city', 'street'];
  const missing = required.find((field) => address[field].length < (field === 'phone' ? 5 : 2));
  if (missing) return `${missing[0].toUpperCase()}${missing.slice(1)} is required.`;
  if (Number.isNaN(address.latitude) || Number.isNaN(address.longitude)) {
    return 'Latitude must be between -90 and 90, and longitude between -180 and 180.';
  }
  if ((address.latitude === null) !== (address.longitude === null)) {
    return 'Provide both latitude and longitude, or leave both empty.';
  }
  return '';
}

export async function listCustomerAddresses(req, res, next) {
  try {
    const addresses = await CustomerAddress.findAll({
      where: { userId: req.user.id },
      include: [{ model: DeliveryZone, as: 'zone', attributes: ['id', 'name', 'timeZone'] }],
      order: [['isDefault', 'DESC'], ['createdAt', 'DESC']]
    });
    return res.json(addresses);
  } catch (err) {
    return next(err);
  }
}

export async function createCustomerAddress(req, res, next) {
  try {
    const values = cleanAddress(req.body);
    const validationError = validateAddress(values);
    if (validationError) return res.status(400).json({ error: validationError });
    const currentCount = await CustomerAddress.count({ where: { userId: req.user.id } });
    if (currentCount >= 30) return res.status(400).json({ error: 'You can save up to 30 delivery addresses.' });

    const zone = await matchZone(values);
    const address = await CustomerAddress.create({
      ...values,
      userId: req.user.id,
      zoneId: zone?.id || null,
      isDefault: Boolean(req.body?.isDefault) || currentCount === 0
    });
    if (address.isDefault) {
      await CustomerAddress.update({ isDefault: false }, { where: { userId: req.user.id, id: { [Op.ne]: address.id } } });
    }
    return res.status(201).json(address);
  } catch (err) {
    return next(err);
  }
}

export async function updateCustomerAddress(req, res, next) {
  try {
    const address = await CustomerAddress.findOne({ where: { id: req.params.id, userId: req.user.id } });
    if (!address) return res.status(404).json({ error: 'Delivery address not found.' });
    const values = cleanAddress({ ...address.toJSON(), ...req.body });
    const validationError = validateAddress(values);
    if (validationError) return res.status(400).json({ error: validationError });
    const zone = await matchZone(values);
    await address.update({ ...values, zoneId: zone?.id || null });
    if (req.body?.isDefault === true) {
      await CustomerAddress.update({ isDefault: false }, { where: { userId: req.user.id, id: { [Op.ne]: address.id } } });
      address.isDefault = true;
      await address.save();
    } else if (req.body?.isDefault === false && address.isDefault) {
      const replacement = await CustomerAddress.findOne({ where: { userId: req.user.id, id: { [Op.ne]: address.id } }, order: [['createdAt', 'ASC']] });
      if (replacement) await replacement.update({ isDefault: true });
      address.isDefault = false;
      await address.save();
    }
    return res.json(address);
  } catch (err) {
    return next(err);
  }
}

export async function deleteCustomerAddress(req, res, next) {
  try {
    const address = await CustomerAddress.findOne({ where: { id: req.params.id, userId: req.user.id } });
    if (!address) return res.status(404).json({ error: 'Delivery address not found.' });
    const wasDefault = address.isDefault;
    await address.destroy();
    if (wasDefault) {
      const replacement = await CustomerAddress.findOne({ where: { userId: req.user.id }, order: [['createdAt', 'ASC']] });
      if (replacement) await replacement.update({ isDefault: true });
    }
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

export async function setDefaultCustomerAddress(req, res, next) {
  try {
    const address = await CustomerAddress.findOne({ where: { id: req.params.id, userId: req.user.id } });
    if (!address) return res.status(404).json({ error: 'Delivery address not found.' });
    await CustomerAddress.update({ isDefault: false }, { where: { userId: req.user.id } });
    address.isDefault = true;
    await address.save();
    return res.json(address);
  } catch (err) {
    return next(err);
  }
}
