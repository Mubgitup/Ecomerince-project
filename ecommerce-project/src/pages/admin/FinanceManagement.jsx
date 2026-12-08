import { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import {
  getFinancePayments,
  verifyPayment,
  getFinanceRefunds,
  reviewRefundRequest,
  getErrorMessage
} from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';

function formatMoney(cents) {
  return `$${((cents || 0) / 100).toFixed(2)}`;
}

export function FinanceManagement() {
  const { hasAnyPermission } = useAuth();
  const canVerify = hasAnyPermission('payments.verify');
  const canRefund = hasAnyPermission('refunds.manage', 'approvals.review');

  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState(null);
  const [refunds, setRefunds] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [range, setRange] = useState('all');
  const [search, setSearch] = useState('');
  const [refundStatusFilter, setRefundStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [refDrafts, setRefDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadFinance = useCallback(async () => {
    setLoading(true);
    try {
      const [payRes, refRes] = await Promise.all([
        getFinancePayments({
          status: statusFilter,
          method: methodFilter,
          range,
          search: search.trim(),
          page,
          limit: 15
        }),
        getFinanceRefunds({
          status: refundStatusFilter,
          search: search.trim()
        })
      ]);
      setPayments(payRes.payments || []);
      setSummary(payRes.summary || null);
      setTotalPages(payRes.totalPages || 1);
      setTotal(payRes.total || 0);
      setRefunds(refRes.refunds || []);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load finance data.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, methodFilter, range, search, refundStatusFilter, page]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  async function handleVerify(paymentId, status) {
    setError('');
    setNotice('');
    try {
      await verifyPayment(paymentId, {
        status,
        transactionReference: refDrafts[paymentId] || '',
        notes: `Verified as ${status}`
      });
      setNotice(`Payment marked ${status}.`);
      await loadFinance();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update payment status.'));
    }
  }

  async function handleRefundReview(refundId, decision) {
    setError('');
    setNotice('');
    try {
      const res = await reviewRefundRequest(refundId, { decision, reviewNotes: `Marked ${decision}` });
      setNotice(res.message || `Refund request ${decision.toLowerCase()}.`);
      await loadFinance();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to process refund request.'));
    }
  }

  return (
    <AdminLayout title="Finance, Payments & Refunds">
      <title>Finance | Operations Portal</title>

      {error && <div className="auth-alert auth-alert-error">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success">{notice}</div>}

      {summary && (
        <div className="admin-stats-grid">
          <div className="admin-stat-card">
            <div className="admin-stat-label">Gross Revenue (Paid)</div>
            <div className="admin-stat-value">{formatMoney(summary.paidTotalCents)}</div>
            <div className="admin-stat-sub">
              Total order sales: {formatMoney(summary.totalSalesCents)} ({summary.successfulCount} paid)
            </div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-label">Net Revenue</div>
            <div className="admin-stat-value">{formatMoney(summary.netRevenueCents)}</div>
            <div className="admin-stat-sub">Refunds processed: {formatMoney(summary.refundedTotalCents)}</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-label">Cash on Delivery (COD)</div>
            <div className="admin-stat-value">{formatMoney(summary.codCollectedCents)}</div>
            <div className="admin-stat-sub">COD pending: {formatMoney(summary.codPendingCents)}</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-label">Pending &amp; Failed</div>
            <div className="admin-stat-value">{formatMoney(summary.pendingTotalCents)}</div>
            <div className="admin-stat-sub">
              {summary.pendingCount} pending &middot; {summary.failedCount} failed ({formatMoney(summary.failedTotalCents)})
            </div>
          </div>
        </div>
      )}

      <div className="admin-card">
        <div className="admin-toolbar">
          <h3 className="admin-card-title">Payment Transactions</h3>
          <div className="admin-filters">
            <input
              type="text"
              className="admin-input"
              placeholder="Search order ID, customer, ref #..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
            <select className="admin-select" value={range} onChange={(e) => { setRange(e.target.value); setPage(1); }}>
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="month">This Month</option>
            </select>
            <select className="admin-select" value={methodFilter} onChange={(e) => { setMethodFilter(e.target.value); setPage(1); }}>
              <option value="all">All Methods</option>
              <option value="Cash on Delivery">Cash on Delivery</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Card">Card</option>
            </select>
            <select className="admin-select" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
              <option value="all">All Payments</option>
              <option value="Pending">Pending</option>
              <option value="Paid">Paid</option>
              <option value="Failed">Failed</option>
              <option value="Refunded">Refunded</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="admin-skeleton" />
        ) : payments.length === 0 ? (
          <div className="admin-empty">No payment records found.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Method</th>
                  <th>Amount</th>
                  <th>Reference</th>
                  <th>Status</th>
                  {canVerify && <th>Verify</th>}
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td><code>{p.orderId.slice(0, 8)}...</code></td>
                    <td>{p.customer?.fullName || p.order?.deliveryName || 'Customer'}</td>
                    <td>{p.paymentMethod}</td>
                    <td><strong>{formatMoney(p.amountCents)}</strong></td>
                    <td>
                      {p.verifiedAt && (
                        <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '2px' }}>
                          {new Date(p.verifiedAt).toLocaleDateString()}
                        </div>
                      )}
                      <input
                        type="text"
                        className="admin-input"
                        style={{ width: '140px', padding: '5px 8px', fontSize: '12px' }}
                        placeholder="Ref #"
                        value={refDrafts[p.id] ?? (p.transactionReference || '')}
                        onChange={(e) => setRefDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      />
                    </td>
                    <td>
                      <span className={`admin-badge ${p.status === 'Paid' ? 'badge-green' : p.status === 'Failed' ? 'badge-red' : 'badge-yellow'}`}>
                        {p.status}
                      </span>
                    </td>
                    {canVerify && (
                      <td>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button type="button" className="admin-btn admin-btn-primary" onClick={() => handleVerify(p.id, 'Paid')}>Confirm Paid</button>
                          <button type="button" className="admin-btn admin-btn-danger" onClick={() => handleVerify(p.id, 'Failed')}>Mark Failed</button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="admin-pagination">
          <span>Showing {payments.length} of {total} transactions</span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="admin-btn admin-btn-secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </button>
            <span style={{ alignSelf: 'center' }}>Page {page} of {totalPages}</span>
            <button type="button" className="admin-btn admin-btn-secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </button>
          </div>
        </div>
      </div>

      <div className="admin-card">
        <div className="admin-toolbar">
          <h3 className="admin-card-title">Refund, Return &amp; Exchange Requests</h3>
          <select className="admin-select" value={refundStatusFilter} onChange={(e) => setRefundStatusFilter(e.target.value)}>
            <option value="all">All Refund Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Processed">Processed</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>
        {refunds.length === 0 ? (
          <div className="admin-empty">No refund or return requests yet.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Type</th>
                  <th>Amount</th>
                  <th>Reason</th>
                  <th>Status</th>
                  {canRefund && <th>Action</th>}
                </tr>
              </thead>
              <tbody>
                {refunds.map((r) => (
                  <tr key={r.id}>
                    <td><code>{r.orderId.slice(0, 8)}...</code></td>
                    <td>{r.customer?.fullName}</td>
                    <td>{r.requestType}</td>
                    <td>{formatMoney(r.amountCents)}</td>
                    <td>{r.reason}</td>
                    <td>
                      <span className={`admin-badge ${r.status === 'Processed' || r.status === 'Approved' ? 'badge-green' : r.status === 'Rejected' ? 'badge-red' : 'badge-yellow'}`}>
                        {r.status}
                      </span>
                    </td>
                    {canRefund && (
                      <td>
                        {r.status === 'Pending' || r.status === 'Approved' ? (
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            {r.status === 'Pending' && (
                              <button type="button" className="admin-btn admin-btn-secondary" onClick={() => handleRefundReview(r.id, 'Approved')}>Approve</button>
                            )}
                            <button type="button" className="admin-btn admin-btn-primary" onClick={() => handleRefundReview(r.id, 'Processed')}>Process Refund</button>
                            <button type="button" className="admin-btn admin-btn-danger" onClick={() => handleRefundReview(r.id, 'Rejected')}>Reject</button>
                          </div>
                        ) : 'Completed'}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
