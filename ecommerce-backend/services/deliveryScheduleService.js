export function parseDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day, weekday: date.getUTCDay() };
}

export function formatMinute(minute) {
  const hour24 = Math.floor(minute / 60) % 24;
  const minutePart = minute % 60;
  const suffix = hour24 < 12 ? 'AM' : 'PM';
  const hour12 = hour24 % 12 || 12;
  return `${String(hour12).padStart(2, '0')}:${String(minutePart).padStart(2, '0')} ${suffix}`;
}

function zonedParts(epoch, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date(epoch));
  return Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, Number(part.value)]));
}

export function dateTimeInZoneToEpoch(dateOnly, minute, timeZone) {
  const date = parseDateOnly(dateOnly);
  if (!date || !Number.isInteger(minute) || minute < 0 || minute > 1439) return null;
  try {
    let candidate = Date.UTC(date.year, date.month - 1, date.day, Math.floor(minute / 60), minute % 60);
    const expected = Date.UTC(date.year, date.month - 1, date.day, Math.floor(minute / 60), minute % 60);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const local = zonedParts(candidate, timeZone);
      const represented = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
      const correction = expected - represented;
      if (correction === 0) return candidate;
      candidate += correction;
    }
    const final = zonedParts(candidate, timeZone);
    return final.year === date.year && final.month === date.month && final.day === date.day && final.hour === Math.floor(minute / 60) && final.minute === minute % 60
      ? candidate
      : null;
  } catch {
    return null;
  }
}

export function deliveryLeadMinutes(rules) {
  return rules.reduce((maximum, rule) => Math.max(
    maximum,
    Number(rule.minimumLeadMinutes || 0),
    Number(rule.preparationMinutes || 0) + Number(rule.handlingMinutes || 0)
  ), 0);
}

export function calculateDeliveryCharge({ zone, rules, items, subtotalCents }) {
  const totalWeightGrams = items.reduce((sum, item) => sum + Number(item.variant?.weightGrams || 0) * item.quantity, 0);
  const kilograms = Math.ceil(totalWeightGrams / 1000);
  const baseFee = zone.freeDeliveryThresholdCents !== null && zone.freeDeliveryThresholdCents !== undefined && subtotalCents >= zone.freeDeliveryThresholdCents
    ? 0
    : Number(zone.feeCents || 0);
  const weightFee = kilograms * Number(zone.perKilogramCents || 0);
  const handlingFee = rules.reduce((sum, rule) => {
    const matchingItems = items.filter((item) => item.rule?.id === rule.id);
    const quantity = matchingItems.reduce((lineTotal, item) => lineTotal + item.quantity, 0);
    const weight = matchingItems.reduce((lineWeight, item) => lineWeight + Number(item.variant?.weightGrams || 0) * item.quantity, 0);
    return sum + quantity * Number(rule.handlingFeeCents || 0) + Math.ceil(weight / 1000) * Number(rule.handlingFeePerKilogramCents || 0);
  }, 0);
  return {
    baseFeeCents: baseFee,
    weightFeeCents: weightFee,
    handlingFeeCents: handlingFee,
    totalCents: baseFee + weightFee + handlingFee,
    totalWeightGrams
  };
}

export function hasCapacity(usedUnits, requestedUnits, capacity) {
  return Number.isInteger(usedUnits) && Number.isInteger(requestedUnits) && Number.isInteger(capacity)
    && usedUnits >= 0 && requestedUnits > 0 && usedUnits + requestedUnits <= capacity;
}
