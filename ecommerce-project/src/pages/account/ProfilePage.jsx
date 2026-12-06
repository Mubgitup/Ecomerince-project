import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Header } from '../../component/header.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getProfile, updateProfile, getErrorMessage } from '../../api.js';
import '../auth/AuthPages.css';

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [shippingAddress, setShippingAddress] = useState(user?.shippingAddress || '');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const res = await getProfile();
        if (!ignore && res?.user) {
          setFullName(res.user.fullName || '');
          setEmail(res.user.email || '');
          setPhone(res.user.phone || '');
          setShippingAddress(res.user.shippingAddress || '');
        }
      } catch (err) {
        if (!ignore) setError(getErrorMessage(err, 'Failed to load profile.'));
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setSaving(true);
    try {
      const res = await updateProfile({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        shippingAddress: shippingAddress.trim()
      });
      if (res?.user) {
        setUser(res.user);
      }
      setSuccess(res?.message || 'Profile updated successfully.');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update profile.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <title>Edit Profile | Ecommerce Project</title>
      <Header />
      <div className="account-page">
        <Link to="/account" className="account-breadcrumb">&larr; Back to My Account</Link>

        <div className="account-panel">
          <h1 className="account-panel-title">Profile Settings</h1>
          <p className="account-panel-subtitle">
            Manage your personal details and saved delivery information.
          </p>

          {error && (
            <div className="auth-alert auth-alert-error" role="alert">
              {error}
            </div>
          )}

          {success && (
            <div className="auth-alert auth-alert-success" role="status">
              {success}
            </div>
          )}

          {loading ? (
            <p>Loading your profile...</p>
          ) : (
            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              <div className="form-field">
                <label className="form-label" htmlFor="prof-name">Full name</label>
                <input
                  id="prof-name"
                  className="form-input"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="prof-email">Email address</label>
                <input
                  id="prof-email"
                  className="form-input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="prof-phone">Phone number</label>
                <input
                  id="prof-phone"
                  className="form-input"
                  type="tel"
                  placeholder="+1 555 123 4567"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="prof-address">Default shipping address</label>
                <textarea
                  id="prof-address"
                  className="form-textarea"
                  placeholder="Street address, city, state/region, postal code"
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                />
              </div>

              <button className="auth-submit-btn" type="submit" disabled={saving}>
                {saving ? 'Saving changes...' : 'Save Profile'}
              </button>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
