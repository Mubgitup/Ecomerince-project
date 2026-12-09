import { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import { StaffSubNav } from './AdminSubNav.jsx';
import {
  getEmployees,
  createEmployee,
  updateEmployee,
  resetEmployeePassword,
  getErrorMessage
} from '../../api.js';
import { useAuth, ROLE_LABELS } from '../../context/AuthContext.jsx';

const ASSIGNABLE_ROLES = [
  'store_manager',
  'order_delivery_manager',
  'finance_manager',
  'support_manager',
  'general_manager',
  'website_manager',
  'store_staff',
  'inventory_staff',
  'order_staff',
  'finance_staff',
  'delivery_staff',
  'support_staff'
];

export function EmployeeManagement() {
  const { isSuperAdmin, hasAnyPermission } = useAuth();
  const canManage = hasAnyPermission('employees.manage');

  const [employees, setEmployees] = useState([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('store_staff');
  const [department, setDepartment] = useState('Store Management');
  const [jobTitle, setJobTitle] = useState('Store Associate');
  const [phone, setPhone] = useState('');

  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getEmployees({ search: search.trim(), role: roleFilter });
      setEmployees(res.employees || []);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load staff accounts.'));
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  async function handleCreate(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      await createEmployee({
        fullName: fullName.trim(),
        username: username.trim() || undefined,
        email: email.trim(),
        password,
        role,
        department: department.trim(),
        jobTitle: jobTitle.trim(),
        phone: phone.trim()
      });
      setNotice('Employee account created successfully.');
      setShowCreate(false);
      setFullName('');
      setUsername('');
      setEmail('');
      setPassword('');
      setPhone('');
      await loadEmployees();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create employee account.'));
    }
  }

  async function handleToggleStatus(emp) {
    const nextStatus = emp.accountStatus === 'active' ? 'suspended' : 'active';
    setError('');
    setNotice('');
    try {
      await updateEmployee(emp.id, { accountStatus: nextStatus });
      setNotice(`${emp.fullName} is now ${nextStatus}.`);
      await loadEmployees();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update employee status.'));
    }
  }

  async function handleRoleChange(emp, nextRole) {
    setError('');
    setNotice('');
    try {
      await updateEmployee(emp.id, { role: nextRole });
      setNotice(`Updated ${emp.fullName} role to ${ROLE_LABELS[nextRole] || nextRole}.`);
      await loadEmployees();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update employee role.'));
    }
  }

  async function handleResetPw(event) {
    event.preventDefault();
    if (!resetTarget) return;
    setError('');
    setNotice('');
    try {
      const res = await resetEmployeePassword(resetTarget.id, newPassword);
      setNotice(res.message || 'Password updated.');
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to reset password.'));
    }
  }

  return (
    <AdminLayout title="Staff & Manager Accounts">
      <title>Employees &amp; Managers | Operations Portal</title>
      <StaffSubNav />

      {error && <div className="auth-alert auth-alert-error">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success">{notice}</div>}

      <div className="admin-card">
        <div className="admin-toolbar">
          <div className="admin-filters">
            <input
              type="text"
              className="admin-input"
              placeholder="Search name, email, department..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select className="admin-select" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="all">All Roles</option>
              <option value="super_admin">Super Admin</option>
              {ASSIGNABLE_ROLES.map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r]}</option>
              ))}
            </select>
          </div>

          {canManage && (
            <button type="button" className="admin-btn admin-btn-primary" onClick={() => setShowCreate((p) => !p)}>
              {showCreate ? 'Close Form' : '+ Add Staff / Manager'}
            </button>
          )}
        </div>

        {showCreate && (
          <form onSubmit={handleCreate} className="admin-form-grid" style={{ padding: '16px', background: '#f8fafc', borderRadius: '10px', marginBottom: '20px', border: '1px solid #e2e8f0' }}>
            <div className="form-field">
              <label className="form-label" htmlFor="emp-name">Full Name</label>
              <input id="emp-name" className="form-input" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="emp-username">Username (optional)</label>
              <input id="emp-username" className="form-input" type="text" placeholder="e.g. jdoe" value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="emp-email">Work Email</label>
              <input id="emp-email" className="form-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="emp-pw">Initial Password (min 8 chars, upper+lower+digit)</label>
              <input id="emp-pw" className="form-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="emp-role">Role</label>
              <select id="emp-role" className="form-select" value={role} onChange={(e) => setRole(e.target.value)}>
                {ASSIGNABLE_ROLES.filter((r) => isSuperAdmin || r !== 'general_manager').map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="emp-dept">Department</label>
              <input id="emp-dept" className="form-input" type="text" value={department} onChange={(e) => setDepartment(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="emp-title">Job Title</label>
              <input id="emp-title" className="form-input" type="text" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="emp-phone">Phone (optional)</label>
              <input id="emp-phone" className="form-input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="admin-form-full">
              <button type="submit" className="admin-btn admin-btn-primary">Create Employee Account</button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="admin-skeleton" />
        ) : employees.length === 0 ? (
          <div className="admin-empty">No staff accounts found.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Department / Title</th>
                  <th>Role</th>
                  <th>Status</th>
                  {canManage && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {employees.map((e) => {
                  const isOwner = e.role === 'super_admin' || e.role === 'admin';
                  return (
                    <tr key={e.id}>
                      <td style={{ fontWeight: 600 }}>{e.fullName}</td>
                      <td>{e.email}</td>
                      <td>
                        <div>{e.employeeProfile?.department || 'Executive'}</div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>{e.employeeProfile?.jobTitle || ROLE_LABELS[e.role]}</div>
                      </td>
                      <td>
                        {canManage && !isOwner && (isSuperAdmin || e.role !== 'general_manager') ? (
                          <select
                            className="admin-select"
                            style={{ fontSize: '12px', padding: '4px 8px' }}
                            value={e.role}
                            onChange={(ev) => handleRoleChange(e, ev.target.value)}
                          >
                            {ASSIGNABLE_ROLES.filter((r) => isSuperAdmin || r !== 'general_manager').map((r) => (
                              <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="admin-badge badge-purple">{ROLE_LABELS[e.role] || e.role}</span>
                        )}
                      </td>
                      <td>
                        <span className={`admin-badge ${e.accountStatus === 'active' ? 'badge-green' : 'badge-red'}`}>
                          {e.accountStatus}
                        </span>
                      </td>
                      {canManage && (
                        <td>
                          {!isOwner && (isSuperAdmin || e.role !== 'general_manager') ? (
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button type="button" className="admin-btn admin-btn-secondary" onClick={() => setResetTarget(e)}>Reset PW</button>
                              <button type="button" className={`admin-btn ${e.accountStatus === 'active' ? 'admin-btn-danger' : 'admin-btn-primary'}`} onClick={() => handleToggleStatus(e)}>
                                {e.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: '12px', color: '#64748b' }}>Protected</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {resetTarget && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <div className="admin-modal">
            <h3>Reset Password for {resetTarget.fullName}</h3>
            <form onSubmit={handleResetPw} className="auth-form">
              <input className="form-input" type="password" placeholder="New strong password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
              <div className="admin-modal-actions">
                <button type="button" className="admin-btn admin-btn-secondary" onClick={() => setResetTarget(null)}>Cancel</button>
                <button type="submit" className="admin-btn admin-btn-primary">Update Password</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
