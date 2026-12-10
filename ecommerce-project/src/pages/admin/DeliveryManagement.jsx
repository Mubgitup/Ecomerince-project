import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AdminLayout } from './AdminLayout.jsx';
import { OrdersDeliverySubNav } from './AdminSubNav.jsx';
import {
  getDeliveryAssignments,
  getDeliveryDrivers,
  assignDeliveryDriver,
  updateDeliveryProgress,
  resendDeliveryOtp,
  confirmDeliveryWithOtp,
  recordFailedDelivery,
  managerExceptionConfirm,
  getDeliveryDisputes,
  resolveDeliveryDispute,
  getErrorMessage
} from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';

const FAILURE_REASONS = [
  'Customer unavailable',
  'Incorrect address',
  'Customer refused package',
  'Could not locate customer',
  'Damaged package',
  'Other delivery problem'
];

export function DeliveryManagement() {
  const { hasAnyPermission } = useAuth();
  const canAssign = hasAnyPermission('delivery.assign');
  const canExecute = hasAnyPermission('delivery.execute');
  const canException = hasAnyPermission('delivery.exception');
  const canActOnDelivery = canAssign || canExecute || canException;

  const [assignments, setAssignments] = useState([]);
  const [summary, setSummary] = useState(null);
  const [otpProviderConfigured, setOtpProviderConfigured] = useState(true);
  const [drivers, setDrivers] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedDrivers, setSelectedDrivers] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [otpModal, setOtpModal] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [signatureText, setSignatureText] = useState('');
  const [evidenceFile, setEvidenceFile] = useState(null);

  const [failModal, setFailModal] = useState(null);
  const [failReason, setFailReason] = useState(FAILURE_REASONS[0]);
  const [failNotes, setFailNotes] = useState('');

  const [exceptionModal, setExceptionModal] = useState(null);
  const [exceptionReason, setExceptionReason] = useState('');

  const loadDelivery = useCallback(async () => {
    setLoading(true);
    try {
      const promises = [getDeliveryAssignments({ status: statusFilter, search: search.trim() })];
      if (canAssign) promises.push(getDeliveryDrivers());
      if (canAssign || canException) promises.push(getDeliveryDisputes());
      const results = await Promise.all(promises);
      setAssignments(results[0].assignments || []);
      setSummary(results[0].summary || null);
      setOtpProviderConfigured(results[0].otpProviderConfigured ?? false);
      let idx = 1;
      if (canAssign) {
        setDrivers(Array.isArray(results[idx]) ? results[idx] : []);
        idx++;
      }
      if (canAssign || canException) {
        setDisputes(results[idx]?.disputes || []);
      }
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load delivery operations.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, canAssign, canException]);

  useEffect(() => {
    loadDelivery();
  }, [loadDelivery]);

  async function handleAssign(orderId) {
    const driverId = selectedDrivers[orderId];
    if (!driverId) {
      setError('Select a delivery employee first.');
      return;
    }
    setError('');
    setNotice('');
    try {
      await assignDeliveryDriver(orderId, { deliveryUserId: driverId });
      setNotice('Delivery assigned successfully.');
      await loadDelivery();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to assign delivery.'));
    }
  }

  async function handleProgress(assignmentId, nextStatus) {
    setError('');
    setNotice('');
    try {
      const res = await updateDeliveryProgress(assignmentId, { status: nextStatus });
      setNotice(
        nextStatus === 'Out for Delivery'
          ? (res?.otpProviderConfigured
            ? 'Marked Out for Delivery and emailed customer verification OTP.'
            : 'Marked Out for Delivery and generated hashed OTP (dev limitation: no SMTP/SMS provider configured, check backend terminal logs).')
          : `Delivery updated to ${nextStatus}.`
      );
      await loadDelivery();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update delivery progress.'));
    }
  }

  async function handleResendOtp(assignmentId) {
    setError('');
    setNotice('');
    try {
      const res = await resendDeliveryOtp(assignmentId);
      setNotice(res.message || 'OTP regenerated.');
      await loadDelivery();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to resend OTP.'));
    }
  }

  async function handleOtpConfirmSubmit(event) {
    event.preventDefault();
    if (!otpModal) return;
    setError('');
    setNotice('');
    try {
      const fd = new FormData();
      fd.append('otp', otpCode.trim());
      if (signatureText.trim()) fd.append('signatureText', signatureText.trim());
      if (evidenceFile) fd.append('evidenceFile', evidenceFile);
      const res = await confirmDeliveryWithOtp(otpModal.id, fd);
      setNotice(res.message || 'Delivery verified!');
      setOtpModal(null);
      setOtpCode('');
      setSignatureText('');
      setEvidenceFile(null);
      await loadDelivery();
    } catch (err) {
      setError(getErrorMessage(err, 'OTP verification failed.'));
    }
  }

  async function handleFailSubmit(event) {
    event.preventDefault();
    if (!failModal) return;
    setError('');
    setNotice('');
    try {
      const fd = new FormData();
      fd.append('failureReason', failReason);
      if (failNotes.trim()) fd.append('notes', failNotes.trim());
      if (evidenceFile) fd.append('evidenceFile', evidenceFile);
      await recordFailedDelivery(failModal.id, fd);
      setNotice('Failed delivery attempt recorded.');
      setFailModal(null);
      setFailNotes('');
      setEvidenceFile(null);
      await loadDelivery();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to record delivery failure.'));
    }
  }

  async function handleExceptionSubmit(event) {
    event.preventDefault();
    if (!exceptionModal) return;
    setError('');
    setNotice('');
    try {
      const fd = new FormData();
      fd.append('reason', exceptionReason.trim());
      if (evidenceFile) fd.append('evidenceFile', evidenceFile);
      await managerExceptionConfirm(exceptionModal.id, fd);
      setNotice('Manager exception recorded and delivery confirmed.');
      setExceptionModal(null);
      setExceptionReason('');
      setEvidenceFile(null);
      await loadDelivery();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to record manager exception.'));
    }
  }

  async function handleResolveDispute(id, status) {
    setError('');
    setNotice('');
    try {
      await resolveDeliveryDispute(id, { status, resolutionNotes: `Updated to ${status}` });
      setNotice(`Dispute updated to ${status}.`);
      await loadDelivery();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update dispute.'));
    }
  }

  return (
    <AdminLayout title={canAssign ? 'Delivery Operations & Proof of Delivery' : 'My Assigned Deliveries'}>
      <title>Delivery Portal | Operations Portal</title>
      <OrdersDeliverySubNav />

      {error && <div className="auth-alert auth-alert-error">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success">{notice}</div>}

      {!canActOnDelivery && (
        <div className="auth-alert" style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e3a8a', marginBottom: '14px' }}>
          <strong>Read-Only Delivery View:</strong> Your role can inspect delivery progress and attempt history, but only Order &amp; Delivery operations or Delivery Staff can modify assignments or statuses.
        </div>
      )}

      {!otpProviderConfigured && (
        <div className="auth-alert" style={{ background: '#fff7ed', border: '1px solid #fed7aa', color: '#9a3412', marginBottom: '14px' }}>
          <strong>Development OTP Notice:</strong> No external SMTP or SMS provider is configured in <code>.env</code>. Delivery OTPs are generated and stored hashed in MySQL; view test OTPs in the backend console output or use Manager Exception when authorized.
        </div>
      )}

      {summary && (
        <div className="admin-stats-grid">
          <div className="admin-stat-card">
            <div className="admin-stat-label">Awaiting Assignment</div>
            <div className="admin-stat-value">{summary.unassignedCount}</div>
            <div className="admin-stat-sub">Of {summary.totalCount} total deliveries</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-label">Active Deliveries</div>
            <div className="admin-stat-value">{summary.activeCount}</div>
            <div className="admin-stat-sub">{summary.delayedCount} delayed (&gt;48h)</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-label">Delivered</div>
            <div className="admin-stat-value">{summary.deliveredCount}</div>
            <div className="admin-stat-sub">Verified receipts</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-label">Failed / Attempted</div>
            <div className="admin-stat-value">{summary.failedCount}</div>
            <div className="admin-stat-sub">{disputes.filter((d) => d.status !== 'Resolved').length} open disputes</div>
          </div>
        </div>
      )}

      <div className="admin-card">
        <div className="admin-toolbar">
          <h3 className="admin-card-title">Delivery Queue ({assignments.length})</h3>
          <div className="admin-filters">
            <input
              type="text"
              className="admin-input"
              placeholder="Search order ID, recipient, address, courier..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select className="admin-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="Pending Assignment">Pending Assignment</option>
              <option value="Assigned">Assigned</option>
              <option value="Accepted">Accepted</option>
              <option value="Picked Up">Picked Up</option>
              <option value="Out for Delivery">Out for Delivery</option>
              <option value="Delivery Attempted">Delivery Attempted</option>
              <option value="Delayed">Delayed (&gt;48h)</option>
              <option value="Delivered">Delivered</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="admin-skeleton" />
        ) : assignments.length === 0 ? (
          <div className="admin-empty">No deliveries in this view.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Recipient &amp; Address</th>
                  <th>Courier</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((a) => (
                  <tr key={a.id}>
                    <td>
                      {canAssign ? (
                        <Link to={`/admin/orders/${a.orderId}`} className="auth-link">
                          <code>{a.orderId.slice(0, 8)}...</code>
                        </Link>
                      ) : (
                        <code>{a.orderId.slice(0, 8)}...</code>
                      )}
                      {a.isDelayed && (
                        <div style={{ marginTop: '4px' }}>
                          <span className="admin-badge badge-red">Delayed</span>
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{a.order?.deliveryName || 'Customer'}</div>
                      <div style={{ fontSize: '12px', color: '#475569' }}>{a.order?.deliveryAddress || 'No address'}</div>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{a.order?.deliveryPhone || ''}</div>
                      {a.order?.deliveryDate && <div className="delivery-schedule-summary"><strong>{new Date(`${a.order.deliveryDate}T00:00:00`).toLocaleDateString()}</strong><span>{a.order.deliverySnapshot?.timeLabel || `${a.order.deliveryStartMinute}–${a.order.deliveryEndMinute} minutes`}{a.order.deliveryTimeZone ? ` · ${a.order.deliveryTimeZone}` : ''}</span></div>}
                      {a.order?.deliverySnapshot?.feeBreakdown && <div className="delivery-schedule-summary">Fee snapshot: ${(a.order.deliverySnapshot.deliveryFeeCents / 100).toFixed(2)}</div>}
                    </td>
                    <td>
                      {canAssign && a.status !== 'Delivered' ? (
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                          <select
                            className="admin-select"
                            style={{ fontSize: '12px', padding: '5px 8px' }}
                            value={selectedDrivers[a.orderId] ?? (a.deliveryUserId || '')}
                            onChange={(e) => setSelectedDrivers((prev) => ({ ...prev, [a.orderId]: e.target.value }))}
                          >
                            <option value="">Select courier...</option>
                            {drivers.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.fullName} ({d.activeDeliveriesCount} active)
                              </option>
                            ))}
                          </select>
                          <button type="button" className="admin-btn admin-btn-secondary" style={{ padding: '5px 8px', fontSize: '12px' }} onClick={() => handleAssign(a.orderId)}>
                            Assign
                          </button>
                        </div>
                      ) : (
                        a.driver?.fullName || 'Unassigned'
                      )}
                    </td>
                    <td>
                      <span className={`admin-badge ${a.status === 'Delivered' ? 'badge-green' : a.status === 'Delivery Attempted' || a.status === 'Failed' ? 'badge-red' : 'badge-blue'}`}>
                        {a.status}
                      </span>
                      {(a.attempts || []).length > 0 && (
                        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                          {a.attempts.length} attempt{a.attempts.length === 1 ? '' : 's'}
                          {a.attempts[0]?.failureReason ? ` (${a.attempts[0].failureReason})` : ''}
                        </div>
                      )}
                      {a.otpStatus?.verificationMethod && (
                        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                          Verified: {a.otpStatus.verificationMethod}
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {canActOnDelivery && a.status === 'Assigned' && (
                          <button type="button" className="admin-btn admin-btn-primary" onClick={() => handleProgress(a.id, 'Accepted')}>Accept</button>
                        )}
                        {canActOnDelivery && (a.status === 'Assigned' || a.status === 'Accepted') && (
                          <button type="button" className="admin-btn admin-btn-secondary" onClick={() => handleProgress(a.id, 'Picked Up')}>Mark Picked Up</button>
                        )}
                        {canActOnDelivery && (a.status === 'Picked Up' || a.status === 'Delivery Attempted') && (
                          <button type="button" className="admin-btn admin-btn-primary" onClick={() => handleProgress(a.id, 'Out for Delivery')}>Out for Delivery (Issue OTP)</button>
                        )}
                        {canActOnDelivery && (a.status === 'Out for Delivery' || a.status === 'Delivery Attempted') && (
                          <>
                            <button type="button" className="admin-btn admin-btn-primary" onClick={() => setOtpModal(a)}>Verify OTP</button>
                            <button type="button" className="admin-btn admin-btn-secondary" onClick={() => handleResendOtp(a.id)}>Resend OTP</button>
                            <button type="button" className="admin-btn admin-btn-danger" onClick={() => setFailModal(a)}>Mark Failed</button>
                          </>
                        )}
                        {canException && a.status !== 'Delivered' && (
                          <button type="button" className="admin-btn admin-btn-secondary" onClick={() => setExceptionModal(a)}>Manager Exception</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(canAssign || canException) && (
        <div className="admin-card">
          <h3 className="admin-card-title" style={{ marginBottom: '14px' }}>Customer Delivery Disputes ({disputes.length})</h3>
          {disputes.length === 0 ? (
            <div className="admin-empty">No delivery disputes reported.</div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr><th>Order</th><th>Customer</th><th>Type</th><th>Description</th><th>Status</th>{canException && <th>Action</th>}</tr>
                </thead>
                <tbody>
                  {disputes.map((d) => (
                    <tr key={d.id}>
                      <td><code>{d.orderId.slice(0, 8)}...</code></td>
                      <td>{d.customer?.fullName}</td>
                      <td>{d.disputeType}</td>
                      <td>{d.description}</td>
                      <td><span className={`admin-badge ${d.status === 'Resolved' ? 'badge-green' : 'badge-red'}`}>{d.status}</span></td>
                      {canException && (
                        <td>
                          {d.status !== 'Resolved' && (
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button type="button" className="admin-btn admin-btn-secondary" onClick={() => handleResolveDispute(d.id, 'Investigating')}>Investigate</button>
                              <button type="button" className="admin-btn admin-btn-primary" onClick={() => handleResolveDispute(d.id, 'Resolved')}>Resolve</button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {otpModal && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <div className="admin-modal">
            <h3>Verify Customer Delivery OTP</h3>
            <p style={{ fontSize: '14px', color: '#475569' }}>
              Enter the 6-digit OTP provided by the customer for order <code>{otpModal.orderId.slice(0, 8)}</code>.
            </p>
            <form onSubmit={handleOtpConfirmSubmit} className="auth-form">
              <input className="form-input" type="text" maxLength={6} placeholder="6-digit OTP" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} required />
              <input className="form-input" type="text" placeholder="Customer signature / recipient name (optional)" value={signatureText} onChange={(e) => setSignatureText(e.target.value)} />
              <input className="form-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)} />
              <div className="admin-modal-actions">
                <button type="button" className="admin-btn admin-btn-secondary" onClick={() => setOtpModal(null)}>Cancel</button>
                <button type="submit" className="admin-btn admin-btn-primary">Confirm Delivered</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {failModal && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <div className="admin-modal">
            <h3>Record Failed Delivery Attempt</h3>
            <form onSubmit={handleFailSubmit} className="auth-form">
              <select className="form-select" value={failReason} onChange={(e) => setFailReason(e.target.value)}>
                {FAILURE_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <textarea className="form-textarea" placeholder="Failure notes..." value={failNotes} onChange={(e) => setFailNotes(e.target.value)} />
              <input className="form-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)} />
              <div className="admin-modal-actions">
                <button type="button" className="admin-btn admin-btn-secondary" onClick={() => setFailModal(null)}>Cancel</button>
                <button type="submit" className="admin-btn admin-btn-danger">Record Failed Attempt</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {exceptionModal && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <div className="admin-modal">
            <h3>Manager-Authorized Exception Confirmation</h3>
            <p style={{ fontSize: '13px', color: '#475569' }}>
              Use only when OTP cannot be completed normally. Your identity, timestamp, and reason are permanently audited.
            </p>
            <form onSubmit={handleExceptionSubmit} className="auth-form">
              <textarea className="form-textarea" placeholder="Detailed explanation (min 10 chars)..." value={exceptionReason} onChange={(e) => setExceptionReason(e.target.value)} required />
              <input className="form-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)} />
              <div className="admin-modal-actions">
                <button type="button" className="admin-btn admin-btn-secondary" onClick={() => setExceptionModal(null)}>Cancel</button>
                <button type="submit" className="admin-btn admin-btn-primary">Authorize &amp; Complete</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
