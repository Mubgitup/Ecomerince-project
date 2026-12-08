import { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import {
  getSupportTickets,
  getSupportTicket,
  addSupportMessage,
  manageSupportTicket,
  getSupportStaff,
  getErrorMessage
} from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';

export function SupportManagement() {
  const { hasAnyPermission } = useAuth();
  const canAssign = hasAnyPermission('support.manage');

  const [tickets, setTickets] = useState([]);
  const [staff, setStaff] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadTickets = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, sRes] = await Promise.all([
        getSupportTickets({ status: statusFilter }),
        canAssign ? getSupportStaff().catch(() => []) : Promise.resolve([])
      ]);
      setTickets(tRes.tickets || []);
      setStaff(Array.isArray(sRes) ? sRes : []);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load support tickets.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, canAssign]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  async function openTicket(id) {
    try {
      const full = await getSupportTicket(id);
      setSelected(full);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to open ticket.'));
    }
  }

  async function handleSendMessage(event) {
    event.preventDefault();
    if (!selected || !replyText.trim()) return;
    setError('');
    try {
      await addSupportMessage(selected.id, {
        message: replyText.trim(),
        isInternalNote
      });
      setReplyText('');
      setIsInternalNote(false);
      await openTicket(selected.id);
      await loadTickets();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to send message.'));
    }
  }

  async function handleUpdateTicket(updates) {
    if (!selected) return;
    setError('');
    setNotice('');
    try {
      const updated = await manageSupportTicket(selected.id, updates);
      setSelected(updated);
      setNotice('Ticket updated.');
      await loadTickets();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update ticket.'));
    }
  }

  return (
    <AdminLayout title="Customer Support Center">
      <title>Support Desk | Operations Portal</title>

      {error && <div className="auth-alert auth-alert-error">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success">{notice}</div>}

      <div className="admin-two-col">
        <div className="admin-card">
          <div className="admin-toolbar">
            <h3 className="admin-card-title">Support Tickets</h3>
            <select className="admin-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="New">New</option>
              <option value="Open">Open</option>
              <option value="Assigned">Assigned</option>
              <option value="Waiting for Customer">Waiting for Customer</option>
              <option value="Waiting for Management">Waiting for Management</option>
              <option value="Resolved">Resolved</option>
              <option value="Closed">Closed</option>
            </select>
          </div>

          {loading ? (
            <div className="admin-skeleton" />
          ) : tickets.length === 0 ? (
            <div className="admin-empty">No tickets found.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => openTicket(t.id)}
                  style={{
                    textAlign: 'left',
                    padding: '12px',
                    borderRadius: '8px',
                    border: selected?.id === t.id ? '2px solid rgb(0, 191, 166)' : '1px solid #e2e8f0',
                    background: '#ffffff',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#64748b' }}>
                    <span>{t.ticketNumber} · {t.category} · {t.priority}</span>
                    <strong>{t.status}</strong>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '14px', margin: '4px 0' }}>{t.subject}</div>
                  <div style={{ fontSize: '12px', color: '#475569' }}>
                    {t.customer?.fullName || t.guestName} ({t.customer?.email || t.guestEmail})
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="admin-card">
          {!selected ? (
            <div className="admin-empty">Select a ticket on the left to view conversation and internal notes.</div>
          ) : (
            <>
              <div className="admin-card-header">
                <div>
                  <h3 className="admin-card-title">{selected.ticketNumber}: {selected.subject}</h3>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>
                    From: {selected.customer?.fullName || selected.guestName} ({selected.customer?.email || selected.guestEmail})
                  </div>
                </div>
                <span className="admin-badge badge-blue">{selected.status}</span>
              </div>

              <div className="admin-filters" style={{ marginBottom: '14px' }}>
                <select className="admin-select" value={selected.status} onChange={(e) => handleUpdateTicket({ status: e.target.value })}>
                  <option value="New">New</option>
                  <option value="Open">Open</option>
                  <option value="Assigned">Assigned</option>
                  <option value="Waiting for Customer">Waiting for Customer</option>
                  <option value="Waiting for Management">Waiting for Management</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Closed">Closed</option>
                </select>

                {canAssign && (
                  <select className="admin-select" value={selected.assignedTo || ''} onChange={(e) => handleUpdateTicket({ assignedTo: e.target.value })}>
                    <option value="">Unassigned</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>{s.fullName} ({s.role})</option>
                    ))}
                  </select>
                )}

                <button type="button" className="admin-btn admin-btn-secondary" onClick={() => handleUpdateTicket({ escalatedTo: 'general_manager' })}>
                  Escalate to Manager
                </button>
                <button type="button" className="admin-btn admin-btn-secondary" onClick={() => handleUpdateTicket({ escalatedTo: 'super_admin' })}>
                  Escalate to Owner
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '340px', overflowY: 'auto', marginBottom: '14px' }}>
                {(selected.messages || []).map((m) => (
                  <div
                    key={m.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: m.isInternalNote ? '#fef3c7' : m.senderRole === 'customer' || m.senderRole === 'guest' ? '#f8fafc' : '#ecfdf5',
                      border: '1px solid #e2e8f0',
                      fontSize: '13px'
                    }}
                  >
                    <div style={{ fontWeight: 700, marginBottom: '4px' }}>
                      {m.senderName} ({m.senderRole}) {m.isInternalNote ? '· INTERNAL NOTE (Hidden from Customer)' : ''}
                    </div>
                    <div>{m.message}</div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSendMessage} className="auth-form">
                <textarea className="form-textarea" placeholder="Write reply or internal management note..." value={replyText} onChange={(e) => setReplyText(e.target.value)} required />
                <div className="auth-row-between">
                  <label className="checkbox-label">
                    <input type="checkbox" checked={isInternalNote} onChange={(e) => setIsInternalNote(e.target.checked)} />
                    <span>Save as internal staff/management note</span>
                  </label>
                  <button type="submit" className="admin-btn admin-btn-primary">
                    {isInternalNote ? 'Add Internal Note' : 'Send Reply to Customer'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
