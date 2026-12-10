import { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import {
  getAdminCustomers,
  getAdminCustomer,
  updateAdminCustomer,
  updateAdminCustomerStatus,
  getErrorMessage
} from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';

function formatMoney(cents) {
  return `$${((cents || 0) / 100).toFixed(2)}`;
}

export function CustomerManagement() {
  const { hasAnyPermission } = useAuth();
  const canManageCustomers = hasAnyPermission('customers.manage');
  const canEditCustomer = hasAnyPermission('customers.edit');
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({ fullName: '', phone: '', shippingAddress: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminCustomers({
        search: search.trim(),
        status,
        page,
        limit: 15
      });
      setCustomers(res.customers || []);
      setTotalPages(res.totalPages || 1);
      setTotal(res.total || 0);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load customers.'));
    } finally {
      setLoading(false);
    }
  }, [search, status, page]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  async function handleInspect(customerId) {
    setDetailLoading(true);
    setError('');
    try {
      const details = await getAdminCustomer(customerId);
      setSelectedCustomer(details);
      setProfileForm({
        fullName: details.fullName || '',
        phone: details.phone || '',
        shippingAddress: details.shippingAddress || ''
      });
      setEditingProfile(false);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load customer details.'));
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleSaveProfile(event) {
    event.preventDefault();
    if (!selectedCustomer) return;
    setSavingProfile(true);
    setError('');
    setNotice('');
    try {
      await updateAdminCustomer(selectedCustomer.id, profileForm);
      const details = await getAdminCustomer(selectedCustomer.id);
      setSelectedCustomer(details);
      setProfileForm({
        fullName: details.fullName || '',
        phone: details.phone || '',
        shippingAddress: details.shippingAddress || ''
      });
      setEditingProfile(false);
      setNotice('Customer profile updated.');
      await loadCustomers();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update customer details.'));
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleToggleStatus(customer) {
    const nextStatus = customer.accountStatus === 'active' ? 'suspended' : 'active';
    setError('');
    setNotice('');
    try {
      await updateAdminCustomerStatus(customer.id, nextStatus);
      setNotice(`Customer ${customer.email} is now ${nextStatus}.`);
      await loadCustomers();
      if (selectedCustomer?.id === customer.id) {
        setSelectedCustomer((prev) => ({ ...prev, accountStatus: nextStatus }));
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update customer status.'));
    }
  }

  return (
    <AdminLayout title="Customer Management">
      <title>Customers | Admin Dashboard</title>

      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success" role="status">{notice}</div>}

      <div className="admin-card">
        <div className="admin-toolbar">
          <div className="admin-filters">
            <input
              type="text"
              className="admin-input"
              placeholder="Search customer name or email..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
            <select
              className="admin-select"
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            >
              <option value="all">All Accounts</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="admin-skeleton" style={{ height: '240px' }} />
        ) : customers.length === 0 ? (
          <div className="admin-empty">No customers found.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Orders</th>
                  <th>Total Spent</th>
                  <th>Joined</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 600 }}>{c.fullName}</td>
                    <td>{c.email}</td>
                    <td>{c.orderCount}</td>
                    <td>{formatMoney(c.totalSpentCents)}</td>
                    <td>{new Date(c.createdAt).toLocaleDateString()}</td>
                    <td>
                      <span className={`admin-badge ${c.accountStatus === 'active' ? 'badge-green' : 'badge-red'}`}>
                        {c.accountStatus}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          className="admin-btn admin-btn-secondary"
                          onClick={() => handleInspect(c.id)}
                        >
                          Details
                        </button>
                        {canManageCustomers && (
                          <button
                            type="button"
                            className={`admin-btn ${c.accountStatus === 'active' ? 'admin-btn-danger' : 'admin-btn-primary'}`}
                            onClick={() => handleToggleStatus(c)}
                          >
                            {c.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                          </button>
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
          <span>Showing {customers.length} of {total} customers</span>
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

      {(selectedCustomer || detailLoading) && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <div className="admin-modal" style={{ maxWidth: '640px' }}>
            {detailLoading ? (
              <p>Loading customer profile...</p>
            ) : selectedCustomer && (
              <>
                <h3>{selectedCustomer.fullName}</h3>
                {editingProfile ? (
                  <form className="admin-form-grid" onSubmit={handleSaveProfile}>
                    <div className="form-field">
                      <label className="form-label" htmlFor="customer-edit-name">Full name</label>
                      <input id="customer-edit-name" className="form-input" value={profileForm.fullName} onChange={(event) => setProfileForm((prev) => ({ ...prev, fullName: event.target.value }))} maxLength="120" required />
                    </div>
                    <div className="form-field">
                      <label className="form-label" htmlFor="customer-edit-phone">Phone</label>
                      <input id="customer-edit-phone" className="form-input" value={profileForm.phone} onChange={(event) => setProfileForm((prev) => ({ ...prev, phone: event.target.value }))} maxLength="30" />
                    </div>
                    <div className="form-field admin-form-full">
                      <label className="form-label" htmlFor="customer-edit-address">Shipping address</label>
                      <textarea id="customer-edit-address" className="form-textarea" rows="3" value={profileForm.shippingAddress} onChange={(event) => setProfileForm((prev) => ({ ...prev, shippingAddress: event.target.value }))} maxLength="1000" />
                    </div>
                    <div className="admin-modal-actions admin-form-full">
                      <button className="admin-btn admin-btn-primary" type="submit" disabled={savingProfile}>{savingProfile ? 'Saving...' : 'Save profile'}</button>
                      <button className="admin-btn admin-btn-secondary" type="button" disabled={savingProfile} onClick={() => setEditingProfile(false)}>Cancel</button>
                    </div>
                  </form>
                ) : (
                  <>
                    <p style={{ fontSize: '14px', color: '#475569', lineHeight: 1.6 }}>
                      <strong>Email:</strong> {selectedCustomer.email}<br />
                      <strong>Phone:</strong> {selectedCustomer.phone || 'Not provided'}<br />
                      <strong>Shipping Address:</strong> {selectedCustomer.shippingAddress || 'Not provided'}<br />
                      <strong>Account Status:</strong> {selectedCustomer.accountStatus}
                    </p>
                    {canEditCustomer && <button type="button" className="admin-btn admin-btn-secondary" onClick={() => setEditingProfile(true)}>Edit customer details</button>}
                  </>
                )}

                <h4 style={{ margin: '18px 0 8px' }}>Order History ({(selectedCustomer.orders || []).length})</h4>
                {(selectedCustomer.orders || []).length === 0 ? (
                  <p style={{ fontSize: '14px', color: '#64748b' }}>No orders placed by this customer yet.</p>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Order ID</th>
                          <th>Date</th>
                          <th>Total</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedCustomer.orders.map((o) => (
                          <tr key={o.id}>
                            <td><code>{o.id.slice(0, 8)}...</code></td>
                            <td>{new Date(Number(o.orderTimeMs)).toLocaleDateString()}</td>
                            <td>{formatMoney(o.totalCostCents)}</td>
                            <td>{o.orderStatus}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <h4 style={{ margin: '18px 0 8px' }}>Support History ({(selectedCustomer.supportTickets || []).length})</h4>
                {(selectedCustomer.supportTickets || []).length === 0 ? (
                  <p style={{ fontSize: '14px', color: '#64748b' }}>No support tickets submitted by this customer.</p>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Ticket</th>
                          <th>Subject</th>
                          <th>Category</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedCustomer.supportTickets.map((t) => (
                          <tr key={t.id}>
                            <td><code>{t.ticketNumber}</code></td>
                            <td>{t.subject}</td>
                            <td>{t.category}</td>
                            <td>{t.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="admin-modal-actions">
                  <button
                    type="button"
                    className="admin-btn admin-btn-secondary"
                    onClick={() => setSelectedCustomer(null)}
                  >
                    Close
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
