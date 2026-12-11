import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { AdminLayout } from './AdminLayout.jsx';
import { StoreSubNav } from './AdminSubNav.jsx';
import {
  createProductVariant,
  getErrorMessage,
  getProductVariants,
  updateProductVariant,
  updateVariantInventory
} from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';

const moneyToCents = (value) => Math.round(Number(value || 0) * 100);
const initialDraft = { sku: '', barcode: '', price: '', discountPrice: '', stockQuantity: '0', lowStockThreshold: '10', maxPerOrder: '99', attributeValues: {} };

function attributesLabel(variant) {
  return variant.attributes?.length
    ? variant.attributes.map((attribute) => `${attribute.name}: ${typeof attribute.value === 'object' ? `${attribute.value.value} ${attribute.value.unit || ''}` : attribute.value}`).join(' · ')
    : 'Standard option';
}

export function ProductVariantManagement() {
  const { id: productId } = useParams();
  const { hasAnyPermission, isSuperAdmin, role } = useAuth();
  const canWrite = hasAnyPermission('products.write');
  const canAdjust = hasAnyPermission('inventory.adjust');
  const canManagePrice = isSuperAdmin || role === 'store_manager' || hasAnyPermission('prices.approve', 'prices.override');
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(initialDraft);
  const [rowDrafts, setRowDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getProductVariants(productId);
      setData(result);
      setRowDrafts(Object.fromEntries((result.variants || []).map((variant) => [variant.id, {
        price: (variant.priceCents / 100).toFixed(2),
        discountPrice: variant.discountPriceCents == null ? '' : (variant.discountPriceCents / 100).toFixed(2),
        stockQuantity: String(variant.stockQuantity),
        lowStockThreshold: String(variant.lowStockThreshold),
        maxPerOrder: String(variant.maxPerOrder)
      }])));
      setError('');
    } catch (err) { setError(getErrorMessage(err, 'Could not load product variations.')); }
    finally { setLoading(false); }
  }, [productId]);

  useEffect(() => { reload(); }, [reload]);

  function setAttributeValue(attributeId, value) {
    setDraft((current) => ({ ...current, attributeValues: { ...current.attributeValues, [attributeId]: value } }));
  }

  async function createVariant(event) {
    event.preventDefault();
    setSaving(true); setError(''); setNotice('');
    const attributeValues = {};
    for (const definition of data?.attributes || []) {
      const value = draft.attributeValues[definition.id];
      if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) continue;
      if (definition.type === 'boolean') attributeValues[definition.id] = value === true || value === 'true';
      else if (definition.type === 'number') attributeValues[definition.id] = Number(value);
      else if (definition.type === 'decimal') attributeValues[definition.id] = Number(value);
      else if (definition.type === 'measurement') attributeValues[definition.id] = { value: Number(value), unit: definition.unit || '' };
      else attributeValues[definition.id] = value;
    }
    try {
      await createProductVariant(productId, {
        sku: draft.sku.trim(), barcode: draft.barcode.trim() || null,
        priceCents: moneyToCents(draft.price),
        discountPriceCents: draft.discountPrice === '' ? null : moneyToCents(draft.discountPrice),
        stockQuantity: canAdjust ? Number(draft.stockQuantity) : 0,
        lowStockThreshold: Number(draft.lowStockThreshold), maxPerOrder: Number(draft.maxPerOrder),
        attributeValues
      });
      setDraft(initialDraft);
      setNotice('Product variation created.');
      await reload();
    } catch (err) { setError(getErrorMessage(err, 'Could not create this variation.')); }
    finally { setSaving(false); }
  }

  async function savePrice(variant) {
    const row = rowDrafts[variant.id];
    setSaving(true); setError(''); setNotice('');
    try {
      await updateProductVariant(variant.id, {
        priceCents: moneyToCents(row.price),
        discountPriceCents: row.discountPrice === '' ? null : moneyToCents(row.discountPrice),
        maxPerOrder: Number(row.maxPerOrder)
      });
      setNotice(`Pricing saved for ${variant.sku}.`);
      await reload();
    } catch (err) { setError(getErrorMessage(err, 'Could not update variation pricing.')); }
    finally { setSaving(false); }
  }

  async function saveStock(variant) {
    const row = rowDrafts[variant.id];
    setSaving(true); setError(''); setNotice('');
    try {
      await updateVariantInventory(variant.id, {
        stockQuantity: Number(row.stockQuantity),
        lowStockThreshold: Number(row.lowStockThreshold),
        movementType: Number(row.stockQuantity) > variant.stockQuantity ? 'Incoming' : 'Adjustment',
        reason: 'Variation stock update from product management'
      });
      setNotice(`Stock saved for ${variant.sku}.`);
      await reload();
    } catch (err) { setError(getErrorMessage(err, 'Could not update variation stock.')); }
    finally { setSaving(false); }
  }

  const patchRow = (variantId, key, value) => setRowDrafts((current) => ({ ...current, [variantId]: { ...current[variantId], [key]: value } }));

  return (
    <AdminLayout title="Product Variations & Pricing">
      <title>Product Variations | Operations Portal</title>
      <StoreSubNav />
      <p><Link to="/admin/products" className="link-primary">&larr; Back to products</Link></p>
      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success" role="status">{notice}</div>}
      {loading || !data ? <div className="admin-skeleton" style={{ height: 220 }} /> : (
        <>
          <div className="admin-card product-variant-heading"><h2>{data.product.name}</h2><p>Category: {data.product.categoryId || 'Uncategorized'}. Each variation has its own SKU, price and stock ledger.</p></div>
          {canWrite && <section className="admin-card">
            <h2>Add a variation</h2>
            {(data.attributes || []).length === 0 && <p className="admin-help-text">No attributes are assigned to this product category. You can still create a standard SKU variation.</p>}
            <form className="admin-form-grid" onSubmit={createVariant}>
              <label>SKU<input required value={draft.sku} onChange={(e) => setDraft({ ...draft, sku: e.target.value })} /></label>
              <label>Barcode (optional)<input value={draft.barcode} onChange={(e) => setDraft({ ...draft, barcode: e.target.value })} /></label>
              <label>Price<input required type="number" min="0" step="0.01" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} /></label>
              <label>Discount price (optional)<input type="number" min="0" step="0.01" value={draft.discountPrice} onChange={(e) => setDraft({ ...draft, discountPrice: e.target.value })} /></label>
              {canAdjust && <label>Initial stock<input type="number" min="0" step="1" value={draft.stockQuantity} onChange={(e) => setDraft({ ...draft, stockQuantity: e.target.value })} /></label>}
              <label>Low-stock threshold<input type="number" min="0" value={draft.lowStockThreshold} onChange={(e) => setDraft({ ...draft, lowStockThreshold: e.target.value })} /></label>
              <label>Maximum per order<input type="number" min="1" max="99" value={draft.maxPerOrder} onChange={(e) => setDraft({ ...draft, maxPerOrder: e.target.value })} /></label>
              {(data.attributes || []).map((attribute) => (
                <label key={attribute.id}>{attribute.name}{attribute.isRequired ? ' *' : ''}{attribute.unit ? ` (${attribute.unit})` : ''}
                  {attribute.type === 'select' ? <select required={attribute.isRequired} value={draft.attributeValues[attribute.id] || ''} onChange={(e) => setAttributeValue(attribute.id, e.target.value)}><option value="">Choose…</option>{attribute.options.map((option) => <option key={option} value={option}>{option}</option>)}</select>
                    : attribute.type === 'multi_select' ? <select multiple required={attribute.isRequired} value={draft.attributeValues[attribute.id] || []} onChange={(e) => setAttributeValue(attribute.id, [...e.target.selectedOptions].map((option) => option.value))}>{attribute.options.map((option) => <option key={option} value={option}>{option}</option>)}</select>
                      : attribute.type === 'boolean' ? <select required={attribute.isRequired} value={draft.attributeValues[attribute.id] ?? ''} onChange={(e) => setAttributeValue(attribute.id, e.target.value === '' ? '' : e.target.value === 'true')}><option value="">Choose…</option><option value="true">Yes</option><option value="false">No</option></select>
                        : <input required={attribute.isRequired} type={['number', 'decimal', 'measurement'].includes(attribute.type) ? 'number' : 'text'} step={attribute.type === 'number' ? '1' : attribute.type === 'text' ? undefined : 'any'} value={draft.attributeValues[attribute.id] ?? ''} onChange={(e) => setAttributeValue(attribute.id, e.target.value)} />}
                </label>
              ))}
              <button className="admin-btn admin-btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Create variation'}</button>
            </form>
          </section>}
          <section className="admin-card">
            <h2>Existing variations</h2>
            {data.variants.length === 0 ? <div className="admin-empty">No variations have been configured.</div> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>SKU &amp; attributes</th><th>Price</th><th>Discount</th><th>Stock</th><th>Threshold</th><th>Actions</th></tr></thead><tbody>
              {data.variants.map((variant) => <tr key={variant.id}>
                <td><strong>{variant.sku}</strong><div className="admin-help-text">{attributesLabel(variant)}</div></td>
                <td><input aria-label={`Price for ${variant.sku}`} type="number" min="0" step="0.01" disabled={!canManagePrice} value={rowDrafts[variant.id]?.price ?? ''} onChange={(e) => patchRow(variant.id, 'price', e.target.value)} /></td>
                <td><input aria-label={`Discount price for ${variant.sku}`} type="number" min="0" step="0.01" disabled={!canManagePrice} value={rowDrafts[variant.id]?.discountPrice ?? ''} onChange={(e) => patchRow(variant.id, 'discountPrice', e.target.value)} /></td>
                <td>{canAdjust ? <input aria-label={`Stock for ${variant.sku}`} type="number" min="0" step="1" value={rowDrafts[variant.id]?.stockQuantity ?? ''} onChange={(e) => patchRow(variant.id, 'stockQuantity', e.target.value)} /> : `${variant.stockQuantity} (${variant.availabilityStatus})`}</td>
                <td>{canAdjust ? <input aria-label={`Low stock threshold for ${variant.sku}`} type="number" min="0" step="1" value={rowDrafts[variant.id]?.lowStockThreshold ?? ''} onChange={(e) => patchRow(variant.id, 'lowStockThreshold', e.target.value)} /> : variant.lowStockThreshold}</td>
                <td className="variant-actions">{canWrite && canManagePrice && <button className="admin-btn admin-btn-secondary" disabled={saving} onClick={() => savePrice(variant)}>Save price</button>}{canAdjust && <button className="admin-btn admin-btn-primary" disabled={saving} onClick={() => saveStock(variant)}>Save stock</button>}</td>
              </tr>)}
            </tbody></table></div>}
          </section>
          {!canWrite && <div className="admin-help-text">Read-only view. Product changes require product management permission.</div>}
        </>
      )}
    </AdminLayout>
  );
}
