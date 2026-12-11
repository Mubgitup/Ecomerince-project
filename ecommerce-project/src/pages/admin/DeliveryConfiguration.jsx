import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AdminLayout } from './AdminLayout.jsx';
import { OrdersDeliverySubNav } from './AdminSubNav.jsx';
import {
  getAdminCategories,
  getAdminProducts,
  getDeliveryConfiguration,
  getDeliveryScheduleOverview,
  getErrorMessage,
  removeDeliveryConfiguration,
  saveDeliveryConfiguration
} from '../../api.js';

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const moneyToCents = (value) => Math.round(Number(value || 0) * 100);
const centsToMoney = (value) => (Number(value || 0) / 100).toFixed(2);
const timeFromMinute = (value) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
const minuteFromTime = (value) => { const [hour, minute] = value.split(':').map(Number); return hour * 60 + minute; };

const blankZone = { name: '', country: '', region: '', city: '', area: '', timeZone: 'UTC', fee: '0', perKilogram: '0', freeThreshold: '', isActive: true };
const blankSlot = { name: '', dayOfWeek: '1', start: '09:00', end: '11:00', capacity: '10', isActive: true };
const blankRule = { productId: '', categoryId: '', isEligible: true, preparationMinutes: '0', minimumLeadMinutes: '0', handlingMinutes: '0', handlingFee: '0', perKgFee: '0', allowedWeekdays: [0, 1, 2, 3, 4, 5, 6], serviceMethod: '', isActive: true };

export function DeliveryConfiguration() {
  const [configuration, setConfiguration] = useState({ zones: [], slots: [], rules: [], blackouts: [] });
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [zone, setZone] = useState(blankZone);
  const [slot, setSlot] = useState(blankSlot);
  const [rule, setRule] = useState(blankRule);
  const [blackout, setBlackout] = useState({ date: '', reason: '' });
  const [editing, setEditing] = useState({ zone: '', slot: '', rule: '' });
  const [schedule, setSchedule] = useState({ bookings: [], conflicts: [], totalBookings: 0, totalCapacityUnits: 0 });
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [data, categoryRows, productRows] = await Promise.all([
        getDeliveryConfiguration(), getAdminCategories(), getAdminProducts({ limit: 100 })
      ]);
      setConfiguration(data);
      setCategories(Array.isArray(categoryRows) ? categoryRows : []);
      setProducts(productRows.products || []);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load delivery configuration.'));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const loadSchedule = useCallback(async (date = '') => {
    setScheduleLoading(true);
    try {
      const data = await getDeliveryScheduleOverview(date);
      setSchedule({
        bookings: data.bookings || [],
        conflicts: data.conflicts || [],
        totalBookings: data.totalBookings || 0,
        totalCapacityUnits: data.totalCapacityUnits || 0
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load the delivery booking overview.'));
    } finally {
      setScheduleLoading(false);
    }
  }, []);

  useEffect(() => { loadSchedule(scheduleDate); }, [loadSchedule, scheduleDate]);

  async function save(type, id, payload, reset) {
    setSaving(true); setError(''); setNotice('');
    try {
      await saveDeliveryConfiguration(type, id, payload);
      reset();
      setNotice('Delivery configuration saved.');
      await Promise.all([reload(), loadSchedule(scheduleDate)]);
    } catch (err) { setError(getErrorMessage(err, 'Could not save delivery configuration.')); }
    finally { setSaving(false); }
  }

  async function deactivate(type, id) {
    try {
      await removeDeliveryConfiguration(type, id);
      setNotice('Configuration record deactivated.');
      await Promise.all([reload(), loadSchedule(scheduleDate)]);
    } catch (err) { setError(getErrorMessage(err, 'Could not update this configuration.')); }
  }

  const zonePayload = () => ({
    name: zone.name, country: zone.country, region: zone.region, city: zone.city, area: zone.area,
    timeZone: zone.timeZone, feeCents: moneyToCents(zone.fee), perKilogramCents: moneyToCents(zone.perKilogram),
    freeDeliveryThresholdCents: zone.freeThreshold === '' ? null : moneyToCents(zone.freeThreshold), isActive: zone.isActive
  });
  const slotPayload = () => ({ name: slot.name, dayOfWeek: Number(slot.dayOfWeek), startMinute: minuteFromTime(slot.start), endMinute: minuteFromTime(slot.end), capacity: Number(slot.capacity), isActive: slot.isActive });
  const rulePayload = () => ({
    productId: rule.productId || null, categoryId: rule.productId ? null : rule.categoryId || null,
    isEligible: rule.isEligible, preparationMinutes: Number(rule.preparationMinutes),
    minimumLeadMinutes: Number(rule.minimumLeadMinutes), handlingMinutes: Number(rule.handlingMinutes),
    handlingFeeCents: moneyToCents(rule.handlingFee), handlingFeePerKilogramCents: moneyToCents(rule.perKgFee),
    allowedWeekdays: rule.allowedWeekdays, serviceMethod: rule.serviceMethod, isActive: rule.isActive
  });

  function editZone(row) {
    setEditing((current) => ({ ...current, zone: row.id }));
    setZone({ ...row, fee: centsToMoney(row.feeCents), perKilogram: centsToMoney(row.perKilogramCents), freeThreshold: row.freeDeliveryThresholdCents == null ? '' : centsToMoney(row.freeDeliveryThresholdCents) });
  }
  function editSlot(row) {
    setEditing((current) => ({ ...current, slot: row.id }));
    setSlot({ ...row, dayOfWeek: String(row.dayOfWeek), start: timeFromMinute(row.startMinute), end: timeFromMinute(row.endMinute === 1440 ? 1439 : row.endMinute), capacity: String(row.capacity) });
  }
  function editRule(row) {
    setEditing((current) => ({ ...current, rule: row.id }));
    setRule({ ...row, preparationMinutes: String(row.preparationMinutes), minimumLeadMinutes: String(row.minimumLeadMinutes), handlingMinutes: String(row.handlingMinutes), handlingFee: centsToMoney(row.handlingFeeCents), perKgFee: centsToMoney(row.handlingFeePerKilogramCents), allowedWeekdays: row.allowedWeekdays || [], serviceMethod: row.serviceMethod || '' });
  }

  const slotUsageRows = [...schedule.bookings.reduce((map, booking) => {
    const key = `${booking.deliveryDate}|${booking.timeSlotId}`;
    const entry = map.get(key) || {
      key,
      deliveryDate: booking.deliveryDate,
      timeSlot: booking.timeSlot,
      usedUnits: 0,
      bookings: 0
    };
    entry.usedUnits += booking.capacityUnits || 1;
    entry.bookings += 1;
    map.set(key, entry);
    return map;
  }, new Map()).values()].sort((left, right) => (
    `${left.deliveryDate}-${String(left.timeSlot?.startMinute || 0).padStart(4, '0')}`
      .localeCompare(`${right.deliveryDate}-${String(right.timeSlot?.startMinute || 0).padStart(4, '0')}`)
  ));

  return (
    <AdminLayout title="Delivery Schedule & Pricing">
      <title>Delivery Configuration | Operations Portal</title>
      <OrdersDeliverySubNav />
      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success" role="status">{notice}</div>}
      <p className="admin-help-text">Configure delivery coverage, local operating times, capacity, product preparation requirements and charges. Time slots are shared across active delivery zones; fees use cents internally and currency amounts here.</p>
      {loading ? <div className="admin-skeleton" style={{ height: 240 }} /> : (
        <div className="delivery-config-grid">
          <section className="admin-card">
            <h2>Delivery zones &amp; charges</h2>
            <form className="admin-form-grid" onSubmit={(event) => { event.preventDefault(); save('zones', editing.zone, zonePayload(), () => { setZone(blankZone); setEditing((current) => ({ ...current, zone: '' })); }); }}>
              <label>Zone name<input required value={zone.name} onChange={(e) => setZone({ ...zone, name: e.target.value })} /></label>
              <label>Country<input required value={zone.country} onChange={(e) => setZone({ ...zone, country: e.target.value })} /></label>
              <label>Region<input value={zone.region || ''} onChange={(e) => setZone({ ...zone, region: e.target.value })} /></label>
              <label>City<input value={zone.city || ''} onChange={(e) => setZone({ ...zone, city: e.target.value })} /></label>
              <label>Area<input value={zone.area || ''} onChange={(e) => setZone({ ...zone, area: e.target.value })} /></label>
              <label>Timezone<input required placeholder="Africa/Nairobi" value={zone.timeZone} onChange={(e) => setZone({ ...zone, timeZone: e.target.value })} /></label>
              <label>Base fee<input type="number" min="0" step="0.01" value={zone.fee} onChange={(e) => setZone({ ...zone, fee: e.target.value })} /></label>
              <label>Per kilogram<input type="number" min="0" step="0.01" value={zone.perKilogram} onChange={(e) => setZone({ ...zone, perKilogram: e.target.value })} /></label>
              <label>Free delivery from<input type="number" min="0" step="0.01" placeholder="Optional" value={zone.freeThreshold} onChange={(e) => setZone({ ...zone, freeThreshold: e.target.value })} /></label>
              <button className="admin-btn admin-btn-primary" disabled={saving}>{editing.zone ? 'Save zone' : 'Add zone'}</button>
              {editing.zone && <button type="button" className="admin-btn admin-btn-secondary" onClick={() => { setZone(blankZone); setEditing((current) => ({ ...current, zone: '' })); }}>Cancel</button>}
            </form>
            <div className="delivery-config-list">{configuration.zones.map((row) => <article key={row.id} className="delivery-config-row"><div><strong>{row.name}</strong><span>{[row.area, row.city, row.region, row.country].filter(Boolean).join(', ')} · {row.timeZone} · ${centsToMoney(row.feeCents)} base + ${centsToMoney(row.perKilogramCents)}/kg {row.isActive ? '' : '· inactive'}</span></div><button type="button" className="admin-btn admin-btn-secondary" onClick={() => editZone(row)}>Edit</button>{row.isActive && <button type="button" className="admin-btn admin-btn-danger" onClick={() => deactivate('zones', row.id)}>Disable</button>}</article>)}</div>
          </section>

          <section className="admin-card">
            <h2>Operating time slots</h2>
            <form className="admin-form-grid" onSubmit={(event) => { event.preventDefault(); save('slots', editing.slot, slotPayload(), () => { setSlot(blankSlot); setEditing((current) => ({ ...current, slot: '' })); }); }}>
              <label>Slot name<input required value={slot.name} onChange={(e) => setSlot({ ...slot, name: e.target.value })} /></label>
              <label>Day<select value={slot.dayOfWeek} onChange={(e) => setSlot({ ...slot, dayOfWeek: e.target.value })}>{weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>
              <label>Starts<input type="time" required value={slot.start} onChange={(e) => setSlot({ ...slot, start: e.target.value })} /></label>
              <label>Ends<input type="time" required value={slot.end} onChange={(e) => setSlot({ ...slot, end: e.target.value })} /></label>
              <label>Order capacity<input type="number" min="1" required value={slot.capacity} onChange={(e) => setSlot({ ...slot, capacity: e.target.value })} /></label>
              <button className="admin-btn admin-btn-primary" disabled={saving}>{editing.slot ? 'Save time slot' : 'Add time slot'}</button>
              {editing.slot && <button type="button" className="admin-btn admin-btn-secondary" onClick={() => { setSlot(blankSlot); setEditing((current) => ({ ...current, slot: '' })); }}>Cancel</button>}
            </form>
            <div className="delivery-config-list">{configuration.slots.map((row) => <article key={row.id} className="delivery-config-row"><div><strong>{row.name}</strong><span>{weekdays[row.dayOfWeek]} · {timeFromMinute(row.startMinute)}–{timeFromMinute(row.endMinute % 1440)} · capacity {row.capacity} {row.isActive ? '' : '· inactive'}</span></div><button type="button" className="admin-btn admin-btn-secondary" onClick={() => editSlot(row)}>Edit</button>{row.isActive && <button type="button" className="admin-btn admin-btn-danger" onClick={() => deactivate('slots', row.id)}>Disable</button>}</article>)}</div>
          </section>

          <section className="admin-card">
            <h2>Product &amp; category delivery rules</h2>
            <form className="admin-form-grid" onSubmit={(event) => { event.preventDefault(); save('rules', editing.rule, rulePayload(), () => { setRule(blankRule); setEditing((current) => ({ ...current, rule: '' })); }); }}>
              <label>Product (optional)<select value={rule.productId || ''} onChange={(e) => setRule({ ...rule, productId: e.target.value, categoryId: e.target.value ? '' : rule.categoryId })}><option value="">Use category rule</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label>
              <label>Category<select value={rule.categoryId || ''} disabled={Boolean(rule.productId)} onChange={(e) => setRule({ ...rule, categoryId: e.target.value })}><option value="">Choose category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
              <label><span>Delivery eligible</span><input type="checkbox" checked={rule.isEligible} onChange={(e) => setRule({ ...rule, isEligible: e.target.checked })} /></label>
              <label>Preparation minutes<input type="number" min="0" value={rule.preparationMinutes} onChange={(e) => setRule({ ...rule, preparationMinutes: e.target.value })} /></label>
              <label>Minimum lead minutes<input type="number" min="0" value={rule.minimumLeadMinutes} onChange={(e) => setRule({ ...rule, minimumLeadMinutes: e.target.value })} /></label>
              <label>Handling minutes<input type="number" min="0" value={rule.handlingMinutes} onChange={(e) => setRule({ ...rule, handlingMinutes: e.target.value })} /></label>
              <label>Handling charge / item<input type="number" min="0" step="0.01" value={rule.handlingFee} onChange={(e) => setRule({ ...rule, handlingFee: e.target.value })} /></label>
              <label>Handling charge / kg<input type="number" min="0" step="0.01" value={rule.perKgFee} onChange={(e) => setRule({ ...rule, perKgFee: e.target.value })} /></label>
              <label>Delivery method<input value={rule.serviceMethod} onChange={(e) => setRule({ ...rule, serviceMethod: e.target.value })} placeholder="Optional handling/service note" /></label>
              <fieldset className="delivery-weekdays"><legend>Allowed delivery days</legend>{weekdays.map((day, index) => <label key={day}><input type="checkbox" checked={rule.allowedWeekdays.includes(index)} onChange={(e) => setRule({ ...rule, allowedWeekdays: e.target.checked ? [...rule.allowedWeekdays, index].sort() : rule.allowedWeekdays.filter((value) => value !== index) })} />{day}</label>)}</fieldset>
              <button className="admin-btn admin-btn-primary" disabled={saving}>{editing.rule ? 'Save rule' : 'Add rule'}</button>
              {editing.rule && <button type="button" className="admin-btn admin-btn-secondary" onClick={() => { setRule(blankRule); setEditing((current) => ({ ...current, rule: '' })); }}>Cancel</button>}
            </form>
            <div className="delivery-config-list">{configuration.rules.map((row) => <article key={row.id} className="delivery-config-row"><div><strong>{row.product?.name || row.category?.name || 'Rule'}{row.product ? ' · product' : ' · category'}</strong><span>{row.isEligible ? `Prep ${row.preparationMinutes}m · lead ${row.minimumLeadMinutes}m · handling ${row.handlingMinutes}m` : 'Delivery disabled'}{row.serviceMethod ? ` · ${row.serviceMethod}` : ''}</span></div><button type="button" className="admin-btn admin-btn-secondary" onClick={() => editRule(row)}>Edit</button>{row.isActive && <button type="button" className="admin-btn admin-btn-danger" onClick={() => deactivate('rules', row.id)}>Disable</button>}</article>)}</div>
          </section>

          <section className="admin-card">
            <h2>Unavailable dates</h2>
            <form className="admin-form-grid" onSubmit={(event) => { event.preventDefault(); save('blackouts', '', blackout, () => setBlackout({ date: '', reason: '' })); }}>
              <label>Date<input type="date" required value={blackout.date} onChange={(e) => setBlackout({ ...blackout, date: e.target.value })} /></label>
              <label>Reason<input value={blackout.reason} onChange={(e) => setBlackout({ ...blackout, reason: e.target.value })} /></label>
              <button className="admin-btn admin-btn-primary" disabled={saving}>Block date</button>
            </form>
            <div className="delivery-config-list">{configuration.blackouts.map((row) => <article key={row.id} className="delivery-config-row"><div><strong>{row.date}</strong><span>{row.reason || 'Unavailable'}</span></div><button type="button" className="admin-btn admin-btn-danger" onClick={() => deactivate('blackouts', row.id)}>Remove</button></article>)}</div>
          </section>

          <section className="admin-card delivery-schedule-overview">
            <div className="admin-toolbar">
              <div>
                <h2>Delivery booking overview</h2>
                <p className="admin-help-text">Confirmed bookings reserve capacity when the order is placed. Conflicts show slots where recorded bookings exceed the configured capacity, or where manual changes bypassed the normal checkout checks.</p>
              </div>
              <div className="schedule-overview-controls">
                <label>Filter date<input type="date" value={scheduleDate} onChange={(event) => setScheduleDate(event.target.value)} /></label>
                {scheduleDate && <button type="button" className="admin-btn admin-btn-secondary" onClick={() => setScheduleDate('')}>Show upcoming</button>}
                <button type="button" className="admin-btn admin-btn-secondary" disabled={scheduleLoading} onClick={() => loadSchedule(scheduleDate)}>Refresh</button>
              </div>
            </div>
            {scheduleLoading ? <div className="admin-skeleton" style={{ height: 160 }} /> : (
              <>
                {schedule.conflicts.length > 0 ? (
                  <div className="schedule-overview-grid" role="alert">
                    <h3>Capacity conflicts</h3>
                    {schedule.conflicts.map((conflict) => (
                      <div className="schedule-overview-row schedule-conflict-row" key={`${conflict.deliveryDate}-${conflict.timeSlotId}`}>
                        <strong>{conflict.deliveryDate} · {conflict.timeSlotName}</strong>
                        <span>Booked {conflict.bookedUnits} capacity units against a limit of {conflict.capacity} (over by {conflict.overBy}).</span>
                        <span>Review {conflict.bookingIds.length} booking(s) before changing this slot.</span>
                      </div>
                    ))}
                  </div>
                ) : <p className="admin-help-text">No capacity conflicts in this view.</p>}

                <div className="admin-toolbar">
                  <h3>Slot load</h3>
                  <span className="admin-help-text">{schedule.totalBookings} booking(s) · {schedule.totalCapacityUnits} capacity unit(s) reserved</span>
                </div>
                {slotUsageRows.length === 0 ? <div className="admin-empty">No confirmed delivery bookings for this view.</div> : (
                  <div className="schedule-overview-grid">
                    {slotUsageRows.map((row) => {
                      const capacity = row.timeSlot?.capacity || 0;
                      const over = capacity > 0 && row.usedUnits > capacity;
                      return (
                        <div className={`schedule-overview-row ${over ? 'schedule-conflict-row' : ''}`} key={row.key}>
                          <strong>{row.deliveryDate} · {row.timeSlot?.name || 'Time slot'}{row.timeSlot ? ` (${timeFromMinute(row.timeSlot.startMinute)}–${timeFromMinute(row.timeSlot.endMinute % 1440)})` : ''}</strong>
                          <span>{row.usedUnits} of {capacity || '—'} capacity units used by {row.bookings} booking(s).{over ? ' Over capacity.' : ''}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <h3>Bookings</h3>
                {schedule.bookings.length === 0 ? <div className="admin-empty">No confirmed bookings.</div> : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead><tr><th>Date</th><th>Time slot</th><th>Zone</th><th>Order</th><th>Recipient</th><th>Delivery address</th><th>Units</th></tr></thead>
                      <tbody>{schedule.bookings.map((booking) => (
                        <tr key={booking.id}>
                          <td>{booking.deliveryDate}</td>
                          <td>{booking.timeSlot?.name || 'Slot'}{booking.timeSlot ? <div className="admin-help-text">{timeFromMinute(booking.timeSlot.startMinute)}–{timeFromMinute(booking.timeSlot.endMinute % 1440)}</div> : null}</td>
                          <td>{booking.zone?.name || '—'}<div className="admin-help-text">{booking.zone?.timeZone || ''}</div></td>
                          <td>{booking.order?.id ? <Link className="admin-store-link" to={`/admin/orders/${booking.order.id}`}>{String(booking.order.id).slice(0, 8)}…</Link> : '—'}<div className="admin-help-text">{booking.order?.orderStatus || ''}</div></td>
                          <td>{booking.order?.deliveryName || '—'}<div className="admin-help-text">{booking.order?.deliveryPhone || ''}</div></td>
                          <td>{booking.order?.deliveryAddress || '—'}</td>
                          <td>{booking.capacityUnits}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </AdminLayout>
  );
}
