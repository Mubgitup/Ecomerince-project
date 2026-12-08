import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Header } from '../../component/header.jsx';
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getErrorMessage
} from '../../api.js';
import '../auth/AuthPages.css';

export function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getNotifications();
      setNotifications(res.notifications || []);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load notifications.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleRead(id) {
    await markNotificationRead(id);
    await load();
  }

  async function handleReadAll() {
    await markAllNotificationsRead();
    await load();
  }

  return (
    <>
      <title>Notifications | Ecommerce Project</title>
      <Header />
      <div className="account-page">
        <div className="account-header-card">
          <div>
            <h1 className="account-user-title">Notifications</h1>
            <div className="account-user-meta">Updates on your orders, deliveries, payments, and support tickets.</div>
          </div>
          <button type="button" className="button-secondary" style={{ padding: '8px 14px' }} onClick={handleReadAll}>
            Mark All as Read
          </button>
        </div>

        {error && <div className="auth-alert auth-alert-error">{error}</div>}

        {loading ? (
          <p>Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <div className="account-panel">No notifications yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {notifications.map((n) => (
              <div
                key={n.id}
                style={{
                  background: n.isRead ? '#ffffff' : '#ecfdf5',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '16px 20px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  flexWrap: 'wrap'
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '15px', marginBottom: '4px' }}>{n.title}</div>
                  <div style={{ fontSize: '14px', color: '#475569' }}>{n.message}</div>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                    {new Date(n.createdAt).toLocaleString()}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {n.link && (
                    <Link to={n.link} className="button-secondary" style={{ padding: '6px 12px', textDecoration: 'none', fontSize: '13px' }}>
                      Open
                    </Link>
                  )}
                  {!n.isRead && (
                    <button type="button" className="button-primary" style={{ padding: '6px 12px', fontSize: '13px' }} onClick={() => handleRead(n.id)}>
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
