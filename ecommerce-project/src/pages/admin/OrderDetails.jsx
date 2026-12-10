import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { AdminLayout } from './AdminLayout.jsx';
import { getAdminOrder, updateAdminOrderStatus, getErrorMessage } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';

const TRANSITIONS = {
  Pending: ['Pending', 'Confirmed', 'Processing', 'Cancelled'],
  Confirmed: ['Confirmed', 'Processing', 'Packed', 'Cancelled'],
  Processing: ['Processing', 'Packed', 'Cancelled'],
  Packed: ['Packed', 'Ready for Dispatch', 'Cancelled'],
  'Ready for Dispatch': ['Ready for Dispatch', 'Assigned for Delivery'],
  'Assigned for Delivery': ['Assigned for Delivery', 'Out for Delivery', 'Delivery Failed'],
  'Out for Delivery': ['Out for Delivery', 'Delivery Failed'],
  'Delivery Failed': ['Delivery Failed', 'Assigned for Delivery', 'Returned', 'Cancelled'],
  Delivered: ['Delivered', 'Returned'],
  Cancelled: ['Cancelled'],
  Returned: ['Returned']
};

function formatMoney(cents) {
  return `$${((cents || 0) / 100).toFixed(2)}`;
}

export function OrderDetails() {
  const { id } = useParams();
  const { hasAnyPermission } = useAuth();
  const canManageOrders = hasAnyPermission('orders.manage');

  const [order, setOrder] = useState(null);
  const [orderStatus, setOrderStatus] = useState('Pending');
  const [reason, setReason] = useState('');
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
        reason: reason.trim()
      });
      setOrder(updated);
      setOrderStatus(updated.orderStatus);
      setReason('');
      setSuccess('Order status updated and recorded in history.');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update order status.'));
    } finally {
      setSaving(false);
    }
  }

  const allowedStatuses = TRANSITIONS[order?.orderStatus || 'Pending'] || ['Pending'];

  return (
    <AdminLayout title="Order Details">
      <title>Order Details | Operations Portal</title>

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
                <strong>Payment:</strong> {order.paymentStatus} ({order.paymentMethod || 'Cash on Delivery'})<br />
                <strong>Customer:</strong> {order.user?.fullName || order.deliveryName || 'Legacy / Guest'} ({order.user?.email || 'N/A'})<br />
                <strong>Delivery Phone:</strong> {order.deliveryPhone || order.user?.phone || 'N/A'}<br />
                <strong>Delivery Address:</strong> {order.deliveryAddress || order.user?.shippingAddress || 'N/A'}<br />
                {order.deliveryDate && <><strong>Scheduled Delivery:</strong> {new Date(`${order.deliveryDate}T00:00:00`).toLocaleDateString()} · {order.deliverySnapshot?.timeLabel || `${order.deliveryStartMinute}–${order.deliveryEndMinute}`} {order.deliveryTimeZone || ''}<br /><strong>Delivery Fee Snapshot:</strong> {formatMoney(order.deliverySnapshot?.deliveryFeeCents ?? order.shippingCents)}<br /></>}
                <strong>Assigned Courier:</strong> {order.deliveryAssignment?.driver?.fullName || 'Not assigned yet'}<br />
                {order.deliveryNotes && (
                  <>
                    <strong>Notes:</strong> {order.deliveryNotes}
                  </>
                )}
              </p>
            </div>

            <div className="admin-card">
              <div className="admin-card-header">
                <h3 className="admin-card-title">Order Lifecycle Control</h3>
              </div>
              {canManageOrders ? (
                <form className="auth-form" onSubmit={handleSave}>
                  <div className="form-field">
                    <label className="form-label" htmlFor="od-status">Next Allowed Order Status</label>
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
                    <label className="form-label" htmlFor="od-reason">Notes / Reason</label>
                    <input
                      id="od-reason"
                      className="admin-input"
                      type="text"
                      placeholder="Packed by warehouse, confirmed payment..."
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </div>
                  <p className="field-hint">
                    Note: Marking Delivered requires Delivery OTP verification in Delivery Portal. Payments are verified separately in Finance.
                  </p>
                  <button type="submit" className="admin-btn admin-btn-primary" disabled={saving}>
                    {saving ? 'Updating...' : 'Update Order Status'}
                  </button>
                </form>
              ) : (
                <p style={{ fontSize: '14px', color: '#64748b' }}>Read-only view for your role.</p>
              )}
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
                    <th>Variation</th>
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
                      <td>{item.skuAtPurchase || '—'}{Object.values(item.attributesAtPurchase || {}).length > 0 && <div className="admin-help-text">{Object.values(item.attributesAtPurchase).map((attribute) => `${attribute.name}: ${typeof attribute.value === 'object' ? `${attribute.value.value} ${attribute.value.unit || ''}` : attribute.value}`).join(' · ')}</div>}</td>
                      <td>{formatMoney(item.priceAtPurchaseCents)}</td>
                      <td>{item.quantity}</td>
                      <td>{formatMoney(item.lineTotalCents ?? item.priceAtPurchaseCents * item.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {Array.isArray(order.statusHistory) && order.statusHistory.length > 0 && (
            <div className="admin-card">
              <h3 className="admin-card-title" style={{ marginBottom: '12px' }}>Order Status History</h3>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead><tr><th>Previous</th><th>New</th><th>Changed By</th><th>Reason</th><th>Time</th></tr></thead>
                  <tbody>
                    {order.statusHistory.map((h) => (
                      <tr key={h.id}>
                        <td>{h.previousStatus || '—'}</td>
                        <td><strong>{h.newStatus}</strong></td>
                        <td>{h.actor?.fullName || 'Customer / System'}</td>
                        <td>{h.reason || '—'}</td>
                        <td>{new Date(h.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </AdminLayout>
  );
}
