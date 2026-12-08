import { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import { StaffSubNav } from './AdminSubNav.jsx';
import { getApprovals, reviewApproval, getErrorMessage } from '../../api.js';

export function ApprovalsPage() {
  const [approvals, setApprovals] = useState([]);
  const [status, setStatus] = useState('Pending');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadApprovals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getApprovals({ status });
      setApprovals(res.approvals || []);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load approval requests.'));
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);

  async function handleReview(id, decision) {
    setError('');
    setNotice('');
    try {
      await reviewApproval(id, { decision, reviewNotes: `${decision} in Approvals Queue` });
      setNotice(`Request ${decision.toLowerCase()}.`);
      await loadApprovals();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to review request.'));
    }
  }

  return (
    <AdminLayout title="Operational Approvals">
      <title>Approvals | Operations Portal</title>
      <StaffSubNav />

      {error && <div className="auth-alert auth-alert-error">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success">{notice}</div>}

      <div className="admin-card">
        <div className="admin-toolbar">
          <h3 className="admin-card-title">Approval Queue</h3>
          <select className="admin-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="all">All</option>
          </select>
        </div>

        {loading ? (
          <div className="admin-skeleton" />
        ) : approvals.length === 0 ? (
          <div className="admin-empty">No approval requests in this category.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Requested By</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {approvals.map((a) => (
                  <tr key={a.id}>
                    <td><span className="admin-badge badge-blue">{a.requestType}</span></td>
                    <td>{a.requester?.fullName} ({a.requester?.role})</td>
                    <td>{a.reason}</td>
                    <td>
                      <span className={`admin-badge ${a.status === 'Approved' ? 'badge-green' : a.status === 'Rejected' ? 'badge-red' : 'badge-yellow'}`}>
                        {a.status}
                      </span>
                    </td>
                    <td>{new Date(a.createdAt).toLocaleString()}</td>
                    <td>
                      {a.status === 'Pending' ? (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button type="button" className="admin-btn admin-btn-primary" onClick={() => handleReview(a.id, 'Approved')}>Approve</button>
                          <button type="button" className="admin-btn admin-btn-danger" onClick={() => handleReview(a.id, 'Rejected')}>Reject</button>
                        </div>
                      ) : (
                        a.reviewer?.fullName || 'Reviewed'
                      )}
                    </td>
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
