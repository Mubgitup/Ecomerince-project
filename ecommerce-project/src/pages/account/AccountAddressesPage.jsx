import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Header } from '../../component/header.jsx';
import {
  createCustomerAddress,
  deleteCustomerAddress,
  getCustomerAddresses,
  getErrorMessage,
  setDefaultCustomerAddress,
  updateCustomerAddress
} from '../../api.js';

const emptyAddress = {
  label: 'Home', recipientName: '', phone: '', country: '', region: '', city: '',
  area: '', street: '', building: '', houseNumber: '', landmark: '', deliveryInstructions: ''
};

const fields = [
  ['label', 'Address label'], ['recipientName', 'Recipient name'], ['phone', 'Phone'],
  ['country', 'Country'], ['region', 'Region / state'], ['city', 'City'], ['area', 'Area / district'],
  ['street', 'Street'], ['building', 'Building'], ['houseNumber', 'House / unit number'],
  ['landmark', 'Landmark'], ['deliveryInstructions', 'Delivery instructions']
];

export function AccountAddressesPage() {
  const [addresses, setAddresses] = useState([]);
  const [draft, setDraft] = useState(emptyAddress);
  const [editingId, setEditingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAddresses = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getCustomerAddresses();
      setAddresses(Array.isArray(data) ? data : []);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load your saved addresses.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAddresses(); }, [loadAddresses]);

  function startEdit(address) {
    setEditingId(address.id);
    setDraft(Object.fromEntries(fields.map(([key]) => [key, address[key] || ''])));
    setNotice('');
  }

  function resetForm() {
    setEditingId('');
    setDraft(emptyAddress);
  }

  async function saveAddress(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (editingId) await updateCustomerAddress(editingId, draft);
      else await createCustomerAddress(draft);
      setNotice(editingId ? 'Address updated.' : 'Address saved.');
      resetForm();
      await loadAddresses();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save this address.'));
    } finally {
      setSaving(false);
    }
  }

  async function removeAddress(address) {
    if (!window.confirm(`Delete the ${address.label || 'saved'} address?`)) return;
    try {
      await deleteCustomerAddress(address.id);
      setNotice('Address removed.');
      await loadAddresses();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not delete this address.'));
    }
  }

  async function makeDefault(address) {
    try {
      await setDefaultCustomerAddress(address.id);
      setNotice(`${address.label || 'Address'} is now your default delivery location.`);
      await loadAddresses();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not change your default address.'));
    }
  }

  return (
    <>
      <title>Saved delivery addresses</title>
      <Header />
      <main className="account-page account-addresses-page">
        <div className="account-header-card">
          <div><h1 className="account-user-title">Delivery addresses</h1><p>Save destinations for faster checkout and delivery estimates.</p></div>
          <Link to="/account" className="button-secondary account-btn-link">Back to account</Link>
        </div>
        {error && <p className="auth-alert auth-alert-error" role="alert">{error}</p>}
        {notice && <p className="auth-alert auth-alert-success" role="status">{notice}</p>}
        <div className="account-grid">
          <section className="account-card" aria-labelledby="saved-addresses-title">
            <h2 id="saved-addresses-title">Saved locations</h2>
            {loading ? <p>Loading addresses…</p> : addresses.length === 0 ? <p>No saved delivery addresses yet.</p> : addresses.map((address) => (
              <article className="address-card" key={address.id}>
                <div><strong>{address.label}</strong>{address.isDefault && <span className="address-default-pill">Default</span>}</div>
                <p>{address.recipientName} · {address.phone}</p>
                <p>{[address.street, address.houseNumber, address.building, address.area, address.city, address.region, address.country].filter(Boolean).join(', ')}</p>
                <p>{address.zone?.name ? `Delivery zone: ${address.zone.name}` : 'Delivery zone will be checked at checkout.'}</p>
                <div className="account-actions-row">
                  {!address.isDefault && <button className="button-secondary" type="button" onClick={() => makeDefault(address)}>Set default</button>}
                  <button className="button-secondary" type="button" onClick={() => startEdit(address)}>Edit</button>
                  <button className="button-secondary" type="button" onClick={() => removeAddress(address)}>Delete</button>
                </div>
              </article>
            ))}
          </section>
          <section className="account-card" aria-labelledby="address-form-title">
            <h2 id="address-form-title">{editingId ? 'Edit address' : 'Add an address'}</h2>
            <form onSubmit={saveAddress} className="saved-address-form">
              {fields.map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    value={draft[key]}
                    required={['recipientName', 'phone', 'country', 'city', 'street'].includes(key)}
                    onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
                  />
                </label>
              ))}
              <div className="account-actions-row">
                <button type="submit" className="button-primary" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Save address'}</button>
                {editingId && <button type="button" className="button-secondary" onClick={resetForm}>Cancel</button>}
              </div>
            </form>
          </section>
        </div>
      </main>
    </>
  );
}
