import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { AdminLayout } from './AdminLayout.jsx';
import { getAdminOrder, updateAdminOrderStatus, getErrorMessage } from '../../api.js';

const TRANSITIONS = {
  Pending: ['Pending', 'Confirmed', 'Processing', 'Cancelled'],
  Confirmed: ['Confirmed', 'Processing', 'Shipped', 'Cancelled'],
  Processing: ['Processing', 'Shipped', 'Delivered', 'Cancelled'],
  Shipped: ['Shipped', 'Delivered'],
  Delivered: ['Delivered'],
  Cancelled: ['Cancelled']
};

function formatMoney(cents) {
  return `$${((cents || 0) / 100).toFixed(2)}`;
}

export function OrderDetails() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [orderStatus, setOrderStatus] = useState('Pending');
  const [paymentStatus, setPaymentStatus] = useState('Pending');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let ignore = false;
    async function load() {
      setLoading(true);
      try {
        const res = await getAdminOrder(id);
        if (!ignore) {
          setOrder(res);
          setOrderStatus(res.orderStatus || 'Pending');
          setPaymentStatus(res.paymentStatus || 'Pending');
          setError('');
        }
      } catch (err) {
        if (!ignore) setError(getErrorMessage(err, 'Failed to load order details.'));
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [id]);

  async function handleSave(event) {
    event.preventDefault();
    if (!order || saving) return;
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const updated = await updateAdminOrderStatus(order.id, {
        orderStatus,
        paymentStatus
      });
      setOrder(updated);
      setOrderStatus(updated.orderStatus);
      setPaymentStatus(updated.paymentStatus);
      setSuccess('Order statuses updated successfully.');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update order status.'));
    } finally {
      setSaving(false);
    }
  }

  const allowedStatuses = TRANSITIONS[order?.orderStatus || 'Pending'] || ['Pending'];

  return (
    <AdminLayout title="Order Details">
      <title>Order Details | Admin Dashboard</title>

      <div style={{ marginBottom: '14px' }}>
        <Link to="/admin/orders" className="auth-link">&larr; Back to Orders</Link>
      </div>

      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {success && <div className="auth-alert auth-alert-success" role="status">{success}</div>}

      {loading ? (
        <div className="admin-skeleton" style={{ height: '280px' }} />
      ) : order && (
        <>
          <div className="admin-two-col">
            <div className="admin-card">
              <div className="admin-card-header">
                <h3 className="admin-card-title">Order #{order.id}</h3>
              </div>
              <p style={{ fontSize: '14px', color: '#475569', lineHeight: 1.7 }}>
                <strong>Placed:</strong> {new Date(Number(order.orderTimeMs)).toLocaleString()}<br />
                <strong>Total Cost:</strong> {formatMoney(order.totalCostCents)}<br />
                <strong>Customer:</strong> {order.user?.fullName || order.deliveryName || 'Legacy / Guest'} ({order.user?.email || 'N/A'})<br />
                <strong>Delivery Phone:</strong> {order.deliveryPhone || order.user?.phone || 'N/A'}<br />
                <strong>Delivery Address:</strong> {order.deliveryAddress || order.user?.shippingAddress || 'N/A'}<br />
                {order.deliveryNotes && (
                  <>
                    <strong>Notes:</strong> {order.deliveryNotes}
                  </>
                )}
              </p>
            </div>

            <div className="admin-card">
              <div className="admin-card-header">
                <h3 className="admin-card-title">Update Status</h3>
              </div>
              <form className="auth-form" onSubmit={handleSave}>
                <div className="form-field">
                  <label className="form-label" htmlFor="od-status">Order Lifecycle Status</label>
                  <select
                    id="od-status"
                    className="admin-select"
                    value={orderStatus}
                    onChange={(e) => setOrderStatus(e.target.value)}
                  >
                    {allowedStatuses.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="od-payment">Payment Status (Independent)</label>
                  <select
                    id="od-payment"
                    className="admin-select"
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value)}
                  >
                    <option value="Pending">Pending</option>
                    <option value="Paid">Paid</option>
                    <option value="Failed">Failed</option>
                    <option value="Refunded">Refunded</option>
                  </select>
                </div>

                <button type="submit" className="admin-btn admin-btn-primary" disabled={saving}>
                  {saving ? 'Updating...' : 'Save Order Changes'}
                </button>
              </form>
            </div>
          </div>

          <div className="admin-card">
            <div className="admin-card-header">
              <h3 className="admin-card-title">Order Items</h3>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Image</th>
                    <th>Product Name</th>
                    <th>Price at Purchase</th>
                    <th>Quantity</th>
                    <th>Line Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {(order.items || []).map((item) => (
                    <tr key={item.id}>
                      <td>
                        <img
                          className="admin-thumb"
                          src={`/${String(item.productImage || '').replace(/^\//, '')}`}
                          alt={item.productName}
                        />
                      </td>
                      <td style={{ fontWeight: 600 }}>{item.productName}</td>
                      <td>{formatMoney(item.priceAtPurchaseCents)}</td>
                      <td>{item.quantity}</td>
                      <td>{formatMoney(item.priceAtPurchaseCents * item.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </AdminLayout>
  );
}
