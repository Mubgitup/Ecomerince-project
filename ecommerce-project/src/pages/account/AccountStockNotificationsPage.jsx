import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Header } from '../../component/header.jsx';
import {
  cancelStockNotificationSubscription,
  getErrorMessage,
  getMyStockNotifications
} from '../../api.js';
import '../auth/AuthPages.css';

const MAX_EMAIL_ATTEMPTS = 5;

function statusClass(status) {
  return `stock-status-pill stock-status-${String(status || 'pending').toLowerCase()}`;
}

function deliveryDate(value) {
  return value ? new Date(value).toLocaleString() : '';
}

export function AccountStockNotificationsPage() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getMyStockNotifications();
      setSubscriptions(Array.isArray(data) ? data : []);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load your restock notifications.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function cancelRequest(subscription) {
    if (!window.confirm(`Stop waiting for ${subscription.product?.name || 'this product'}?`)) return;
    setCancellingId(subscription.id);
    setError('');
    setNotice('');
    try {
      await cancelStockNotificationSubscription(subscription.id);
      setNotice('Restock request cancelled. You will not receive another notification for this item.');
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not cancel this restock request.'));
    } finally {
      setCancellingId('');
    }
  }

  return (
    <>
      <title>Back-in-stock notifications</title>
      <Header />
      <main className="account-page account-stock-notifications-page">
        <div className="account-header-card">
          <div>
            <h1 className="account-user-title">Back-in-stock notifications</h1>
            <p>Restock requests saved to your account and the delivery history for each notification.</p>
          </div>
          <Link to="/account" className="button-secondary account-btn-link">Back to account</Link>
        </div>
        {error && <p className="auth-alert auth-alert-error" role="alert">{error}</p>}
        {notice && <p className="auth-alert auth-alert-success" role="status">{notice}</p>}
        <section className="account-card" aria-labelledby="stock-notifications-title">
          <h2 id="stock-notifications-title">Your restock requests</h2>
          {loading ? <p>Loading restock requests…</p> : subscriptions.length === 0 ? (
            <p>No restock requests yet. Open an out-of-stock product and choose “Notify me when back in stock”.</p>
          ) : subscriptions.map((subscription) => {
            const history = Array.isArray(subscription.deliveryHistory) ? subscription.deliveryHistory : [];
            return (
              <article className="stock-notification-card" key={subscription.id}>
                <div className="stock-notification-heading">
                  <div>
                    <h3>{subscription.product?.name || 'Removed product'}</h3>
                    <div className="stock-notification-meta">
                      {subscription.variant?.sku ? `Variation: ${subscription.variant.sku}` : 'Product-level stock'}
                      {' · '}Requested {deliveryDate(subscription.createdAt)}
                    </div>
                  </div>
                  <span className={statusClass(subscription.status)}>{subscription.status}</span>
                </div>

                {subscription.notifiedAt && (
                  <p className="stock-notification-meta">Back-in-stock notification sent {deliveryDate(subscription.notifiedAt)}.</p>
                )}
                {subscription.cancelledAt && (
                  <p className="stock-notification-meta">Cancelled {deliveryDate(subscription.cancelledAt)}.</p>
                )}

                <div>
                  <strong>Notification delivery history</strong>
                  {history.length === 0 ? (
                    <p className="stock-notification-meta">No notification has been sent yet. You will see in-app and email attempts here once the item is restocked.</p>
                  ) : (
                    <ul className="stock-delivery-list">
                      {history.map((delivery) => {
                        const emailFailed = delivery.channel === 'email' && delivery.status === 'failed';
                        return (
                          <li key={delivery.id}>
                            <span className="stock-status-pill stock-status-pending">{delivery.channel === 'email' ? 'Email' : 'In-app'}</span>
                            <span className={statusClass(delivery.status)}>{delivery.status}</span>
                            <span>{deliveryDate(delivery.createdAt)}</span>
                            <span>Attempts: {delivery.attempts || 0}</span>
                            {delivery.sentAt && <span>Sent {deliveryDate(delivery.sentAt)}</span>}
                            {emailFailed && (
                              <span className="stock-delivery-error">
                                Email not delivered{delivery.attempts >= MAX_EMAIL_ATTEMPTS ? ' — the store has reached its retry limit' : ' — the store can retry this notification'}.
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="account-actions-row">
                  <Link to={`/products/${subscription.productId}`} className="button-secondary account-btn-link">View product</Link>
                  {subscription.status === 'active' && (
                    <button
                      type="button"
                      className="button-secondary account-btn-link"
                      disabled={cancellingId === subscription.id}
                      onClick={() => cancelRequest(subscription)}
                    >
                      {cancellingId === subscription.id ? 'Cancelling…' : 'Cancel request'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      </main>
    </>
  );
}
