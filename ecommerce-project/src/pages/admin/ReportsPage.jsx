import { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import { getBusinessReports, getErrorMessage } from '../../api.js';

function formatMoney(cents) {
  return `$${((cents || 0) / 100).toFixed(2)}`;
}

export function ReportsPage() {
  const [range, setRange] = useState('all');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getBusinessReports({ range });
      setReport(res);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to generate business reports.'));
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AdminLayout title="Reports & Analytics">
      <title>Reports | Operations Portal</title>

      <div className="admin-toolbar">
        <p style={{ margin: 0, color: '#64748b', fontSize: '14px' }}>
          Real-time reports scoped to your department permissions.
        </p>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <select className="admin-select" value={range} onChange={(e) => setRange(e.target.value)}>
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="month">This Month</option>
          </select>
          <button type="button" className="admin-btn admin-btn-secondary" onClick={() => window.print()}>
            Print Report
          </button>
        </div>
      </div>

      {error && <div className="auth-alert auth-alert-error">{error}</div>}

      {loading ? (
        <div className="admin-stats-grid">{[1, 2, 3, 4].map((n) => <div key={n} className="admin-skeleton" />)}</div>
      ) : report && (
        <>
          {report.revenue && (
            <div className="admin-stats-grid">
              <div className="admin-stat-card">
                <div className="admin-stat-label">Gross Sales</div>
                <div className="admin-stat-value">{formatMoney(report.revenue.grossSalesCents)}</div>
              </div>
              <div className="admin-stat-card">
                <div className="admin-stat-label">Processed Refunds</div>
                <div className="admin-stat-value">{formatMoney(report.revenue.processedRefundsCents)}</div>
              </div>
              <div className="admin-stat-card">
                <div className="admin-stat-label">Net Revenue</div>
                <div className="admin-stat-value">{formatMoney(report.revenue.netRevenueCents)}</div>
              </div>
              <div className="admin-stat-card">
                <div className="admin-stat-label">Unpaid Order Value</div>
                <div className="admin-stat-value">{formatMoney(report.revenue.unpaidOrderValueCents)}</div>
                <div className="admin-stat-sub">COD collected: {formatMoney(report.revenue.codCollectedCents)}</div>
              </div>
            </div>
          )}

          {report.expenses && (
            <div className="admin-stats-grid" style={{ marginTop: 16 }}>
              <div className="admin-stat-card">
                <div className="admin-stat-label">Approved Expenses</div>
                <div className="admin-stat-value">{formatMoney(report.expenses.approvedTotalCents)}</div>
                <div className="admin-stat-sub">{report.expenses.approvedCount} recorded in this range</div>
              </div>
            </div>
          )}

          <div className="admin-two-col">
            {report.orders && (
              <div className="admin-card">
                <h3 className="admin-card-title" style={{ marginBottom: '12px' }}>Orders Breakdown ({report.orders.total})</h3>
                <table className="admin-table">
                  <thead><tr><th>Status</th><th>Count</th></tr></thead>
                  <tbody>
                    {Object.entries(report.orders.byStatus || {}).map(([k, v]) => (
                      <tr key={k}><td>{k}</td><td><strong>{v}</strong></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {report.payments && (
              <div className="admin-card">
                <h3 className="admin-card-title" style={{ marginBottom: '12px' }}>Payments Breakdown ({report.payments.total})</h3>
                <table className="admin-table">
                  <thead><tr><th>Status</th><th>Count</th></tr></thead>
                  <tbody>
                    {Object.entries(report.payments.byStatus || {}).map(([k, v]) => (
                      <tr key={k}><td>{k}</td><td><strong>{v}</strong></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="admin-two-col">
            {(report.inventory || report.deliveries) && (
              <div className="admin-card">
                <h3 className="admin-card-title" style={{ marginBottom: '12px' }}>Inventory &amp; Deliveries</h3>
                <p style={{ fontSize: '14px', lineHeight: 1.8, color: '#334155' }}>
                  {report.inventory && (
                    <>
                      <strong>Total Products:</strong> {report.inventory.totalProducts} ({report.inventory.activeProducts} active)<br />
                      <strong>Stock Valuation:</strong> {formatMoney(report.inventory.stockValuationCents)}<br />
                      <strong>Low Stock:</strong> {report.inventory.lowStock} &middot; <strong>Out of Stock:</strong> {report.inventory.outOfStock}<br />
                    </>
                  )}
                  {report.deliveries && (
                    <>
                      <strong>Total Deliveries:</strong> {report.deliveries.total}<br />
                      <strong>Delivered:</strong> {report.deliveries.delivered} &middot; <strong>In Progress:</strong> {report.deliveries.inProgress} &middot; <strong>Failed:</strong> {report.deliveries.failed}
                    </>
                  )}
                </p>
              </div>
            )}

            {(report.support || report.employees || report.customers) && (
              <div className="admin-card">
                <h3 className="admin-card-title" style={{ marginBottom: '12px' }}>Support, Customers &amp; Workforce</h3>
                <p style={{ fontSize: '14px', lineHeight: 1.8, color: '#334155' }}>
                  {report.customers && (
                    <>
                      <strong>Total Customers:</strong> {report.customers.totalCustomers} ({report.customers.activeCustomers} active)<br />
                    </>
                  )}
                  {report.support && (
                    <>
                      <strong>Support Tickets:</strong> {report.support.totalTickets} total &middot; {report.support.unresolvedTickets} unresolved &middot; {report.support.escalatedTickets} escalated<br />
                    </>
                  )}
                  {report.employees && (
                    <>
                      <strong>Employees &amp; Managers:</strong> {report.employees.activeStaff} active / {report.employees.totalStaff} total
                    </>
                  )}
                </p>
              </div>
            )}
          </div>

          {report.deliveries?.driverPerformance?.length > 0 && (
            <div className="admin-card">
              <h3 className="admin-card-title" style={{ marginBottom: '12px' }}>Delivery Employee Performance</h3>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead><tr><th>Courier</th><th>Total Assigned</th><th>Delivered</th><th>Failed / Attempted</th></tr></thead>
                  <tbody>
                    {report.deliveries.driverPerformance.map((d) => (
                      <tr key={d.driverId}>
                        <td>{d.driverName}</td>
                        <td>{d.total}</td>
                        <td><strong>{d.delivered}</strong></td>
                        <td>{d.failed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {report.support?.agentPerformance?.length > 0 && (
            <div className="admin-card">
              <h3 className="admin-card-title" style={{ marginBottom: '12px' }}>Support Employee Performance</h3>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead><tr><th>Agent</th><th>Assigned Tickets</th><th>Resolved / Closed</th></tr></thead>
                  <tbody>
                    {report.support.agentPerformance.map((a) => (
                      <tr key={a.agentId}>
                        <td>{a.agentName}</td>
                        <td>{a.assigned}</td>
                        <td><strong>{a.resolved}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {report.topSellingProducts && (
            <div className="admin-card">
              <h3 className="admin-card-title" style={{ marginBottom: '12px' }}>Best-Selling Products</h3>
              {report.topSellingProducts.length === 0 ? (
                <div className="admin-empty">No product sales recorded in this range.</div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Product</th><th>Units Sold</th><th>Sales Revenue</th></tr></thead>
                    <tbody>
                      {report.topSellingProducts.map((p, idx) => (
                        <tr key={p.productId || idx}>
                          <td>{p.name}</td>
                          <td>{p.unitsSold}</td>
                          <td><strong>{formatMoney(p.revenueCents)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </AdminLayout>
  );
}
