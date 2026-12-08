import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AdminLayout } from './AdminLayout.jsx';
import { OrdersDeliverySubNav } from './AdminSubNav.jsx';
import { getAdminOrders, getErrorMessage } from '../../api.js';

function formatMoney(cents) {
  return `$${((cents || 0) / 100).toFixed(2)}`;
}

function formatDate(ms) {
  return new Date(Number(ms)).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function badgeClass(status) {
  switch (status) {
    case 'Delivered':
    case 'Paid':
      return 'badge-green';
    case 'Shipped':
    case 'Out for Delivery':
    case 'Assigned for Delivery':
      return 'badge-purple';
    case 'Confirmed':
    case 'Processing':
    case 'Packed':
    case 'Ready for Dispatch':
      return 'badge-blue';
    case 'Cancelled':
    case 'Delivery Failed':
    case 'Failed':
      return 'badge-red';
    case 'Returned':
    case 'Refunded':
      return 'badge-gray';
    default:
      return 'badge-yellow';
  }
}

export function OrderManagement() {
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [paymentStatus, setPaymentStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminOrders({
        search: search.trim(),
        status,
        paymentStatus,
        page,
        limit: 15
      });
      setOrders(res.orders || []);
      setSummary(res.summary || null);
      setTotalPages(res.totalPages || 1);
      setTotal(res.total || 0);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load orders.'));
    } finally {
      setLoading(false);
    }
  }, [search, status, paymentStatus, page]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  return (
    <AdminLayout title="Order Management">
      <title>Orders | Operations Portal</title>
      <OrdersDeliverySubNav />

      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}

      {summary && (
        <div className="admin-stats-grid">
          <div className="admin-stat-card">
            <div className="admin-stat-label">Pending Confirmation</div>
            <div className="admin-stat-value">{summary.pendingCount}</div>
            <div className="admin-stat-sub">Of {summary.totalOrders} total orders</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-label">Processing &amp; Packing</div>
            <div className="admin-stat-value">{summary.inProgressCount}</div>
            <div className="admin-stat-sub">{summary.readyForDispatchCount} ready for dispatch</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-label">In Delivery</div>
            <div className="admin-stat-value">{summary.outForDeliveryCount}</div>
            <div className="admin-stat-sub">Assigned or out for delivery</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-label">Completed &amp; Issues</div>
            <div className="admin-stat-value">{summary.deliveredCount} delivered</div>
            <div className="admin-stat-sub">{summary.cancelledOrFailedCount} cancelled / failed / returned</div>
          </div>
        </div>
      )}

      <div className="admin-card">
        <div className="admin-toolbar">
          <div className="admin-filters">
            <input
              type="text"
              className="admin-input"
              placeholder="Search order ID, customer name, email..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
            <select
              className="admin-select"
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            >
              <option value="all">All Order Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Processing">Processing</option>
              <option value="Packed">Packed</option>
              <option value="Ready for Dispatch">Ready for Dispatch</option>
              <option value="Assigned for Delivery">Assigned for Delivery</option>
              <option value="Out for Delivery">Out for Delivery</option>
              <option value="Delivered">Delivered</option>
              <option value="Delivery Failed">Delivery Failed</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Returned">Returned</option>
            </select>
            <select
              className="admin-select"
              value={paymentStatus}
              onChange={(e) => { setPaymentStatus(e.target.value); setPage(1); }}
            >
              <option value="all">All Payment Statuses</option>
              <option value="Pending">Payment Pending</option>
              <option value="Paid">Paid</option>
              <option value="Failed">Payment Failed</option>
              <option value="Refunded">Refunded</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="admin-skeleton" style={{ height: '240px' }} />
        ) : orders.length === 0 ? (
          <div className="admin-empty">No orders found for these filters.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Customer</th>
                  <th>Date</th>
                  <th>Total</th>
                  <th>Order Status</th>
                  <th>Payment</th>
                  <th>Courier</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td><code>{o.id.slice(0, 10)}...</code></td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{o.user?.fullName || o.deliveryName || 'Legacy / Guest'}</div>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{o.user?.email || 'No email'}</div>
                    </td>
                    <td>{formatDate(o.orderTimeMs)}</td>
                    <td style={{ fontWeight: 600 }}>{formatMoney(o.totalCostCents)}</td>
                    <td>
                      <span className={`admin-badge ${badgeClass(o.orderStatus)}`}>
                        {o.orderStatus}
                      </span>
                    </td>
                    <td>
                      <span className={`admin-badge ${badgeClass(o.paymentStatus)}`}>
                        {o.paymentStatus}
                      </span>
                    </td>
                    <td>{o.deliveryAssignment?.driver?.fullName || 'Unassigned'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <Link to={`/admin/orders/${o.id}`} className="admin-btn admin-btn-secondary">
                          View / Manage
                        </Link>
                        {!o.deliveryAssignment?.driver && !['Cancelled', 'Delivered', 'Returned'].includes(o.orderStatus) && (
                          <Link to="/admin/delivery" className="admin-btn admin-btn-primary">
                            Assign Courier
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="admin-pagination">
          <span>Showing {orders.length} of {total} orders</span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="admin-btn admin-btn-secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </button>
            <span style={{ alignSelf: 'center' }}>Page {page} of {totalPages}</span>
            <button
              type="button"
              className="admin-btn admin-btn-secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
