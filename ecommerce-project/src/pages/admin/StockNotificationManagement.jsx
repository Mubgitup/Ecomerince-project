import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AdminLayout } from './AdminLayout.jsx';
import { StoreSubNav } from './AdminSubNav.jsx';
import {
  cancelManagedStockSubscription,
  getBackInStockHistory,
  getErrorMessage,
  getStockNotificationManagement
} from '../../api.js';

export function StockNotificationManagement() {
  const [data, setData] = useState({ subscriptions: [], deliveries: [] });
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState('active');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [result, history] = await Promise.all([
        getStockNotificationManagement({ status }), getBackInStockHistory()
      ]);
      setData(result);
      setEvents(Array.isArray(history) ? history : []);
      setError('');
    } catch (err) { setError(getErrorMessage(err, 'Could not load restock notification records.')); }
    finally { setLoading(false); }
  }, [status]);

  useEffect(() => { load(); }, [load]);

  async function cancelRequest(id) {
    try {
      const result = await cancelManagedStockSubscription(id);
      setNotice(result.message || 'Request cancelled.');
      await load();
    } catch (err) { setError(getErrorMessage(err, 'Could not cancel this restock request.')); }
  }

  const deliveriesByEvent = new Map((data.deliveries || []).map((delivery) => [delivery.eventId, (data.deliveries || []).filter((entry) => entry.eventId === delivery.eventId)]));

  return (
    <AdminLayout title="Back-in-Stock Notifications">
      <title>Restock Notifications | Operations Portal</title>
      <StoreSubNav />
      <div className="admin-toolbar">
        <p className="admin-help-text">Customers receive an in-app notification when their subscribed product or variation is replenished. Delivery attempts and outcomes are kept below.</p>
        <Link className="admin-btn admin-btn-secondary" to="/admin/inventory">Inventory</Link>
      </div>
      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success" role="status">{notice}</div>}
      <section className="admin-card">
        <div className="admin-toolbar"><h2>Customer requests</h2><select className="admin-select" value={status} onChange={(event) => setStatus(event.target.value)}><option value="active">Waiting for stock</option><option value="notified">Already notified</option><option value="cancelled">Cancelled</option></select></div>
        {loading ? <div className="admin-skeleton" style={{ height: 180 }} /> : data.subscriptions.length === 0 ? <div className="admin-empty">No requests in this status.</div> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Product</th><th>Variation</th><th>Customer</th><th>Requested</th><th>Status</th><th>Action</th></tr></thead><tbody>{data.subscriptions.map((subscription) => <tr key={subscription.id}>
          <td>{subscription.product?.name || 'Removed product'}</td>
          <td>{subscription.variant?.sku || 'Any available product stock'}</td>
          <td>{subscription.user?.fullName || 'Customer'}<div className="admin-help-text">{subscription.emailAddress}</div></td>
          <td>{new Date(subscription.createdAt).toLocaleString()}</td>
          <td><span className={`admin-badge ${subscription.status === 'active' ? 'badge-yellow' : 'badge-green'}`}>{subscription.status}</span></td>
          <td>{subscription.status === 'active' && <button className="admin-btn admin-btn-danger" type="button" onClick={() => cancelRequest(subscription.id)}>Cancel request</button>}</td>
        </tr>)}</tbody></table></div>}
      </section>
      <section className="admin-card">
        <h2>Restock events &amp; delivery history</h2>
        {loading ? <div className="admin-skeleton" style={{ height: 140 }} /> : events.length === 0 ? <div className="admin-empty">No back-in-stock events have occurred yet.</div> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Product</th><th>Variation</th><th>Stock change</th><th>Event time</th><th>In-app delivery attempts</th><th>Outcome</th></tr></thead><tbody>{events.map((event) => {
          const deliveries = deliveriesByEvent.get(event.id) || event.deliveries || [];
          return <tr key={event.id}><td>{event.product?.name || 'Product'}</td><td>{event.variant?.sku || 'Product-level stock'}</td><td>{event.previousStock} → {event.newStock}</td><td>{new Date(event.createdAt).toLocaleString()}</td><td>{deliveries.length}</td><td>{deliveries.length ? deliveries.map((delivery) => delivery.status).join(', ') : 'No active subscriptions'}</td></tr>;
        })}</tbody></table></div>}
      </section>
    </AdminLayout>
  );
}
