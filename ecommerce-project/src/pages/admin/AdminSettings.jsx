import { useState } from 'react';
import { useNavigate } from 'react-router';
import { AdminLayout } from './AdminLayout.jsx';
import { SettingsSubNav } from './AdminSubNav.jsx';
import { EyeIcon, EyeOffIcon } from '../../component/Icons.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { updateProfile, changePassword, getErrorMessage } from '../../api.js';

export function AdminSettings() {
  const { user, setUser, mustChangePassword, logout } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [username, setUsername] = useState(user?.username || '');
  const [email, setEmail] = useState(user?.email || '');
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  async function handleProfileSave(event) {
    event.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    setSavingProfile(true);
    try {
      const res = await updateProfile({
        fullName: fullName.trim(),
        username: username.trim(),
        email: email.trim(),
        phone: user?.phone || '',
        shippingAddress: user?.shippingAddress || ''
      });
      if (res?.user) setUser(res.user);
      setProfileMsg('Profile credentials updated and logged.');
    } catch (err) {
      setProfileErr(getErrorMessage(err, 'Failed to update profile.'));
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSave(event) {
    event.preventDefault();
    setPwMsg('');
    setPwErr('');
    if (newPassword !== confirmPassword) {
      setPwErr('New passwords do not match.');
      return;
    }
    setSavingPw(true);
    try {
      const res = await changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
        reauthenticate: mustChangePassword
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      if (res?.requireRelogin) {
        await logout().catch(() => {});
        navigate('/admin/login', {
          replace: true,
          state: { message: 'Temporary password changed! Sign in with your new password.' }
        });
        return;
      }
      setPwMsg(res?.message || 'Password updated successfully.');
    } catch (err) {
      setPwErr(getErrorMessage(err, 'Failed to change password.'));
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <AdminLayout title="Account & Security Settings">
      <title>Settings | Operations Portal</title>
      <SettingsSubNav />

      {mustChangePassword && (
        <div
          className="auth-alert"
          style={{
            background: '#fffbeb',
            border: '1px solid #fcd34d',
            color: '#92400e',
            marginBottom: '20px'
          }}
          role="alert"
        >
          <strong>First-Login Security Requirement:</strong> You are using a temporary initial password. Update your username/email if desired, and change your temporary password below before accessing other management modules.
        </div>
      )}

      <div className="admin-two-col">
        <div className="admin-card">
          <h3 className="admin-card-title" style={{ marginBottom: '14px' }}>Profile, Username &amp; Email</h3>
          {profileErr && <div className="auth-alert auth-alert-error">{profileErr}</div>}
          {profileMsg && <div className="auth-alert auth-alert-success">{profileMsg}</div>}
          <form className="auth-form" onSubmit={handleProfileSave}>
            <div className="form-field">
              <label className="form-label" htmlFor="as-name">Full Name</label>
              <input
                id="as-name"
                className="form-input"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="as-username">Username</label>
              <input
                id="as-username"
                className="form-input"
                type="text"
                placeholder="e.g. owner or mystore"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
              <span className="field-hint">3–40 characters (letters, numbers, dot, underscore, hyphen).</span>
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="as-email">Email Address</label>
              <input
                id="as-email"
                className="form-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="admin-btn admin-btn-primary" disabled={savingProfile}>
              {savingProfile ? 'Saving...' : 'Save Account Details'}
            </button>
          </form>
        </div>

        <div className="admin-card">
          <h3 className="admin-card-title" style={{ marginBottom: '14px' }}>
            {mustChangePassword ? 'Change Temporary Password (Required)' : 'Change Password'}
          </h3>
          {pwErr && <div className="auth-alert auth-alert-error">{pwErr}</div>}
          {pwMsg && <div className="auth-alert auth-alert-success">{pwMsg}</div>}
          <form className="auth-form" onSubmit={handlePasswordSave}>
            <div className="form-field">
              <label className="form-label" htmlFor="as-curpw">Current Password</label>
              <div className="password-input-wrap">
                <input
                  id="as-curpw"
                  className="form-input"
                  type={showCurrent ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowCurrent((p) => !p)}
                  aria-label="Toggle current password visibility"
                >
                  {showCurrent ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="as-newpw">New Password</label>
              <div className="password-input-wrap">
                <input
                  id="as-newpw"
                  className="form-input"
                  type={showNew ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowNew((p) => !p)}
                  aria-label="Toggle new password visibility"
                >
                  {showNew ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              <span className="field-hint">
                At least 8 characters with uppercase, lowercase, and a number. Cannot match your temporary password.
              </span>
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="as-confpw">Confirm New Password</label>
              <div className="password-input-wrap">
                <input
                  id="as-confpw"
                  className="form-input"
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowConfirm((p) => !p)}
                  aria-label="Toggle confirm password visibility"
                >
                  {showConfirm ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
            </div>
            <button type="submit" className="admin-btn admin-btn-primary" disabled={savingPw}>
              {savingPw ? 'Updating...' : mustChangePassword ? 'Save New Password & Re-Login' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </AdminLayout>
  );
}
