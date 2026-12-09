import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
  getWebsiteEditorData,
  getWebsiteHistory,
  getWebsitePreview,
  getErrorMessage,
  publishWebsiteContent,
  restoreWebsiteVersion,
  saveWebsiteDraft,
  uploadWebsiteImage
} from '../../api.js';
import { AdminLayout } from './AdminLayout.jsx';
import './WebsiteManagement.css';

const PAGE_KEYS = [
  ['about', 'About Us'],
  ['contact', 'Contact Us'],
  ['faq', 'Frequently Asked Questions'],
  ['terms', 'Terms and Conditions'],
  ['privacy', 'Privacy Policy']
];

function Field({ label, children, hint }) {
  return (
    <label className="website-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function WebsiteManagement() {
  const [draft, setDraft] = useState(null);
  const [published, setPublished] = useState(null);
  const [history, setHistory] = useState([]);
  const [permissions, setPermissions] = useState({});
  const [version, setVersion] = useState(0);
  const [publishedAt, setPublishedAt] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getWebsiteEditorData();
      setDraft(data.draft);
      setPublished(data.published);
      setVersion(data.version || 0);
      setPublishedAt(data.publishedAt || null);
      setPermissions({
        canEditBranding: data.canEditBranding,
        canEditNavigation: data.canEditNavigation,
        canEditContent: data.canEditContent,
        canPublish: data.canPublish,
        canViewHistory: data.canViewHistory
      });
      if (data.canViewHistory) {
        const historyData = await getWebsiteHistory();
        setHistory(historyData.publications || []);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load website content.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const currentContent = draft || published;

  function updateSection(section, key, value) {
    setDraft((current) => ({ ...current, [section]: { ...current[section], [key]: value } }));
    setPreview(null);
    setNotice('');
  }

  function updatePage(slug, key, value) {
    setDraft((current) => ({
      ...current,
      pages: { ...current.pages, [slug]: { ...current.pages[slug], [key]: value } }
    }));
    setPreview(null);
    setNotice('');
  }

  function updateList(section, key, index, field, value) {
    const rows = [...(draft?.[section]?.[key] || [])];
    rows[index] = { ...rows[index], [field]: value };
    updateSection(section, key, rows);
  }

  function updateNavigation(index, field, value) {
    const navigation = [...(draft?.navigation || [])];
    navigation[index] = { ...navigation[index], [field]: value };
    setDraft((current) => ({ ...current, navigation }));
    setPreview(null);
  }

  function addListRow(section, key, isExternal = false) {
    const rows = [...(draft?.[section]?.[key] || [])];
    rows.push({ label: '', href: isExternal ? 'https://' : '/', enabled: true });
    updateSection(section, key, rows);
  }

  function removeListRow(section, key, index) {
    updateSection(section, key, (draft?.[section]?.[key] || []).filter((_, rowIndex) => rowIndex !== index));
  }

  async function handleUpload(event, section, field) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const result = await uploadWebsiteImage(file);
      updateSection(section, field, result.imageUrl);
      setNotice('Image uploaded. Save the draft to keep this change.');
    } catch (err) {
      setError(getErrorMessage(err, 'Image upload failed.'));
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(event) {
    event?.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await saveWebsiteDraft(draft);
      setDraft(result.draft);
      setPreview(null);
      setNotice(result.message || 'Draft saved.');
      return true;
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save the draft.'));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handlePreview() {
    setError('');
    setNotice('');
    try {
      if (!(await handleSave())) return;
      const result = await getWebsitePreview();
      setPreview(result.content);
      setNotice('Preview shows the saved draft. It is not public until published.');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not preview the draft.'));
    }
  }

  async function handlePublish() {
    if (!window.confirm('Publish the current website draft to the public storefront?')) return;
    setPublishing(true);
    setError('');
    setNotice('');
    try {
      if (draft && (permissions.canEditBranding || permissions.canEditNavigation || permissions.canEditContent)) {
        const saved = await saveWebsiteDraft(draft);
        setDraft(saved.draft);
      }
      const result = await publishWebsiteContent();
      setVersion(result.version || version + 1);
      setPublishedAt(result.publishedAt || new Date().toISOString());
      setPreview(null);
      setNotice(result.message || 'Website changes published.');
      await refresh();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not publish website changes.'));
    } finally {
      setPublishing(false);
    }
  }

  async function handleRestore(item) {
    if (!window.confirm(`Restore version ${item.version}? This publishes a new version immediately.`)) return;
    setError('');
    setNotice('');
    try {
      const result = await restoreWebsiteVersion(item.id);
      setNotice(result.message || 'Previous version restored.');
      await refresh();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not restore that version.'));
    }
  }

  if (loading) {
    return <AdminLayout title="Website Management"><div className="admin-skeleton" /></AdminLayout>;
  }

  if (!currentContent) {
    return <AdminLayout title="Website Management"><div className="auth-alert auth-alert-error">{error || 'Website content is unavailable.'}</div></AdminLayout>;
  }

  const canEditAnything = permissions.canEditBranding || permissions.canEditNavigation || permissions.canEditContent;
  const previewContent = preview || currentContent;

  return (
    <AdminLayout title="Website Management">
      <title>Website Management | Ecomerince</title>
      <div className="admin-toolbar">
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: 22 }}>Website content</h2>
          <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>
            Published version {version}{publishedAt ? ` · ${new Date(publishedAt).toLocaleString()}` : ' · No publication yet'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {canEditAnything && <button className="admin-btn admin-btn-secondary" type="button" onClick={handlePreview}>Preview saved draft</button>}
          {canEditAnything && <button className="admin-btn admin-btn-primary" type="button" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save draft'}</button>}
          {permissions.canPublish && <button className="admin-btn admin-btn-primary" type="button" onClick={handlePublish} disabled={publishing}>{publishing ? 'Publishing…' : 'Publish changes'}</button>}
        </div>
      </div>

      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {notice && <div className="auth-alert" role="status">{notice}</div>}
      {!canEditAnything && <p className="admin-empty">You can review published website content. Editing is limited to the Owner and Website Manager.</p>}

      <div className="admin-two-col">
        <section className="admin-card">
          <h3 className="admin-card-title">Branding and appearance</h3>
          <div className="website-fields-grid">
            <Field label="Business name">
              <input className="admin-input" disabled={!permissions.canEditBranding} value={currentContent.brand.businessName} onChange={(e) => updateSection('brand', 'businessName', e.target.value)} />
            </Field>
            <Field label="Tagline">
              <input className="admin-input" disabled={!permissions.canEditBranding} value={currentContent.brand.tagline} onChange={(e) => updateSection('brand', 'tagline', e.target.value)} />
            </Field>
            {[
              ['logoUrl', 'Logo'], ['mobileLogoUrl', 'Mobile logo'], ['faviconUrl', 'Favicon']
            ].map(([field, label]) => (
              <Field key={field} label={`${label} image`} hint={currentContent.brand[field]}>
                <input className="admin-input" type="file" accept="image/jpeg,image/png,image/webp" disabled={!permissions.canEditBranding || uploading} onChange={(e) => handleUpload(e, 'brand', field)} />
              </Field>
            ))}
            <Field label="Primary color">
              <input className="admin-input" type="color" disabled={!permissions.canEditBranding} value={currentContent.appearance.primaryColor} onChange={(e) => updateSection('appearance', 'primaryColor', e.target.value)} />
            </Field>
            <Field label="Accent color">
              <input className="admin-input" type="color" disabled={!permissions.canEditBranding} value={currentContent.appearance.accentColor} onChange={(e) => updateSection('appearance', 'accentColor', e.target.value)} />
            </Field>
            <Field label="Theme">
              <select className="admin-select" disabled={!permissions.canEditBranding} value={currentContent.appearance.theme} onChange={(e) => updateSection('appearance', 'theme', e.target.value)}>
                <option value="light">Light</option><option value="dark">Dark</option>
              </select>
            </Field>
            <Field label="Font">
              <select className="admin-select" disabled={!permissions.canEditBranding} value={currentContent.appearance.font} onChange={(e) => updateSection('appearance', 'font', e.target.value)}>
                <option value="system">System</option><option value="arial">Arial</option><option value="georgia">Georgia</option><option value="trebuchet">Trebuchet MS</option>
              </select>
            </Field>
          </div>
        </section>

        <section className="admin-card">
          <h3 className="admin-card-title">Navigation</h3>
          {(currentContent.navigation || []).map((item, index) => (
            <div className="website-list-row website-nav-row" key={`nav-${index}`}>
              <input className="admin-input" aria-label={`Navigation label ${index + 1}`} disabled={!permissions.canEditNavigation} value={item.label} onChange={(e) => updateNavigation(index, 'label', e.target.value)} />
              <input className="admin-input" aria-label={`Navigation link ${index + 1}`} disabled={!permissions.canEditNavigation} value={item.href} onChange={(e) => updateNavigation(index, 'href', e.target.value)} />
              <label className="website-enabled-control"><input type="checkbox" checked={item.enabled !== false} disabled={!permissions.canEditNavigation} onChange={(e) => updateNavigation(index, 'enabled', e.target.checked)} /> Enabled</label>
              {permissions.canEditNavigation && <button className="admin-btn admin-btn-danger" type="button" onClick={() => setDraft((current) => ({ ...current, navigation: current.navigation.filter((_, i) => i !== index) }))}>Remove</button>}
            </div>
          ))}
          {permissions.canEditNavigation && <button type="button" className="admin-btn admin-btn-secondary" onClick={() => setDraft((current) => ({ ...current, navigation: [...current.navigation, { label: '', href: '/', enabled: true }] }))}>Add menu item</button>}
          <p className="website-help">Links must point to local paths, such as /support or /pages/about.</p>
        </section>
      </div>

      <section className="admin-card">
        <h3 className="admin-card-title">Homepage</h3>
        <div className="website-fields-grid">
          <Field label="Show announcement"><input type="checkbox" disabled={!permissions.canEditContent} checked={currentContent.homepage.announcementEnabled} onChange={(e) => updateSection('homepage', 'announcementEnabled', e.target.checked)} /></Field>
          <Field label="Announcement"><input className="admin-input" disabled={!permissions.canEditContent} value={currentContent.homepage.announcement} onChange={(e) => updateSection('homepage', 'announcement', e.target.value)} /></Field>
          <Field label="Show banner"><input type="checkbox" disabled={!permissions.canEditContent} checked={currentContent.homepage.bannerEnabled} onChange={(e) => updateSection('homepage', 'bannerEnabled', e.target.checked)} /></Field>
          <Field label="Banner title"><input className="admin-input" disabled={!permissions.canEditContent} value={currentContent.homepage.bannerTitle} onChange={(e) => updateSection('homepage', 'bannerTitle', e.target.value)} /></Field>
          <Field label="Banner message"><textarea className="admin-input" rows="3" disabled={!permissions.canEditContent} value={currentContent.homepage.bannerText} onChange={(e) => updateSection('homepage', 'bannerText', e.target.value)} /></Field>
          <Field label="Featured section title"><input className="admin-input" disabled={!permissions.canEditContent} value={currentContent.homepage.featuredTitle} onChange={(e) => updateSection('homepage', 'featuredTitle', e.target.value)} /></Field>
          <Field label="Banner image" hint={currentContent.homepage.bannerImage || 'No banner image selected'}>
            <input className="admin-input" type="file" accept="image/jpeg,image/png,image/webp" disabled={!permissions.canEditContent || uploading} onChange={(e) => handleUpload(e, 'homepage', 'bannerImage')} />
          </Field>
          <Field label="Button label"><input className="admin-input" disabled={!permissions.canEditContent} value={currentContent.homepage.primaryButtonLabel} onChange={(e) => updateSection('homepage', 'primaryButtonLabel', e.target.value)} /></Field>
          <Field label="Button link"><input className="admin-input" disabled={!permissions.canEditContent} value={currentContent.homepage.primaryButtonHref} onChange={(e) => updateSection('homepage', 'primaryButtonHref', e.target.value)} /></Field>
          <Field label="Section order">
            <select className="admin-select" disabled={!permissions.canEditContent} value={(currentContent.homepage.sectionOrder || ['banner', 'products']).join(',')} onChange={(e) => updateSection('homepage', 'sectionOrder', e.target.value.split(','))}>
              <option value="banner,products">Banner before products</option>
              <option value="products,banner">Products before banner</option>
            </select>
          </Field>
        </div>
      </section>

      <section className="admin-card">
        <h3 className="admin-card-title">Informational pages</h3>
        <div className="website-pages-grid">
          {PAGE_KEYS.map(([slug, label]) => (
            <details key={slug} className="website-page-editor">
              <summary>{label}</summary>
              <Field label="Page title"><input className="admin-input" disabled={!permissions.canEditContent} value={currentContent.pages[slug].title} onChange={(e) => updatePage(slug, 'title', e.target.value)} /></Field>
              <Field label="Page content" hint="Plain text only. Line breaks are preserved."><textarea className="admin-input" rows="6" disabled={!permissions.canEditContent} value={currentContent.pages[slug].body} onChange={(e) => updatePage(slug, 'body', e.target.value)} /></Field>
              <Link to={`/pages/${slug}`} target="_blank">Open published page</Link>
            </details>
          ))}
        </div>
      </section>

      <section className="admin-card">
        <h3 className="admin-card-title">Footer</h3>
        <div className="website-fields-grid">
          <Field label="Footer text"><input className="admin-input" disabled={!permissions.canEditContent} value={currentContent.footer.text} onChange={(e) => updateSection('footer', 'text', e.target.value)} /></Field>
          <Field label="Support email"><input className="admin-input" type="email" disabled={!permissions.canEditContent} value={currentContent.footer.supportEmail} onChange={(e) => updateSection('footer', 'supportEmail', e.target.value)} /></Field>
          <Field label="Support phone"><input className="admin-input" disabled={!permissions.canEditContent} value={currentContent.footer.supportPhone} onChange={(e) => updateSection('footer', 'supportPhone', e.target.value)} /></Field>
          <Field label="Copyright text"><input className="admin-input" disabled={!permissions.canEditContent} value={currentContent.footer.copyright} onChange={(e) => updateSection('footer', 'copyright', e.target.value)} /></Field>
        </div>
        <h4>Footer links</h4>
        {(currentContent.footer.links || []).map((item, index) => (
          <div className="website-list-row" key={`foot-${index}`}>
            <input className="admin-input" aria-label={`Footer label ${index + 1}`} disabled={!permissions.canEditContent} value={item.label} onChange={(e) => updateList('footer', 'links', index, 'label', e.target.value)} />
            <input className="admin-input" aria-label={`Footer path ${index + 1}`} disabled={!permissions.canEditContent} value={item.href} onChange={(e) => updateList('footer', 'links', index, 'href', e.target.value)} />
            {permissions.canEditContent && <button className="admin-btn admin-btn-danger" type="button" onClick={() => removeListRow('footer', 'links', index)}>Remove</button>}
          </div>
        ))}
        {permissions.canEditContent && <button type="button" className="admin-btn admin-btn-secondary" onClick={() => addListRow('footer', 'links')}>Add footer link</button>}
        <h4>Social links</h4>
        {(currentContent.footer.socialLinks || []).map((item, index) => (
          <div className="website-list-row" key={`social-${index}`}>
            <input className="admin-input" aria-label={`Social label ${index + 1}`} disabled={!permissions.canEditContent} value={item.label} onChange={(e) => updateList('footer', 'socialLinks', index, 'label', e.target.value)} />
            <input className="admin-input" aria-label={`Social URL ${index + 1}`} disabled={!permissions.canEditContent} value={item.href} onChange={(e) => updateList('footer', 'socialLinks', index, 'href', e.target.value)} />
            {permissions.canEditContent && <button className="admin-btn admin-btn-danger" type="button" onClick={() => removeListRow('footer', 'socialLinks', index)}>Remove</button>}
          </div>
        ))}
        {permissions.canEditContent && <button type="button" className="admin-btn admin-btn-secondary" onClick={() => addListRow('footer', 'socialLinks', true)}>Add social link</button>}
      </section>

      {preview && (
        <section className="admin-card website-preview-card">
          <div className="admin-card-header"><h3 className="admin-card-title">Draft preview</h3><button type="button" className="admin-btn admin-btn-secondary" onClick={() => setPreview(null)}>Close preview</button></div>
          <strong>{previewContent.brand.businessName}</strong>
          {previewContent.brand.tagline && <p>{previewContent.brand.tagline}</p>}
          {previewContent.homepage.announcementEnabled && <p className="storefront-announcement">{previewContent.homepage.announcement}</p>}
          {previewContent.homepage.bannerEnabled && <div className="website-preview-hero"><h2>{previewContent.homepage.bannerTitle}</h2><p>{previewContent.homepage.bannerText}</p></div>}
          <p>Navigation: {(previewContent.navigation || []).map((item) => item.label).join(' · ')}</p>
          <p>{previewContent.footer.text}</p>
        </section>
      )}

      {permissions.canViewHistory && (
        <section className="admin-card">
          <h3 className="admin-card-title" style={{ marginBottom: 12 }}>Publishing history</h3>
          {history.length === 0 ? <div className="admin-empty">No published versions yet.</div> : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr><th>Version</th><th>Published by</th><th>Date</th><th>Source</th><th>Action</th></tr></thead>
                <tbody>{history.map((item) => (
                  <tr key={item.id}>
                    <td>v{item.version}</td><td>{item.publisher?.fullName || 'System'}</td><td>{new Date(item.publishedAt).toLocaleString()}</td>
                    <td>{item.restoredFromVersion ? `Restored v${item.restoredFromVersion}` : 'Publication'}</td>
                    <td>{permissions.canPublish && <button className="admin-btn admin-btn-secondary" type="button" onClick={() => handleRestore(item)}>Restore</button>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </AdminLayout>
  );
}

