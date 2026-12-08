import { useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import { StoreSubNav } from './AdminSubNav.jsx';
import { getAdminCategories, createAdminCategory, getErrorMessage } from '../../api.js';

export function CategoryManagement() {
  const [categories, setCategories] = useState([]);
  const [newName, setNewName] = useState('');
  const [parentId, setParentId] = useState('');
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
      await createAdminCategory({
        name: newName.trim(),
        parentId: parentId || null
      });
      setNewName('');
      setParentId('');
      setSuccess(parentId ? 'Subcategory created successfully.' : 'Category created successfully.');
      await loadCategories();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create category.'));
    } finally {
      setSaving(false);
    }
  }

  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <AdminLayout title="Categories & Subcategories">
      <title>Categories | Operations Portal</title>
      <StoreSubNav />

      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {success && <div className="auth-alert auth-alert-success" role="status">{success}</div>}

      <div className="admin-card" style={{ maxWidth: '820px' }}>
        <form onSubmit={handleAdd} style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap' }}>
          <input
            type="text"
            className="admin-input"
            style={{ flex: 1, minWidth: '220px' }}
            placeholder="Category or subcategory name..."
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <select
            className="admin-select"
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
          >
            <option value="">Top-Level Category</option>
            {categories.filter((c) => !c.parentId).map((c) => (
              <option key={c.id} value={c.id}>Subcategory of: {c.name}</option>
            ))}
          </select>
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
                  <th>Type</th>
                  <th>Slug</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 600 }}>{c.name}</td>
                    <td>
                      {c.parentId ? (
                        <span className="admin-badge badge-blue">
                          Subcategory of {categoryMap.get(c.parentId) || 'Parent'}
                        </span>
                      ) : (
                        <span className="admin-badge badge-green">Primary</span>
                      )}
                    </td>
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
