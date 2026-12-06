import { useState } from 'react';
import { Link } from 'react-router';
import { Header } from '../../component/header.jsx';
import { forgotPassword, getErrorMessage } from '../../api.js';
import './AuthPages.css';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [deliveryMode, setDeliveryMode] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await forgotPassword(email.trim());
      setSuccess(res.message || 'If an account exists, reset instructions have been prepared.');
      setDeliveryMode(res.deliveryMode || '');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to process your request.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <title>Forgot Password | Ecommerce Project</title>
      <Header />
      <div className="auth-page">
        <div className="auth-card">
          <div className="auth-brand-row">
            <img className="auth-brand-logo" src="/images/logo.png" alt="Store Logo" />
          </div>
          <h1 className="auth-title">Reset your password</h1>
          <p className="auth-subtitle">
            Enter your account email address and we will prepare a secure password reset link.
          </p>

          {error && (
            <div className="auth-alert auth-alert-error" role="alert">
              {error}
            </div>
          )}

          {success && (
            <div className="auth-alert auth-alert-success" role="status">
              <p>{success}</p>
              {deliveryMode === 'development-console' && (
                <p style={{ marginTop: '8px', fontSize: '13px' }}>
                  Local development mode: check the backend server terminal for the generated reset link (expires in 30 minutes).
                </p>
              )}
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <label className="form-label" htmlFor="forgot-email">Email address</label>
              <input
                id="forgot-email"
                className="form-input"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <button className="auth-submit-btn" type="submit" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Send Reset Instructions'}
            </button>
          </form>

          <div className="auth-footer-links">
            <div>
              Already have a reset token?{' '}
              <Link className="auth-link" to="/reset-password">
                Enter reset token
              </Link>
            </div>
            <div>
              <Link className="auth-link" to="/login">
                Back to Sign In
              </Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
