import { useCallback, useEffect, useState } from 'react';
import { getErrorMessage, getSecurityAccounts, unlockSecurityAccount } from '../../api.js';
import { AdminLayout } from './AdminLayout.jsx';

function formatDate(value) {
  return value ? new Date(value).toLocaleString() : '—';
}

export function AccountSecurityPage() {
  const [accounts, setAccounts] = useState([]);
  const [reasons, setReasons] = useState({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async (searchText = '') => {
    setLoading(true);
    setError('');
    try {
      const data = await getSecurityAccounts({ search: searchText });
      setAccounts(data.accounts || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load account security events.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  async function handleUnlock(account) {
    const reason = (reasons[account.id] || '').trim();
    if (reason.length < 5) {
      setError('Enter a reason of at least 5 characters before unlocking an account.');
      return;
    }
    setBusyId(account.id);
    setError('');
    setNotice('');
    try {
      const result = await unlockSecurityAccount(account.id, reason);
      setNotice(result.message || 'Account unlocked.');
      setReasons((current) => ({ ...current, [account.id]: '' }));
      await refresh(search);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not unlock the account.'));
    } finally {
      setBusyId('');
    }
  }

  return (
    <AdminLayout title="Security Settings">
      <title>Security Settings | Ecomerince</title>
      <div className="admin-toolbar">
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: 22 }}>Account lockouts</h2>
          <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>Review failed sign-ins and unlock accounts with an audit reason.</p>
        </div>
        <form onSubmit={(event) => { event.preventDefault(); refresh(search); }} style={{ display: 'flex', gap: 8 }}>
          <input className="admin-input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or email" />
          <button type="submit" className="admin-btn admin-btn-secondary">Search</button>
        </form>
      </div>

      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {notice && <div className="auth-alert" role="status">{notice}</div>}

      <div className="admin-card">
        {loading ? <div className="admin-skeleton" /> : accounts.length === 0 ? (
          <div className="admin-empty">No accounts have failed sign-in attempts recently.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Account</th><th>Role</th><th>Failures</th><th>Lockout</th><th>Last failure</th><th>Owner action</th></tr></thead>
              <tbody>{accounts.map((account) => {
                const locked = account.lockoutUntil && new Date(account.lockoutUntil).getTime() > Date.now();
                return (
                  <tr key={account.id}>
                    <td><strong>{account.fullName}</strong><br /><small>{account.email}</small></td>
                    <td>{account.role}</td>
                    <td>{account.failedLoginAttempts} · level {account.loginLockoutLevel}</td>
                    <td>{locked ? `Locked until ${formatDate(account.lockoutUntil)}` : 'Not currently locked'}</td>
                    <td>{formatDate(account.lastFailedLoginAt)}</td>
                    <td>
                      {locked ? (
                        <div className="security-unlock-controls">
                          <input
                            className="admin-input"
                            aria-label={`Reason to unlock ${account.email}`}
                            placeholder="Reason required"
                            value={reasons[account.id] || ''}
                            onChange={(event) => setReasons((current) => ({ ...current, [account.id]: event.target.value }))}
                          />
                          <button className="admin-btn admin-btn-secondary" type="button" disabled={busyId === account.id} onClick={() => handleUnlock(account)}>
                            {busyId === account.id ? 'Unlocking…' : 'Unlock'}
                          </button>
                        </div>
                      ) : '—'}
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
