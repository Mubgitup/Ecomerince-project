import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AdminLayout } from './AdminLayout.jsx';
import { StoreSubNav } from './AdminSubNav.jsx';
import {
  getAdminCategories,
  getAdminProduct,
  createAdminProduct,
  updateAdminProduct,
  getErrorMessage
} from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';

export function ProductForm() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { isSuperAdmin, hasAnyPermission } = useAuth();
  const canEditPriceDirectly = !isEditing || isSuperAdmin || hasAnyPermission('prices.approve', 'prices.override');
  const canAdjustInventory = isSuperAdmin || hasAnyPermission('inventory.adjust');

  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [description, setDescription] = useState('');
  const [priceDollars, setPriceDollars] = useState('');
  const [discountPriceDollars, setDiscountPriceDollars] = useState('');
  const [stockQuantity, setStockQuantity] = useState('50');
  const [lowStockThreshold, setLowStockThreshold] = useState('10');
  const [availabilityStatus, setAvailabilityStatus] = useState('In Stock');
  const [allowBackorder, setAllowBackorder] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [keywords, setKeywords] = useState('');
  const [imagePath, setImagePath] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getAdminCategories().then(setCategories).catch(() => {});

    if (isEditing) {
      setLoading(true);
      getAdminProduct(id)
        .then((found) => {
          setName(found.name || '');
          setBrand(found.brand || '');
          setDescription(found.description || '');
          setPriceDollars(((found.priceCents || 0) / 100).toFixed(2));
          setDiscountPriceDollars(
            found.discountPriceCents !== null && found.discountPriceCents !== undefined
              ? (found.discountPriceCents / 100).toFixed(2)
              : ''
          );
          setStockQuantity(String(found.stockQuantity ?? 0));
          setLowStockThreshold(String(found.lowStockThreshold ?? 10));
          setAvailabilityStatus(found.availabilityStatus || 'In Stock');
          setAllowBackorder(Boolean(found.allowBackorder));
          setCategoryId(found.categoryId || '');
          setKeywords(Array.isArray(found.keywords) ? found.keywords.join(', ') : '');
          setImagePath(found.image || '');
          setPreviewUrl(found.image ? `/${String(found.image).replace(/^\//, '')}` : '');
          setIsActive(Boolean(found.isActive));
        })
        .catch((err) => setError(getErrorMessage(err, 'Failed to load product.')))
        .finally(() => setLoading(false));
    }
  }, [id, isEditing]);

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Only JPG, PNG, and WEBP images are allowed.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Image size must be 2MB or less.');
      return;
    }
    setError('');
    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (name.trim().length < 2) {
      setError('Product name must be at least 2 characters.');
      return;
    }

    const parsedDollars = Number(priceDollars);
    if (Number.isNaN(parsedDollars) || parsedDollars < 0) {
      setError('Price must be 0 or greater.');
      return;
    }
    const priceCents = Math.round(parsedDollars * 100);

    const parsedDisc = discountPriceDollars.trim() === '' ? null : Number(discountPriceDollars);
    if (parsedDisc !== null && (Number.isNaN(parsedDisc) || parsedDisc < 0)) {
      setError('Discount price must be 0 or greater.');
      return;
    }

    const parsedStock = Number(stockQuantity);
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      setError('Stock quantity must be a whole number 0 or greater.');
      return;
    }

    const parsedThreshold = Number(lowStockThreshold);
    if (!Number.isInteger(parsedThreshold) || parsedThreshold < 0) {
      setError('Low-stock threshold must be a whole number 0 or greater.');
      return;
    }

    if (!imageFile && !imagePath.trim()) {
      setError('Please upload a product image or provide an existing image path.');
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('name', name.trim());
      formData.append('brand', brand.trim());
      formData.append('description', description.trim());
      if (canEditPriceDirectly) {
        formData.append('priceCents', String(priceCents));
        formData.append('discountPriceCents', parsedDisc === null ? '' : String(Math.round(parsedDisc * 100)));
      }
      if (canAdjustInventory) {
        formData.append('stockQuantity', String(parsedStock));
      }
      formData.append('lowStockThreshold', String(parsedThreshold));
      formData.append('availabilityStatus', availabilityStatus);
      if (isSuperAdmin) {
        formData.append('allowBackorder', String(allowBackorder));
      }
      formData.append('categoryId', categoryId);
      formData.append('keywords', keywords.trim());
      formData.append('isActive', String(isActive));
      if (imageFile) {
        formData.append('imageFile', imageFile);
      } else {
        formData.append('image', imagePath.trim());
      }

      if (isEditing) {
        await updateAdminProduct(id, formData);
      } else {
        await createAdminProduct(formData);
      }
      navigate('/admin/products');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save product.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminLayout title={isEditing ? 'Edit Product' : 'Add Product'}>
      <title>{isEditing ? 'Edit Product' : 'Add Product'} | Operations Portal</title>
      <StoreSubNav />

      <div style={{ marginBottom: '14px' }}>
        <Link to="/admin/products" className="auth-link">&larr; Back to Products</Link>
      </div>

      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}

      <div className="admin-card" style={{ maxWidth: '860px' }}>
        {loading ? (
          <div className="admin-skeleton" style={{ height: '260px' }} />
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <div className="admin-form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="pf-name">Product Name</label>
                <input id="pf-name" className="form-input" type="text" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="pf-brand">Brand (optional)</label>
                <input id="pf-brand" className="form-input" type="text" value={brand} onChange={(e) => setBrand(e.target.value)} />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="pf-price">
                  Regular Price (USD) {!canEditPriceDirectly && '(Propose changes in Price Control)'}
                </label>
                <input
                  id="pf-price"
                  className="form-input"
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={!canEditPriceDirectly}
                  value={priceDollars}
                  onChange={(e) => setPriceDollars(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="pf-disc">Discount Price (USD, optional)</label>
                <input
                  id="pf-disc"
                  className="form-input"
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={!canEditPriceDirectly}
                  value={discountPriceDollars}
                  onChange={(e) => setDiscountPriceDollars(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="pf-category">Category</label>
                <select id="pf-category" className="form-select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="">Uncategorized</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="pf-avail">Availability Status</label>
                <select id="pf-avail" className="form-select" value={availabilityStatus} onChange={(e) => setAvailabilityStatus(e.target.value)}>
                  <option value="In Stock">In Stock</option>
                  <option value="Low Stock">Low Stock</option>
                  <option value="Out of Stock">Out of Stock</option>
                  <option value="Coming Soon">Coming Soon</option>
                  <option value="Discontinued">Discontinued</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="pf-stock">Stock Quantity</label>
                <input id="pf-stock" className="form-input" type="number" min="0" step="1" value={stockQuantity} onChange={(e) => setStockQuantity(e.target.value)} required disabled={!canAdjustInventory} />
                {!canAdjustInventory && <p className="admin-help-text">Stock changes require inventory adjustment permission. Use Inventory Management.</p>}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="pf-threshold">Low-Stock Alert Threshold</label>
                <input id="pf-threshold" className="form-input" type="number" min="0" step="1" value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value)} required />
              </div>

              <div className="form-field admin-form-full">
                <label className="form-label" htmlFor="pf-desc">Description</label>
                <textarea id="pf-desc" className="form-textarea" value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>

              <div className="form-field admin-form-full">
                <label className="form-label" htmlFor="pf-keywords">Search Keywords (comma-separated)</label>
                <input id="pf-keywords" className="form-input" type="text" value={keywords} onChange={(e) => setKeywords(e.target.value)} />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="pf-file">Upload Product Image (JPG/PNG/WEBP, max 2MB)</label>
                <input id="pf-file" className="form-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="pf-imgpath">Or Existing Image Path</label>
                <input
                  id="pf-imgpath"
                  className="form-input"
                  type="text"
                  value={imagePath}
                  onChange={(e) => {
                    setImagePath(e.target.value);
                    if (!imageFile && e.target.value.trim()) {
                      setPreviewUrl(`/${e.target.value.trim().replace(/^\//, '')}`);
                    }
                  }}
                />
              </div>

              {previewUrl && (
                <div className="form-field admin-form-full">
                  <span className="form-label">Image Preview</span>
                  <img src={previewUrl} alt="Preview" style={{ width: '120px', height: '120px', objectFit: 'contain', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '6px' }} />
                </div>
              )}

              <div className="form-field admin-form-full">
                <label className="checkbox-label">
                  <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                  <span>Product is active and visible on the storefront</span>
                </label>
                {isSuperAdmin && (
                  <label className="checkbox-label" style={{ marginTop: '8px' }}>
                    <input type="checkbox" checked={allowBackorder} onChange={(e) => setAllowBackorder(e.target.checked)} />
                    <span>Allow backorders when stock is 0 (Owner override)</span>
                  </label>
                )}
              </div>
            </div>

            <div style={{ marginTop: '20px', display: 'flex', gap: '10px' }}>
              <button type="submit" className="admin-btn admin-btn-primary" disabled={saving}>
                {saving ? 'Saving...' : isEditing ? 'Update Product' : 'Create Product'}
              </button>
              <Link to="/admin/products" className="admin-btn admin-btn-secondary">Cancel</Link>
            </div>
          </form>
        )}
      </div>
    </AdminLayout>
  );
}
