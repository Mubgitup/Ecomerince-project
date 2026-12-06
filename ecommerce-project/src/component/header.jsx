import { useEffect, useState } from 'react';
import './header.css';
import { Link, useNavigate } from 'react-router';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

export function Header({ onSearch, searchTerm = '' }) {
  const { totalQuantity } = useCart();
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const [draftSearchTerm, setDraftSearchTerm] = useState(searchTerm);
  const navigate = useNavigate();

  useEffect(() => {
    setDraftSearchTerm(searchTerm);
  }, [searchTerm]);

  function handleSearchSubmit() {
    if (onSearch) {
      onSearch(draftSearchTerm.trim());
    } else {
      const q = draftSearchTerm.trim();
      navigate(q ? `/?search=${encodeURIComponent(q)}` : '/');
    }
  }

  async function handleLogout() {
    try {
      await logout();
      navigate('/');
    } catch (err) {
      console.error('Logout failed:', err);
    }
  }

  const firstName = user?.fullName ? user.fullName.split(' ')[0] : 'Account';

  return (
    <div className="header">
      <div className="left-section">
        <Link to="/" className="header-link">
          <img className="logo" src="/images/logo-white.png" alt="Logo" />
          <img className="mobile-logo" src="/images/mobile-logo-white.png" alt="Mobile Logo" />
        </Link>
      </div>

      <form
        className="middle-section"
        onSubmit={(event) => {
          event.preventDefault();
          handleSearchSubmit();
        }}
      >
        <input
          className="search-bar"
          type="text"
          placeholder="Search"
          value={draftSearchTerm}
          onChange={(event) => setDraftSearchTerm(event.target.value)}
        />

        <button className="search-button" type="submit" aria-label="Search">
          <img className="search-icon" src="/images/icons/search-icon.png" alt="Search" />
        </button>
      </form>

      <div className="right-section">
        {isAuthenticated ? (
          <>
            {isAdmin && (
              <Link className="auth-header-link header-link admin-pill-link" to="/admin">
                <span className="auth-sub-text">Manage</span>
                <span className="orders-text">Admin</span>
              </Link>
            )}

            <Link className="auth-header-link header-link" to="/account">
              <span className="auth-sub-text">Hello, {firstName}</span>
              <span className="orders-text">Account</span>
            </Link>

            <Link className="orders-link header-link" to="/orders">
              <span className="orders-text">Orders</span>
            </Link>

            <button
              type="button"
              className="header-link header-logout-btn"
              onClick={handleLogout}
              title="Log out"
            >
              <span className="orders-text">Logout</span>
            </button>
          </>
        ) : (
          <>
            <Link className="auth-header-link header-link" to="/login">
              <span className="auth-sub-text">Sign in</span>
              <span className="orders-text">Account</span>
            </Link>

            <Link className="orders-link header-link hide-on-small" to="/register">
              <span className="orders-text">Register</span>
            </Link>
          </>
        )}

        <Link className="cart-link header-link" to="/checkout">
          <img className="cart-icon" src="/images/icons/cart-icon.png" alt="Cart" />
          <div className="cart-quantity">{totalQuantity}</div>
          <div className="cart-text">Cart</div>
        </Link>
      </div>
    </div>
  );
}
