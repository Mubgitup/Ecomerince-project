import { useState } from 'react';
import { Link } from 'react-router';
import { Header } from '../../component/header.jsx';
import { EyeIcon, EyeOffIcon } from '../../component/Icons.jsx';
import { changePassword, getErrorMessage } from '../../api.js';
import '../auth/AuthPages.css';

export function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!currentPassword) {
      setError('Current password is required.');
      return;
    }
    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setError('New password must be at least 8 characters and include uppercase, lowercase, and a number.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSaving(true);
    try {
      const res = await changePassword({
        currentPassword,
        newPassword,
        confirmPassword
      });
      setSuccess(res?.message || 'Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to change password.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <title>Change Password | Ecommerce Project</title>
      <Header />
      <div className="account-page">
        <Link to="/account" className="account-breadcrumb">&larr; Back to My Account</Link>

        <div className="account-panel">
          <h1 className="account-panel-title">Change Password</h1>
          <p className="account-panel-subtitle">
            Enter your current password and choose a strong new password.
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

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <label className="form-label" htmlFor="cp-current">Current password</label>
              <div className="password-input-wrap">
                <input
                  id="cp-current"
                  className="form-input"
                  type={showCurrent ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowCurrent((p) => !p)}
                  aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                >
                  {showCurrent ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="cp-new">New password</label>
              <div className="password-input-wrap">
                <input
                  id="cp-new"
                  className="form-input"
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowNew((p) => !p)}
                  aria-label={showNew ? 'Hide new password' : 'Show new password'}
                >
                  {showNew ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              <span className="field-hint">
                At least 8 characters with uppercase, lowercase, and a number.
              </span>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="cp-confirm">Confirm new password</label>
              <div className="password-input-wrap">
                <input
                  id="cp-confirm"
                  className="form-input"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowConfirm((p) => !p)}
                  aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                >
                  {showConfirm ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
            </div>

            <button className="auth-submit-btn" type="submit" disabled={saving}>
              {saving ? 'Updating password...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
