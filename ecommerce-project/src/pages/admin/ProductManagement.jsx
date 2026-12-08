import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AdminLayout } from './AdminLayout.jsx';
import { StoreSubNav } from './AdminSubNav.jsx';
import {
  getAdminProducts,
  getAdminCategories,
  deleteAdminProduct,
  getErrorMessage
} from '../../api.js';

function formatMoney(cents) {
  return `$${((cents || 0) / 100).toFixed(2)}`;
}

export function ProductManagement() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminProducts({
        search: search.trim(),
        categoryId,
        stock: stockFilter,
        status: statusFilter,
        page,
        limit: 12
      });
      setProducts(res.products || []);
      setTotalPages(res.totalPages || 1);
      setTotal(res.total || 0);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load products.'));
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, stockFilter, statusFilter, page]);

  useEffect(() => {
    getAdminCategories().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  async function handleConfirmDelete() {
    if (!confirmTarget || deleting) return;
    setDeleting(true);
    setError('');
    setNotice('');
    try {
      const res = await deleteAdminProduct(confirmTarget.id);
      setNotice(res.message || 'Product updated.');
      setConfirmTarget(null);
      await loadProducts();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete product.'));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AdminLayout title="Product Management">
      <title>Products | Admin Dashboard</title>
      <StoreSubNav />

      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success" role="status">{notice}</div>}

      <div className="admin-card">
        <div className="admin-toolbar">
          <div className="admin-filters">
            <input
              type="text"
              className="admin-input"
              placeholder="Search name or keyword..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
            <select
              className="admin-select"
              value={categoryId}
              onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              className="admin-select"
              value={stockFilter}
              onChange={(e) => { setStockFilter(e.target.value); setPage(1); }}
            >
              <option value="all">All Stock Levels</option>
              <option value="in">In Stock</option>
              <option value="low">Low Stock</option>
              <option value="out">Out of Stock</option>
            </select>
            <select
              className="admin-select"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            >
              <option value="all">All Visibility</option>
              <option value="active">Active</option>
              <option value="inactive">Archived</option>
            </select>
          </div>

          <Link to="/admin/products/new" className="admin-btn admin-btn-primary">
            + Add Product
          </Link>
        </div>

        {loading ? (
          <div className="admin-skeleton" style={{ height: '240px' }} />
        ) : products.length === 0 ? (
          <div className="admin-empty">No products match the current filters.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Image</th>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <img
                        className="admin-thumb"
                        src={`/${String(p.image || '').replace(/^\//, '')}`}
                        alt={p.name}
                      />
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.name}</div>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>
                        {(p.keywords || []).slice(0, 4).join(', ')}
                      </div>
                    </td>
                    <td>{p.category?.name || 'Uncategorized'}</td>
                    <td>{formatMoney(p.priceCents)}</td>
                    <td>
                      <span
                        className={`admin-badge ${
                          p.stockQuantity === 0
                            ? 'badge-red'
                            : p.stockQuantity <= p.lowStockThreshold
                              ? 'badge-yellow'
                              : 'badge-green'
                        }`}
                      >
                        {p.stockQuantity}
                      </span>
                    </td>
                    <td>
                      <span className={`admin-badge ${p.isActive ? 'badge-green' : 'badge-gray'}`}>
                        {p.isActive ? 'Active' : 'Archived'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <Link
                          to={`/admin/products/${p.id}/edit`}
                          className="admin-btn admin-btn-secondary"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          className="admin-btn admin-btn-danger"
                          onClick={() => setConfirmTarget(p)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="admin-pagination">
          <span>Showing {products.length} of {total} products</span>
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

      {confirmTarget && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <div className="admin-modal">
            <h3>Delete Product</h3>
            <p style={{ color: '#475569', fontSize: '14px', lineHeight: 1.5 }}>
              Are you sure you want to remove <strong>{confirmTarget.name}</strong>? If this product has historical orders, it will be safely archived instead of deleted so past order records remain intact.
            </p>
            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-btn admin-btn-secondary"
                disabled={deleting}
                onClick={() => setConfirmTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-danger"
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                {deleting ? 'Processing...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
