import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AdminLayout } from './AdminLayout.jsx';
import { getManagementDashboard, getErrorMessage } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';

function formatMoney(cents) {
  return `$${((cents || 0) / 100).toFixed(2)}`;
}

function SalesChart({ data }) {
  if (!data || data.length === 0) {
    return <div className="admin-empty">No sales data recorded in this date range.</div>;
  }

  const maxRevenue = Math.max(...data.map((d) => d.revenueCents), 1);
  const chartHeight = 190;
  const barWidth = Math.max(24, Math.floor(540 / Math.max(data.length, 1)) - 12);
  const totalWidth = Math.max(580, data.length * (barWidth + 14) + 30);

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <svg viewBox={`0 0 ${totalWidth} ${chartHeight + 48}`} style={{ width: '100%', minWidth: '420px', height: '240px' }} role="img" aria-label="Sales revenue chart">
        <line x1="16" y1={chartHeight} x2={totalWidth - 16} y2={chartHeight} stroke="#e2e8f0" strokeWidth="1" />
        {data.map((point, index) => {
          const barHeight = Math.max(6, Math.round((point.revenueCents / maxRevenue) * (chartHeight - 36)));
          const x = 22 + index * (barWidth + 14);
          const y = chartHeight - barHeight;
          const shortDate = point.date.slice(5);
          return (
            <g key={point.date}>
              <rect x={x} y={y} width={barWidth} height={barHeight} rx="5" fill="rgb(0, 191, 166)">
                <title>{`${point.date}: ${formatMoney(point.revenueCents)} (${point.orderCount} order${point.orderCount === 1 ? '' : 's'})`}</title>
              </rect>
              <text x={x + barWidth / 2} y={y - 6} textAnchor="middle" fontSize="10" fill="#475569" fontWeight="600">
                {formatMoney(point.revenueCents)}
              </text>
              <text x={x + barWidth / 2} y={chartHeight + 18} textAnchor="middle" fontSize="11" fill="#64748b">
                {shortDate}
              </text>
              <text x={x + barWidth / 2} y={chartHeight + 34} textAnchor="middle" fontSize="10" fill="#94a3b8">
                {point.orderCount} ord
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function AdminDashboard() {
  const { user, roleLabel, isSuperAdmin, hasAnyPermission } = useAuth();
  const [range, setRange] = useState('all');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const canSeeDateFilter = isSuperAdmin || hasAnyPermission('orders.read', 'reports.view');

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    getManagementDashboard({ range })
      .then((res) => {
        if (!ignore) {
          setData(res);
          setError('');
        }
      })
      .catch((err) => {
        if (!ignore) setError(getErrorMessage(err, 'Failed to load dashboard overview.'));
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [range]);

  const stats = data?.stats || {};
  const sections = data?.sections || {};

  return (
    <AdminLayout title={isSuperAdmin ? 'Business Control Center' : `${roleLabel} Dashboard`}>
      <title>Management Dashboard | Ecommerce Project</title>

      <div className="admin-toolbar">
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: '22px' }}>
            Welcome, {user?.fullName || 'Manager'}
          </h2>
          <p style={{ margin: 0, color: '#64748b', fontSize: '14px' }}>
            Role: <strong>{roleLabel}</strong> &middot; Live operational data from MySQL.
          </p>
        </div>

        {canSeeDateFilter && (
          <select className="admin-select" value={range} onChange={(e) => setRange(e.target.value)} aria-label="Filter date range">
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="month">This Month</option>
          </select>
        )}
      </div>

      {error && <div className="auth-alert auth-alert-error">{error}</div>}

      {loading ? (
        <div className="admin-stats-grid">
          {[1, 2, 3, 4].map((n) => <div key={n} className="admin-skeleton" />)}
        </div>
      ) : (
        <>
          <div className="admin-stats-grid">
            {stats.grossSalesCents !== undefined && (
              <>
                <div className="admin-stat-card">
                  <div className="admin-stat-label">Gross Sales</div>
                  <div className="admin-stat-value">{formatMoney(stats.grossSalesCents)}</div>
                  <div className="admin-stat-sub">Unpaid: {formatMoney(stats.unpaidOrdersCents)}</div>
                </div>
                <div className="admin-stat-card">
                  <div className="admin-stat-label">Net Revenue</div>
                  <div className="admin-stat-value">{formatMoney(stats.netRevenueCents)}</div>
                  <div className="admin-stat-sub">Refunds: {formatMoney(stats.refundTotalsCents)}</div>
                </div>
              </>
            )}

            {stats.totalOrders !== undefined && (
              <div className="admin-stat-card">
                <div className="admin-stat-label">Orders</div>
                <div className="admin-stat-value">{stats.totalOrders}</div>
                <div className="admin-stat-sub">
                  {stats.pendingOrders} pending &middot; {stats.completedOrders} delivered &middot; {stats.cancelledOrders} cancelled
                </div>
              </div>
            )}

            {stats.activeDeliveries !== undefined && (
              <div className="admin-stat-card">
                <div className="admin-stat-label">Deliveries</div>
                <div className="admin-stat-value">{stats.activeDeliveries} active</div>
                <div className="admin-stat-sub">
                  {stats.successfulDeliveries} delivered &middot; {stats.failedDeliveries} failed
                </div>
              </div>
            )}

            {stats.pendingPaymentsCount !== undefined && (
              <div className="admin-stat-card">
                <div className="admin-stat-label">Payments &amp; Refunds</div>
                <div className="admin-stat-value">{stats.pendingPaymentsCount} pending</div>
                <div className="admin-stat-sub">
                  {stats.pendingRefundsCount} refund request(s)
                </div>
              </div>
            )}

            {stats.totalProducts !== undefined && (
              <div className="admin-stat-card">
                <div className="admin-stat-label">Store &amp; Inventory</div>
                <div className="admin-stat-value">{stats.totalProducts} products</div>
                <div className="admin-stat-sub">
                  {stats.lowStockCount} low stock &middot; {stats.outOfStockCount} out of stock
                </div>
              </div>
            )}

            {stats.openSupportTickets !== undefined && (
              <div className="admin-stat-card">
                <div className="admin-stat-label">Customer Support</div>
                <div className="admin-stat-value">{stats.openSupportTickets} open</div>
                <div className="admin-stat-sub">{stats.escalatedTickets} awaiting management</div>
              </div>
            )}

            {stats.totalCustomers !== undefined && (
              <div className="admin-stat-card">
                <div className="admin-stat-label">Customers</div>
                <div className="admin-stat-value">{stats.totalCustomers}</div>
                <div className="admin-stat-sub">
                  {stats.totalEmployees !== undefined ? `${stats.totalEmployees} staff & managers` : 'Registered shoppers'}
                </div>
              </div>
            )}

            {stats.pendingApprovals !== undefined && (
              <div className="admin-stat-card">
                <div className="admin-stat-label">Approvals</div>
                <div className="admin-stat-value">{stats.pendingApprovals}</div>
                <div className="admin-stat-sub">
                  <Link to="/admin/approvals" className="auth-link">Review requests</Link>
                </div>
              </div>
            )}
          </div>

          <div className="admin-two-col">
            {sections.salesChart && (
              <div className="admin-card">
                <div className="admin-card-header">
                  <h3 className="admin-card-title">Sales Revenue Trend</h3>
                  <Link to="/admin/reports" className="auth-link">Reports &amp; Analytics</Link>
                </div>
                <SalesChart data={sections.salesChart} />
              </div>
            )}

            {sections.lowStockProducts && (
              <div className="admin-card">
                <div className="admin-card-header">
                  <h3 className="admin-card-title">Low-Stock Products</h3>
                  <Link to="/admin/inventory" className="auth-link">Manage Inventory</Link>
                </div>
                {sections.lowStockProducts.length === 0 ? (
                  <div className="admin-empty">All products are well stocked.</div>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead><tr><th>Product</th><th>Stock</th></tr></thead>
                      <tbody>
                        {sections.lowStockProducts.map((p) => (
                          <tr key={p.id}>
                            <td>{p.name}</td>
                            <td>
                              <span className={`admin-badge ${p.stockQuantity === 0 ? 'badge-red' : 'badge-yellow'}`}>
                                {p.stockQuantity}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="admin-two-col">
            {sections.topSellingProducts && (
              <div className="admin-card">
                <div className="admin-card-header">
                  <h3 className="admin-card-title">Top-Selling Products</h3>
                  <Link to="/admin/products" className="auth-link">Store Management</Link>
                </div>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Product</th><th>Units</th><th>Revenue</th></tr></thead>
                    <tbody>
                      {sections.topSellingProducts.map((t, i) => (
                        <tr key={t.productId || i}>
                          <td>{t.name}</td>
                          <td>{t.unitsSold}</td>
                          <td>{formatMoney(t.revenueCents)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {sections.recentOrders && (
              <div className="admin-card">
                <div className="admin-card-header">
                  <h3 className="admin-card-title">Recent Orders</h3>
                  <Link to="/admin/orders" className="auth-link">Orders &amp; Deliveries</Link>
                </div>
                {sections.recentOrders.length === 0 ? (
                  <div className="admin-empty">No orders found in this date range.</div>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead>
                      <tbody>
                        {sections.recentOrders.map((o) => (
                          <tr key={o.id}>
                            <td><Link to={`/admin/orders/${o.id}`} className="auth-link">{o.id.slice(0, 8)}...</Link></td>
                            <td>{o.user?.fullName || o.deliveryName || 'Customer'}</td>
                            <td>{formatMoney(o.totalCostCents)}</td>
                            <td><span className="admin-badge badge-blue">{o.orderStatus}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          {sections.recentLogs && (
            <div className="admin-card">
              <div className="admin-card-header">
                <h3 className="admin-card-title">Recent Activity Logs</h3>
                <Link to="/admin/activity-logs" className="auth-link">All Logs</Link>
              </div>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead><tr><th>Action</th><th>Actor</th><th>Entity</th><th>Time</th></tr></thead>
                  <tbody>
                    {sections.recentLogs.map((l) => (
                      <tr key={l.id}>
                        <td><span className="admin-badge badge-blue">{l.action}</span></td>
                        <td>{l.userEmail || 'System'}</td>
                        <td>{l.entityType}</td>
                        <td>{new Date(l.createdAt).toLocaleString()}</td>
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
