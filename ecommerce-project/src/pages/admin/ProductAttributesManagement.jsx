import { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import { StoreSubNav } from './AdminSubNav.jsx';
import { getAdminCategories, getErrorMessage, getProductAttributes, saveProductAttribute } from '../../api.js';

const emptyForm = { name: '', description: '', type: 'select', unit: '', options: '', categoryAssignments: [], isActive: true };
const needsOptions = (type) => type === 'select' || type === 'multi_select';

export function ProductAttributesManagement() {
  const [attributes, setAttributes] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [definitions, categoryRows] = await Promise.all([
        getProductAttributes({ includeInactive: true }), getAdminCategories()
      ]);
      setAttributes(Array.isArray(definitions) ? definitions : []);
      setCategories(Array.isArray(categoryRows) ? categoryRows : []);
      setError('');
    } catch (err) { setError(getErrorMessage(err, 'Could not load product attributes.')); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  function edit(attribute) {
    setEditingId(attribute.id);
    setForm({
      name: attribute.name,
      description: attribute.description || '',
      type: attribute.type,
      unit: attribute.unit || '',
      options: (attribute.options || []).join(', '),
      isActive: attribute.isActive,
      categoryAssignments: (attribute.categories || []).map((category) => ({
        categoryId: category.id,
        isRequired: Boolean(category.CategoryProductAttribute?.isRequired),
        sortOrder: category.CategoryProductAttribute?.sortOrder || 0
      }))
    });
    setNotice('');
  }

  function toggleCategory(categoryId) {
    const exists = form.categoryAssignments.some((entry) => entry.categoryId === categoryId);
    setForm((current) => ({
      ...current,
      categoryAssignments: exists
        ? current.categoryAssignments.filter((entry) => entry.categoryId !== categoryId)
        : [...current.categoryAssignments, { categoryId, isRequired: false, sortOrder: current.categoryAssignments.length }]
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true); setError(''); setNotice('');
    try {
      await saveProductAttribute(editingId || null, {
        name: form.name,
        description: form.description,
        type: form.type,
        unit: form.unit,
        options: needsOptions(form.type) ? form.options.split(',').map((value) => value.trim()).filter(Boolean) : [],
        isActive: form.isActive,
        categoryAssignments: form.categoryAssignments
      });
      setForm(emptyForm);
      setEditingId('');
      setNotice(editingId ? 'Product attribute updated.' : 'Product attribute created.');
      await load();
    } catch (err) { setError(getErrorMessage(err, 'Could not save this attribute.')); }
    finally { setSaving(false); }
  }

  return (
    <AdminLayout title="Category Product Attributes">
      <title>Product Attributes | Operations Portal</title>
      <StoreSubNav />
      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success" role="status">{notice}</div>}
      <div className="delivery-config-grid">
        <section className="admin-card">
          <h2>{editingId ? 'Edit attribute' : 'Create an attribute'}</h2>
          <p className="admin-help-text">Attributes are assigned by category. Variants in each category use only those specifications.</p>
          <form className="admin-form-grid" onSubmit={handleSubmit}>
            <label>Name<input required minLength="2" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label>Type<select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{['text', 'number', 'decimal', 'boolean', 'select', 'multi_select', 'measurement'].map((type) => <option value={type} key={type}>{type.replace('_', ' ')}</option>)}</select></label>
            <label>Unit (optional)<input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="cm, kg, GB…" /></label>
            <label>Description<input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
            {needsOptions(form.type) && <label className="admin-field-full">Allowed values (comma separated)<input required value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} placeholder="Small, Medium, Large" /></label>}
            <fieldset className="delivery-weekdays admin-field-full"><legend>Categories</legend>{categories.map((category) => {
              const assignment = form.categoryAssignments.find((entry) => entry.categoryId === category.id);
              return <div className="attribute-category-row" key={category.id}>
                <label><input type="checkbox" checked={Boolean(assignment)} onChange={() => toggleCategory(category.id)} />{category.name}</label>
                {assignment && <label><input type="checkbox" checked={assignment.isRequired} onChange={(e) => setForm((current) => ({ ...current, categoryAssignments: current.categoryAssignments.map((entry) => entry.categoryId === category.id ? { ...entry, isRequired: e.target.checked } : entry) }))} />Required</label>}
              </div>;
            })}</fieldset>
            <label><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />Attribute is active</label>
            <button className="admin-btn admin-btn-primary" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save attribute' : 'Create attribute'}</button>
            {editingId && <button type="button" className="admin-btn admin-btn-secondary" onClick={() => { setEditingId(''); setForm(emptyForm); }}>Cancel</button>}
          </form>
        </section>
        <section className="admin-card">
          <h2>Existing attributes</h2>
          {loading ? <div className="admin-skeleton" style={{ height: 200 }} /> : attributes.length === 0 ? <div className="admin-empty">No product attributes have been defined.</div> : (
            <div className="delivery-config-list">{attributes.map((attribute) => <article className="delivery-config-row" key={attribute.id}>
              <div><strong>{attribute.name}{attribute.isActive ? '' : ' · inactive'}</strong><span>{attribute.type}{attribute.unit ? ` · ${attribute.unit}` : ''}{attribute.options?.length ? ` · ${attribute.options.join(', ')}` : ''}</span><span>Categories: {(attribute.categories || []).map((category) => category.name).join(', ')}</span></div>
              <button className="admin-btn admin-btn-secondary" type="button" onClick={() => edit(attribute)}>Edit</button>
            </article>)}</div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
