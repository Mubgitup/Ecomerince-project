import { useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import { getAdminCategories, createAdminCategory, getErrorMessage } from '../../api.js';

export function CategoryManagement() {
  const [categories, setCategories] = useState([]);
  const [newName, setNewName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadCategories() {
    setLoading(true);
    try {
      const data = await getAdminCategories();
      setCategories(data || []);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load categories.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCategories();
  }, []);

  async function handleAdd(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (newName.trim().length < 2) {
      setError('Category name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      await createAdminCategory(newName.trim());
      setNewName('');
      setSuccess('Category created successfully.');
      await loadCategories();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create category.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminLayout title="Categories">
      <title>Categories | Admin Dashboard</title>

      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {success && <div className="auth-alert auth-alert-success" role="status">{success}</div>}

      <div className="admin-card" style={{ maxWidth: '720px' }}>
        <form onSubmit={handleAdd} style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap' }}>
          <input
            type="text"
            className="admin-input"
            style={{ flex: 1, minWidth: '220px' }}
            placeholder="New category name (e.g. Electronics)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit" className="admin-btn admin-btn-primary" disabled={saving}>
            {saving ? 'Adding...' : 'Add Category'}
          </button>
        </form>

        {loading ? (
          <div className="admin-skeleton" style={{ height: '160px' }} />
        ) : categories.length === 0 ? (
          <div className="admin-empty">No categories yet.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Slug</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 600 }}>{c.name}</td>
                    <td><code>{c.slug}</code></td>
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
