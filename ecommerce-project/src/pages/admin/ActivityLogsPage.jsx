import { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import { getActivityLogs, getErrorMessage } from '../../api.js';

export function ActivityLogsPage() {
  const [logs, setLogs] = useState([]);
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getActivityLogs({ action: actionFilter.trim(), page, limit: 25 });
      setLogs(res.logs || []);
      setTotalPages(res.totalPages || 1);
      setTotal(res.total || 0);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load activity logs.'));
    } finally {
      setLoading(false);
    }
  }, [actionFilter, page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AdminLayout title="Immutable Activity & Audit Logs">
      <title>Activity Logs | Operations Portal</title>

      {error && <div className="auth-alert auth-alert-error">{error}</div>}

      <div className="admin-card">
        <div className="admin-toolbar">
          <input
            type="text"
            className="admin-input"
            placeholder="Filter by action (e.g. ORDER, PRICE, DELIVERY)..."
            value={actionFilter}
            onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
          />
          <span style={{ fontSize: '13px', color: '#64748b' }}>Total events: {total}</span>
        </div>

        {loading ? (
          <div className="admin-skeleton" />
        ) : logs.length === 0 ? (
          <div className="admin-empty">No activity logs recorded.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Entity</th>
                  <th>IP Address</th>
                  <th>Details / Reason</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: '12px' }}>{new Date(l.createdAt).toLocaleString()}</td>
                    <td><span className="admin-badge badge-blue">{l.action}</span></td>
                    <td>
                      <div>{l.userEmail || 'System / Guest'}</div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>{l.userRole || ''}</div>
                    </td>
                    <td>{l.entityType} {l.entityId ? `(${l.entityId.slice(0, 8)})` : ''}</td>
                    <td style={{ whiteSpace: 'nowrap', fontSize: '12px' }}>{l.ipAddress || '—'}</td>
                    <td style={{ fontSize: '12px', color: '#475569' }}>{l.reason || JSON.stringify(l.newValues || {})}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="admin-pagination">
          <span>Page {page} of {totalPages}</span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="admin-btn admin-btn-secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
            <button type="button" className="admin-btn admin-btn-secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
