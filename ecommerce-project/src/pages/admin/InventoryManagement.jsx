import { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import { getAdminInventory, updateAdminInventory, getErrorMessage } from '../../api.js';

export function InventoryManagement() {
  const [products, setProducts] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadInventory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminInventory({ search: search.trim(), filter });
      const list = res.products || [];
      setProducts(list);
      const nextDrafts = {};
      list.forEach((p) => {
        nextDrafts[p.id] = {
          stockQuantity: String(p.stockQuantity),
          lowStockThreshold: String(p.lowStockThreshold)
        };
      });
      setDrafts(nextDrafts);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load inventory.'));
    } finally {
      setLoading(false);
    }
  }, [search, filter]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  function handleDraftChange(id, field, value) {
    setDrafts((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        [field]: value
      }
    }));
  }

  async function handleSaveRow(product) {
    const draft = drafts[product.id];
    const stockQuantity = Number(draft?.stockQuantity);
    const lowStockThreshold = Number(draft?.lowStockThreshold);

    if (!Number.isInteger(stockQuantity) || stockQuantity < 0) {
      setError(`Stock for "${product.name}" must be a whole number 0 or greater.`);
      return;
    }
    if (!Number.isInteger(lowStockThreshold) || lowStockThreshold < 0) {
      setError(`Threshold for "${product.name}" must be a whole number 0 or greater.`);
      return;
    }

    setError('');
    setNotice('');
    setSavingId(product.id);
    try {
      await updateAdminInventory(product.id, { stockQuantity, lowStockThreshold });
      setNotice(`Updated stock for "${product.name}" to ${stockQuantity}.`);
      await loadInventory();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update inventory.'));
    } finally {
      setSavingId(null);
    }
  }

  return (
    <AdminLayout title="Inventory Management">
      <title>Inventory | Admin Dashboard</title>

      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success" role="status">{notice}</div>}

      <div className="admin-card">
        <div className="admin-toolbar">
          <div className="admin-filters">
            <input
              type="text"
              className="admin-input"
              placeholder="Search products..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="admin-select"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">All Products</option>
              <option value="low">Low Stock Alerts</option>
              <option value="out">Out of Stock</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="admin-skeleton" style={{ height: '240px' }} />
        ) : products.length === 0 ? (
          <div className="admin-empty">No matching inventory records found.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Stock Quantity</th>
                  <th>Low-Stock Threshold</th>
                  <th>Save</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const isOut = p.stockQuantity === 0;
                  const isLow = !isOut && p.stockQuantity <= p.lowStockThreshold;
                  return (
                    <tr key={p.id}>
                      <td style={{ fontWeight: 600 }}>{p.name}</td>
                      <td>{p.category?.name || 'Uncategorized'}</td>
                      <td>
                        <span className={`admin-badge ${isOut ? 'badge-red' : isLow ? 'badge-yellow' : 'badge-green'}`}>
                          {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'Healthy'}
                        </span>
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          className="admin-input"
                          style={{ width: '90px' }}
                          value={drafts[p.id]?.stockQuantity ?? '0'}
                          onChange={(e) => handleDraftChange(p.id, 'stockQuantity', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          className="admin-input"
                          style={{ width: '90px' }}
                          value={drafts[p.id]?.lowStockThreshold ?? '10'}
                          onChange={(e) => handleDraftChange(p.id, 'lowStockThreshold', e.target.value)}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="admin-btn admin-btn-primary"
                          disabled={savingId === p.id}
                          onClick={() => handleSaveRow(p)}
                        >
                          {savingId === p.id ? 'Saving...' : 'Update'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
