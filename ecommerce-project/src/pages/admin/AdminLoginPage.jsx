import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { EyeIcon, EyeOffIcon, ShieldIcon } from '../../component/Icons.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getErrorMessage } from '../../api.js';
import '../auth/AuthPages.css';

export function AdminLoginPage() {
  const { loginAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/admin';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Administrator email and password are required.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await loginAdmin({ email: email.trim(), password, rememberMe: false });
      if (user.role !== 'admin') {
        await logout();
        setError('Access denied. This portal is restricted to administrators.');
        return;
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Invalid administrator credentials.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <title>Admin Login | Ecommerce Project</title>
      <div className="auth-page" style={{ paddingTop: '64px' }}>
        <div className="auth-card">
          <div className="auth-brand-row">
            <img className="auth-brand-logo" src="/images/logo.png" alt="Store Logo" />
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '10px', color: '#0f2b27' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#ecfdf5', padding: '5px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: 700 }}>
              <ShieldIcon size={15} /> Admin Portal
            </span>
          </div>
          <h1 className="auth-title">Administrator Sign In</h1>
          <p className="auth-subtitle">Sign in with an administrator account to manage products, orders, inventory, and customers.</p>

          {error && (
            <div className="auth-alert auth-alert-error" role="alert">
              {error}
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <label className="form-label" htmlFor="admin-email">Admin email</label>
              <input
                id="admin-email"
                className="form-input"
                type="email"
                autoComplete="email"
                placeholder="admin@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="admin-password">Password</label>
              <div className="password-input-wrap">
                <input
                  id="admin-password"
                  className="form-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter admin password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
            </div>

            <button className="auth-submit-btn" type="submit" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Access Admin Dashboard'}
            </button>
          </form>

          <div className="auth-footer-links">
            <Link className="auth-link" to="/">
              &larr; Return to Storefront
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
