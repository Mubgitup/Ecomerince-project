import { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import { StoreSubNav } from './AdminSubNav.jsx';
import {
  getAdminProducts,
  getPricingData,
  proposePriceChange,
  reviewPriceChange,
  getErrorMessage
} from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';

function formatMoney(cents) {
  if (cents === null || cents === undefined) return '—';
  return `$${(cents / 100).toFixed(2)}`;
}

export function PricingManagement() {
  const { hasAnyPermission } = useAuth();
  const canApprove = hasAnyPermission('prices.approve', 'prices.override');

  const [products, setProducts] = useState([]);
  const [requests, setRequests] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [productId, setProductId] = useState('');
  const [proposedDollars, setProposedDollars] = useState('');
  const [proposedDiscountDollars, setProposedDiscountDollars] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, priceRes] = await Promise.all([
        getAdminProducts({ limit: 100 }),
        getPricingData()
      ]);
      const pList = prodRes.products || [];
      setProducts(pList);
      if (!productId && pList[0]) setProductId(pList[0].id);
      setRequests(priceRes.requests || []);
      setHistory(priceRes.history || []);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load pricing data.'));
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handlePropose(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    const priceNum = Number(proposedDollars);
    if (Number.isNaN(priceNum) || priceNum < 0) {
      setError('Enter a valid non-negative price.');
      return;
    }
    const discNum = proposedDiscountDollars.trim() === '' ? null : Number(proposedDiscountDollars);
    if (discNum !== null && (Number.isNaN(discNum) || discNum < 0)) {
      setError('Enter a valid non-negative discount price.');
      return;
    }

    setSubmitting(true);
    try {
      await proposePriceChange({
        productId,
        proposedPriceCents: Math.round(priceNum * 100),
        proposedDiscountPriceCents: discNum === null ? null : Math.round(discNum * 100),
        reason: reason.trim()
      });
      setNotice('Price change proposal submitted for approval.');
      setProposedDollars('');
      setProposedDiscountDollars('');
      setReason('');
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to submit price proposal.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReview(id, decision) {
    setError('');
    setNotice('');
    try {
      await reviewPriceChange(id, { decision, reviewNotes: `${decision} via Price Control` });
      setNotice(`Price proposal ${decision.toLowerCase()}.`);
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to review price proposal.'));
    }
  }

  return (
    <AdminLayout title="Price Management & Approvals">
      <title>Price Control | Operations Portal</title>
      <StoreSubNav />

      {error && <div className="auth-alert auth-alert-error">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success">{notice}</div>}

      <div className="admin-card">
        <h3 className="admin-card-title" style={{ marginBottom: '14px' }}>Propose Product Price Change</h3>
        <form onSubmit={handlePropose} className="admin-form-grid">
          <div className="form-field admin-form-full">
            <label className="form-label" htmlFor="pr-prod">Product</label>
            <select id="pr-prod" className="admin-select" value={productId} onChange={(e) => setProductId(e.target.value)}>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Current: {formatMoney(p.priceCents)})
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="pr-new">Proposed Regular Price (USD)</label>
            <input id="pr-new" className="admin-input" type="number" step="0.01" min="0" value={proposedDollars} onChange={(e) => setProposedDollars(e.target.value)} required />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="pr-disc">Proposed Discount Price (USD, optional)</label>
            <input id="pr-disc" className="admin-input" type="number" step="0.01" min="0" value={proposedDiscountDollars} onChange={(e) => setProposedDiscountDollars(e.target.value)} />
          </div>
          <div className="form-field admin-form-full">
            <label className="form-label" htmlFor="pr-reason">Reason for Change</label>
            <input id="pr-reason" className="admin-input" type="text" placeholder="Supplier cost update, seasonal promotion..." value={reason} onChange={(e) => setReason(e.target.value)} required />
          </div>
          <div className="admin-form-full">
            <button type="submit" className="admin-btn admin-btn-primary" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Price Proposal'}
            </button>
          </div>
        </form>
      </div>

      <div className="admin-card">
        <h3 className="admin-card-title" style={{ marginBottom: '14px' }}>Price Change Requests</h3>
        {loading ? (
          <div className="admin-skeleton" />
        ) : requests.length === 0 ? (
          <div className="admin-empty">No price change requests yet.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Current</th>
                  <th>Proposed</th>
                  <th>Discount</th>
                  <th>Requested By</th>
                  <th>Reason</th>
                  <th>Status</th>
                  {canApprove && <th>Action</th>}
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td>{r.product?.name}</td>
                    <td>{formatMoney(r.currentPriceCents)}</td>
                    <td><strong>{formatMoney(r.proposedPriceCents)}</strong></td>
                    <td>{formatMoney(r.proposedDiscountPriceCents)}</td>
                    <td>{r.requester?.fullName || 'Staff'}</td>
                    <td>{r.reason}</td>
                    <td>
                      <span className={`admin-badge ${r.status === 'Approved' ? 'badge-green' : r.status === 'Rejected' ? 'badge-red' : 'badge-yellow'}`}>
                        {r.status}
                      </span>
                    </td>
                    {canApprove && (
                      <td>
                        {r.status === 'Pending' ? (
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button type="button" className="admin-btn admin-btn-primary" onClick={() => handleReview(r.id, 'Approved')}>Approve</button>
                            <button type="button" className="admin-btn admin-btn-danger" onClick={() => handleReview(r.id, 'Rejected')}>Reject</button>
                          </div>
                        ) : 'Reviewed'}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="admin-card">
        <h3 className="admin-card-title" style={{ marginBottom: '14px' }}>Price Change History</h3>
        {history.length === 0 ? (
          <div className="admin-empty">No historical price records yet.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Product</th><th>Old Price</th><th>New Price</th><th>Reason</th><th>Date</th></tr></thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td>{h.product?.name}</td>
                    <td>{formatMoney(h.oldPriceCents)}</td>
                    <td>{formatMoney(h.newPriceCents)}</td>
                    <td>{h.reason || '—'}</td>
                    <td>{new Date(h.createdAt).toLocaleString()}</td>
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
