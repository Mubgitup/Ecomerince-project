import { useState } from 'react';
import { AdminLayout } from './AdminLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { updateProfile, changePassword, getErrorMessage } from '../../api.js';

export function AdminSettings() {
  const { user, setUser } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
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
        email: email.trim(),
        phone: user?.phone || '',
        shippingAddress: user?.shippingAddress || ''
      });
      if (res?.user) setUser(res.user);
      setProfileMsg('Administrator profile updated.');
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
      const res = await changePassword({ currentPassword, newPassword, confirmPassword });
      setPwMsg(res?.message || 'Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPwErr(getErrorMessage(err, 'Failed to change password.'));
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <AdminLayout title="Administrator Settings">
      <title>Settings | Admin Dashboard</title>

      <div className="admin-two-col">
        <div className="admin-card">
          <h3 className="admin-card-title" style={{ marginBottom: '14px' }}>Admin Account Profile</h3>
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
              <label className="form-label" htmlFor="as-email">Email</label>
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
              {savingProfile ? 'Saving...' : 'Save Admin Profile'}
            </button>
          </form>
        </div>

        <div className="admin-card">
          <h3 className="admin-card-title" style={{ marginBottom: '14px' }}>Security &amp; Password</h3>
          {pwErr && <div className="auth-alert auth-alert-error">{pwErr}</div>}
          {pwMsg && <div className="auth-alert auth-alert-success">{pwMsg}</div>}
          <form className="auth-form" onSubmit={handlePasswordSave}>
            <div className="form-field">
              <label className="form-label" htmlFor="as-curpw">Current Password</label>
              <input
                id="as-curpw"
                className="form-input"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="as-newpw">New Password</label>
              <input
                id="as-newpw"
                className="form-input"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="as-confpw">Confirm New Password</label>
              <input
                id="as-confpw"
                className="form-input"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="admin-btn admin-btn-primary" disabled={savingPw}>
              {savingPw ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </AdminLayout>
  );
}
