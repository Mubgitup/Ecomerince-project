import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AdminLayout } from './AdminLayout.jsx';
import { StoreSubNav } from './AdminSubNav.jsx';
import {
  cancelManagedStockSubscription,
  getBackInStockHistory,
  getErrorMessage,
  getStockNotificationManagement,
  retryStockNotificationDelivery
} from '../../api.js';

const MAX_EMAIL_ATTEMPTS = 5;

function deliveryBadge(status) {
  if (status === 'sent') return 'badge-green';
  if (status === 'failed') return 'badge-red';
  if (status === 'sending') return 'badge-blue';
  return 'badge-yellow';
}

export function StockNotificationManagement() {
  const [data, setData] = useState({ subscriptions: [], deliveries: [], emailProviderConfigured: false });
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState('active');
  const [loading, setLoading] = useState(true);
  const [retryingId, setRetryingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [result, history] = await Promise.all([
        getStockNotificationManagement({ status }), getBackInStockHistory()
      ]);
      setData({
        subscriptions: result.subscriptions || [],
        deliveries: result.deliveries || [],
        emailProviderConfigured: Boolean(result.emailProviderConfigured)
      });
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

  async function retryEmail(delivery) {
    setRetryingId(delivery.id);
    setError('');
    setNotice('');
    try {
      const result = await retryStockNotificationDelivery(delivery.id);
      setNotice(result.message || 'Email notification sent.');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not send this email notification. The failure has been recorded for review.'));
    } finally {
      setRetryingId('');
      await load();
    }
  }

  const pendingEmails = (data.deliveries || []).filter(
    (delivery) => delivery.channel === 'email' && delivery.status !== 'sent'
  ).length;

  return (
    <AdminLayout title="Back-in-Stock Notifications">
      <title>Restock Notifications | Operations Portal</title>
      <StoreSubNav />
      <div className="admin-toolbar">
        <p className="admin-help-text">Customers receive an in-app notification when their subscribed product or variation is replenished. Email copies are queued and recorded separately, so a mail provider failure never hides an in-app notification.</p>
        <Link className="admin-btn admin-btn-secondary" to="/admin/inventory">Inventory</Link>
      </div>
      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success" role="status">{notice}</div>}
      {!loading && !data.emailProviderConfigured && (
        <div className="admin-alert-warning" role="status">
          Email delivery is not configured. Email notifications are recorded as <strong>failed</strong> rather than sent and can be retried after SMTP settings are added. In-app notifications are not affected.
        </div>
      )}
      {!loading && data.emailProviderConfigured && pendingEmails > 0 && (
        <div className="admin-alert-warning" role="status">
          {pendingEmails} email notification{pendingEmails === 1 ? '' : 's'} need attention. Failed deliveries can be retried below up to {MAX_EMAIL_ATTEMPTS} attempts.
        </div>
      )}
      <section className="admin-card">
        <div className="admin-toolbar">
          <h2>Customer requests</h2>
          <select className="admin-select" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="active">Waiting for stock</option>
            <option value="notified">Already notified</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        {loading ? <div className="admin-skeleton" style={{ height: 180 }} /> : data.subscriptions.length === 0 ? <div className="admin-empty">No requests in this status.</div> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Product</th><th>Variation</th><th>Customer</th><th>Requested</th><th>Status</th><th>Action</th></tr></thead><tbody>{data.subscriptions.map((subscription) => <tr key={subscription.id}>
          <td>{subscription.product?.name || 'Removed product'}</td>
          <td>{subscription.variant?.sku || 'Any available product stock'}</td>
          <td>{subscription.user?.fullName || 'Customer'}<div className="admin-help-text">{subscription.emailAddress}</div></td>
          <td>{new Date(subscription.createdAt).toLocaleString()}</td>
          <td><span className={`admin-badge ${subscription.status === 'active' ? 'badge-yellow' : subscription.status === 'notified' ? 'badge-green' : 'badge-gray'}`}>{subscription.status}</span></td>
          <td>{subscription.status === 'active' && <button className="admin-btn admin-btn-danger" type="button" onClick={() => cancelRequest(subscription.id)}>Cancel request</button>}</td>
        </tr>)}</tbody></table></div>}
      </section>
      <section className="admin-card">
        <h2>Restock events &amp; delivery history</h2>
        <p className="admin-help-text">Each restock records one in-app delivery per request and one email delivery per request. Retrying an email updates the same delivery record instead of creating a duplicate notification.</p>
        {loading ? <div className="admin-skeleton" style={{ height: 140 }} /> : events.length === 0 ? <div className="admin-empty">No back-in-stock events have occurred yet.</div> : events.map((event) => {
          const deliveries = event.deliveries || [];
          return (
            <article key={event.id} className="stock-notification-card">
              <div className="stock-notification-heading">
                <h3>{event.product?.name || 'Product'}{event.variant?.sku ? ` · ${event.variant.sku}` : ''}</h3>
                <span className="stock-notification-meta">Stock {event.previousStock} → {event.newStock} · {new Date(event.createdAt).toLocaleString()}</span>
              </div>
              {deliveries.length === 0 ? (
                <p className="admin-help-text">No active subscriptions at the time of this restock.</p>
              ) : (
                <ul className="stock-delivery-list">
                  {deliveries.map((delivery) => {
                    const canRetry = delivery.channel === 'email'
                      && delivery.status !== 'sent'
                      && delivery.status !== 'sending'
                      && Number(delivery.attempts || 0) < MAX_EMAIL_ATTEMPTS;
                    return (
                      <li key={delivery.id}>
                        <span className="admin-badge badge-blue">{delivery.channel === 'email' ? 'Email' : 'In-app'}</span>
                        <span className={`admin-badge ${deliveryBadge(delivery.status)}`}>{delivery.status}</span>
                        <span>{delivery.subscription?.emailAddress || 'Customer'}</span>
                        <span>Attempts: {delivery.attempts || 0}</span>
                        {delivery.sentAt && <span>Sent {new Date(delivery.sentAt).toLocaleString()}</span>}
                        {delivery.lastError && <span className="stock-delivery-error">{delivery.lastError}</span>}
                        {canRetry && (
                          <button
                            type="button"
                            className="admin-btn admin-btn-secondary"
                            disabled={retryingId === delivery.id}
                            onClick={() => retryEmail(delivery)}
                          >
                            {retryingId === delivery.id ? 'Sending…' : 'Retry email'}
                          </button>
                        )}
                        {delivery.channel === 'email' && delivery.status !== 'sent' && Number(delivery.attempts || 0) >= MAX_EMAIL_ATTEMPTS && (
                          <span className="stock-delivery-error">Retry limit reached.</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </article>
          );
        })}
      </section>
    </AdminLayout>
  );
}
