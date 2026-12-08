import { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import { StaffSubNav } from './AdminSubNav.jsx';
import { getRolesAndPermissions, updateRolePermissions, getErrorMessage } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';

export function RolesPermissionsPage() {
  const { isSuperAdmin } = useAuth();
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [draftCodes, setDraftCodes] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadRbac = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getRolesAndPermissions();
      const roleList = res.roles || [];
      setRoles(roleList);
      setPermissions(res.permissions || []);
      const defaultRole = roleList.find((r) => r.slug === 'general_manager') || roleList[0];
      if (defaultRole && !selectedRoleId) {
        setSelectedRoleId(defaultRole.id);
        setDraftCodes(new Set((defaultRole.permissions || []).map((p) => p.code)));
      }
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load RBAC matrix.'));
    } finally {
      setLoading(false);
    }
  }, [selectedRoleId]);

  useEffect(() => {
    loadRbac();
  }, [loadRbac]);

  function handleSelectRole(roleId) {
    setSelectedRoleId(roleId);
    const found = roles.find((r) => r.id === roleId);
    setDraftCodes(new Set((found?.permissions || []).map((p) => p.code)));
  }

  function togglePerm(code) {
    setDraftCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  async function handleSave() {
    if (!selectedRoleId || !isSuperAdmin) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await updateRolePermissions(selectedRoleId, Array.from(draftCodes));
      setNotice('Role permissions updated in MySQL.');
      await loadRbac();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update role permissions.'));
    } finally {
      setSaving(false);
    }
  }

  const currentRole = roles.find((r) => r.id === selectedRoleId);
  const isProtectedRole = currentRole?.slug === 'super_admin' || currentRole?.slug === 'customer';

  return (
    <AdminLayout title="Roles & Permissions (RBAC)">
      <title>RBAC Matrix | Operations Portal</title>
      <StaffSubNav />

      {error && <div className="auth-alert auth-alert-error">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success">{notice}</div>}

      <div className="admin-card">
        {loading ? (
          <div className="admin-skeleton" />
        ) : (
          <>
            <div className="admin-toolbar">
              <div className="admin-filters">
                <label className="form-label" htmlFor="rbac-role">Select Role:</label>
                <select id="rbac-role" className="admin-select" value={selectedRoleId} onChange={(e) => handleSelectRole(e.target.value)}>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      Level {r.level}: {r.name} ({r.slug})
                    </option>
                  ))}
                </select>
              </div>
              {isSuperAdmin && !isProtectedRole && (
                <button type="button" className="admin-btn admin-btn-primary" disabled={saving} onClick={handleSave}>
                  {saving ? 'Saving...' : 'Save Permissions'}
                </button>
              )}
            </div>

            {currentRole && (
              <p style={{ fontSize: '14px', color: '#64748b', marginBottom: '16px' }}>
                {currentRole.description}
                {currentRole.slug === 'super_admin' && ' (Super Admin always has unrestricted permissions.)'}
              </p>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '10px' }}>
              {permissions.map((p) => {
                const checked = currentRole?.slug === 'super_admin' ? true : draftCodes.has(p.code);
                return (
                  <label
                    key={p.id}
                    className="checkbox-label"
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      background: checked ? '#ecfdf5' : '#ffffff'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!isSuperAdmin || isProtectedRole}
                      onChange={() => togglePerm(p.code)}
                    />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '13px' }}>{p.name}</div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>{p.category} &middot; <code>{p.code}</code></div>
                    </div>
                  </label>
                );
              })}
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
