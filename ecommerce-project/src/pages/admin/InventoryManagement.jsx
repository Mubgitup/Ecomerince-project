import { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import { StoreSubNav } from './AdminSubNav.jsx';
import { getAdminInventory, updateAdminInventory, getErrorMessage } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';

export function InventoryManagement() {
  const { hasAnyPermission } = useAuth();
  const canAdjust = hasAnyPermission('inventory.adjust');

  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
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
      setMovements(res.movements || []);
      const nextDrafts = {};
      list.forEach((p) => {
        nextDrafts[p.id] = {
          stockQuantity: String(p.stockQuantity),
          lowStockThreshold: String(p.lowStockThreshold),
          movementType: 'Adjustment',
          reason: ''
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
      await updateAdminInventory(product.id, {
        stockQuantity,
        lowStockThreshold,
        movementType: draft.movementType || 'Adjustment',
        reason: draft.reason || `${draft.movementType || 'Adjustment'} update`
      });
      setNotice(`Updated stock for "${product.name}" to ${stockQuantity}.`);
      await loadInventory();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update inventory.'));
    } finally {
      setSavingId(null);
    }
  }

  return (
    <AdminLayout title="Inventory & Stock Movements">
      <title>Inventory | Operations Portal</title>
      <StoreSubNav />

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
                  <th>Status</th>
                  <th>Stock</th>
                  <th>Threshold</th>
                  {canAdjust && <th>Type</th>}
                  {canAdjust && <th>Reason</th>}
                  {canAdjust && <th>Save</th>}
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const isOut = p.stockQuantity === 0;
                  const isLow = !isOut && p.stockQuantity <= p.lowStockThreshold;
                  return (
                    <tr key={p.id}>
                      <td style={{ fontWeight: 600 }}>{p.name}</td>
                      <td>
                        <span className={`admin-badge ${isOut ? 'badge-red' : isLow ? 'badge-yellow' : 'badge-green'}`}>
                          {p.availabilityStatus || (isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock')}
                        </span>
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          disabled={!canAdjust}
                          className="admin-input"
                          style={{ width: '80px' }}
                          value={drafts[p.id]?.stockQuantity ?? '0'}
                          onChange={(e) => handleDraftChange(p.id, 'stockQuantity', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          disabled={!canAdjust}
                          className="admin-input"
                          style={{ width: '75px' }}
                          value={drafts[p.id]?.lowStockThreshold ?? '10'}
                          onChange={(e) => handleDraftChange(p.id, 'lowStockThreshold', e.target.value)}
                        />
                      </td>
                      {canAdjust && (
                        <td>
                          <select
                            className="admin-select"
                            style={{ fontSize: '12px', padding: '6px' }}
                            value={drafts[p.id]?.movementType || 'Adjustment'}
                            onChange={(e) => handleDraftChange(p.id, 'movementType', e.target.value)}
                          >
                            <option value="Adjustment">Adjustment</option>
                            <option value="Incoming">Incoming Stock</option>
                            <option value="Return">Customer Return</option>
                            <option value="Damaged">Damaged Goods</option>
                            <option value="Expired">Expired Stock</option>
                            <option value="Missing">Missing Stock</option>
                          </select>
                        </td>
                      )}
                      {canAdjust && (
                        <td>
                          <input
                            type="text"
                            className="admin-input"
                            style={{ width: '130px', fontSize: '12px', padding: '6px' }}
                            placeholder="Reason..."
                            value={drafts[p.id]?.reason || ''}
                            onChange={(e) => handleDraftChange(p.id, 'reason', e.target.value)}
                          />
                        </td>
                      )}
                      {canAdjust && (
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
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="admin-card">
        <h3 className="admin-card-title" style={{ marginBottom: '14px' }}>Recent Inventory Movements</h3>
        {movements.length === 0 ? (
          <div className="admin-empty">No stock movements recorded yet.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Product</th><th>Type</th><th>Delta</th><th>Before &rarr; After</th><th>Actor</th><th>Reason</th><th>Time</th></tr></thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td>{m.product?.name}</td>
                    <td><span className="admin-badge badge-blue">{m.movementType}</span></td>
                    <td><strong>{m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}</strong></td>
                    <td>{m.previousStock} &rarr; {m.newStock}</td>
                    <td>{m.actor?.fullName || 'System'}</td>
                    <td>{m.reason || '—'}</td>
                    <td style={{ fontSize: '12px' }}>{new Date(m.createdAt).toLocaleString()}</td>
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
