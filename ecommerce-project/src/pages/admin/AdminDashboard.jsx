import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AdminLayout } from './AdminLayout.jsx';
import { getAdminDashboard, getErrorMessage } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';

function formatMoney(cents) {
  return `$${((cents || 0) / 100).toFixed(2)}`;
}

function formatDate(ms) {
  return new Date(Number(ms)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

function getStatusBadgeClass(status) {
  switch (status) {
    case 'Delivered':
    case 'Paid':
      return 'badge-green';
    case 'Shipped':
      return 'badge-purple';
    case 'Processing':
    case 'Confirmed':
      return 'badge-blue';
    case 'Cancelled':
    case 'Failed':
      return 'badge-red';
    default:
      return 'badge-yellow';
  }
}

function SalesChart({ data }) {
  if (!data || data.length === 0) {
    return <div className="admin-empty">No order sales data recorded yet.</div>;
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
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={barHeight}
                rx="5"
                fill="rgb(0, 191, 166)"
              >
                <title>{`${point.date}: ${formatMoney(point.revenueCents)} (${point.orderCount} order${point.orderCount === 1 ? '' : 's'})`}</title>
              </rect>
              <text
                x={x + barWidth / 2}
                y={y - 6}
                textAnchor="middle"
                fontSize="10"
                fill="#475569"
                fontWeight="600"
              >
                {formatMoney(point.revenueCents)}
              </text>
              <text
                x={x + barWidth / 2}
                y={chartHeight + 18}
                textAnchor="middle"
                fontSize="11"
                fill="#64748b"
              >
                {shortDate}
              </text>
              <text
                x={x + barWidth / 2}
                y={chartHeight + 34}
                textAnchor="middle"
                fontSize="10"
                fill="#94a3b8"
              >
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
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;
    async function load() {
      setLoading(true);
      try {
        const res = await getAdminDashboard();
        if (!ignore) {
          setData(res);
          setError('');
        }
      } catch (err) {
        if (!ignore) setError(getErrorMessage(err, 'Failed to load dashboard metrics.'));
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <AdminLayout title="Dashboard Overview">
      <title>Admin Dashboard | Ecommerce Project</title>

      <div style={{ marginBottom: '20px' }}>
        <h2 style={{ margin: '0 0 4px', fontSize: '22px' }}>
          Welcome back, {user?.fullName || 'Admin'}
        </h2>
        <p style={{ margin: 0, color: '#64748b', fontSize: '14px' }}>
          Live store metrics calculated directly from your MySQL database.
        </p>
      </div>

      {error && (
        <div className="auth-alert auth-alert-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="admin-stats-grid">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="admin-skeleton" />
          ))}
        </div>
      ) : data && (
        <>
          <div className="admin-stats-grid">
            <div className="admin-stat-card">
              <div className="admin-stat-label">Total Revenue</div>
              <div className="admin-stat-value">{formatMoney(data.stats.totalRevenueCents)}</div>
              <div className="admin-stat-sub">Excludes cancelled orders</div>
            </div>
            <div className="admin-stat-card">
              <div className="admin-stat-label">Total Orders</div>
              <div className="admin-stat-value">{data.stats.totalOrders}</div>
              <div className="admin-stat-sub">
                {data.stats.pendingOrders} pending &middot; {data.stats.completedOrders} delivered
              </div>
            </div>
            <div className="admin-stat-card">
              <div className="admin-stat-label">Customers</div>
              <div className="admin-stat-value">{data.stats.totalCustomers}</div>
              <div className="admin-stat-sub">Registered customer accounts</div>
            </div>
            <div className="admin-stat-card">
              <div className="admin-stat-label">Active Products</div>
              <div className="admin-stat-value">{data.stats.totalProducts}</div>
              <div className="admin-stat-sub">
                {data.stats.lowStockCount} low stock &middot; {data.stats.outOfStockCount} out of stock
              </div>
            </div>
          </div>

          <div className="admin-two-col">
            <div className="admin-card">
              <div className="admin-card-header">
                <h3 className="admin-card-title">Sales Revenue Trend</h3>
                <Link to="/admin/orders" className="auth-link">View all orders</Link>
              </div>
              <SalesChart data={data.salesChart} />
            </div>

            <div className="admin-card">
              <div className="admin-card-header">
                <h3 className="admin-card-title">Inventory Alerts</h3>
                <Link to="/admin/inventory" className="auth-link">Manage stock</Link>
              </div>
              {data.lowStockProducts.length === 0 ? (
                <div className="admin-empty">All active products are well stocked.</div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Stock</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.lowStockProducts.map((p) => (
                        <tr key={p.id}>
                          <td>{p.name}</td>
                          <td>
                            <span className={`admin-badge ${p.stockQuantity === 0 ? 'badge-red' : 'badge-yellow'}`}>
                              {p.stockQuantity === 0 ? 'Out of stock' : `${p.stockQuantity} left`}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="admin-two-col">
            <div className="admin-card">
              <div className="admin-card-header">
                <h3 className="admin-card-title">Recent Orders</h3>
                <Link to="/admin/orders" className="auth-link">Manage orders</Link>
              </div>
              {data.recentOrders.length === 0 ? (
                <div className="admin-empty">No orders placed yet.</div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Order</th>
                        <th>Customer</th>
                        <th>Date</th>
                        <th>Total</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentOrders.map((o) => (
                        <tr key={o.id}>
                          <td>
                            <Link to={`/admin/orders/${o.id}`} className="auth-link">
                              {o.id.slice(0, 8)}...
                            </Link>
                          </td>
                          <td>{o.customerName}</td>
                          <td>{formatDate(o.orderTimeMs)}</td>
                          <td>{formatMoney(o.totalCostCents)}</td>
                          <td>
                            <span className={`admin-badge ${getStatusBadgeClass(o.orderStatus)}`}>
                              {o.orderStatus}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="admin-card">
              <div className="admin-card-header">
                <h3 className="admin-card-title">Best-Selling Products</h3>
                <Link to="/admin/products" className="auth-link">All products</Link>
              </div>
              {data.bestSellingProducts.length === 0 ? (
                <div className="admin-empty">No sales recorded yet.</div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Units Sold</th>
                        <th>Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.bestSellingProducts.map((item, idx) => (
                        <tr key={item.productId || idx}>
                          <td>{item.name}</td>
                          <td>{item.unitsSold}</td>
                          <td>{formatMoney(item.revenueCents)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </AdminLayout>
  );
}
