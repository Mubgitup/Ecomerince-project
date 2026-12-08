import { useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import { SettingsSubNav } from './AdminSubNav.jsx';
import { getBusinessSettings, updateBusinessSetting, getErrorMessage } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';

export function BusinessSettingsPage() {
  const { isSuperAdmin } = useAuth();
  const [settings, setSettings] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    getBusinessSettings()
      .then((res) => {
        const list = res.settings || [];
        setSettings(list);
        const map = {};
        list.forEach((s) => {
          map[s.settingKey] = JSON.stringify(s.settingValue, null, 2);
        });
        setDrafts(map);
      })
      .catch((err) => setError(getErrorMessage(err, 'Failed to load business settings.')))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(key) {
    setError('');
    setNotice('');
    try {
      const parsed = JSON.parse(drafts[key]);
      await updateBusinessSetting(key, parsed);
      setNotice(`Updated "${key}" successfully.`);
    } catch (err) {
      setError(err instanceof SyntaxError ? 'Invalid JSON syntax.' : getErrorMessage(err, 'Failed to save setting.'));
    }
  }

  return (
    <AdminLayout title="Business Settings & Policies">
      <title>Business Settings | Operations Portal</title>
      <SettingsSubNav />

      {error && <div className="auth-alert auth-alert-error">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success">{notice}</div>}

      {loading ? (
        <div className="admin-skeleton" />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', maxWidth: '820px' }}>
          {settings.map((s) => (
            <div key={s.settingKey} className="admin-card">
              <div className="admin-card-header">
                <div>
                  <h3 className="admin-card-title">{s.settingKey}</h3>
                  <div style={{ fontSize: '13px', color: '#64748b' }}>{s.description}</div>
                </div>
                {isSuperAdmin && (
                  <button type="button" className="admin-btn admin-btn-primary" onClick={() => handleSave(s.settingKey)}>
                    Save Policy
                  </button>
                )}
              </div>
              <textarea
                className="form-textarea"
                style={{ fontFamily: 'monospace', minHeight: '120px' }}
                disabled={!isSuperAdmin}
                value={drafts[s.settingKey] || ''}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [s.settingKey]: e.target.value }))}
              />
            </div>
          ))}
        </div>
      )}
    </AdminLayout>
  );
}
