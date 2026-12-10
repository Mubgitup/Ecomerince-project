import { useEffect, useState } from 'react';
import './header.css';
import { Link, useNavigate } from 'react-router';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { BellIcon } from './Icons.jsx';
import { getNotifications } from '../api.js';
import { useWebsiteContent } from '../context/WebsiteContentContext.jsx';
import { ThemeToggle } from './ThemeToggle.jsx';

export function Header({ onSearch, searchTerm = '' }) {
  const { totalQuantity } = useCart();
  const { user, isAuthenticated, isStaff, logout } = useAuth();
  const website = useWebsiteContent();
  const [draftSearchTerm, setDraftSearchTerm] = useState(searchTerm);
  const [unreadCount, setUnreadCount] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    setDraftSearchTerm(searchTerm);
  }, [searchTerm]);

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadCount(0);
      return;
    }
    let ignore = false;
    getNotifications()
      .then((res) => {
        if (!ignore) setUnreadCount(res?.unreadCount || 0);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [isAuthenticated]);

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
          <img className="logo" src={website.brand?.logoUrl || '/images/logo-white.png'} alt={website.brand?.businessName || 'Store'} />
          <img className="mobile-logo" src={website.brand?.mobileLogoUrl || '/images/mobile-logo-white.png'} alt={website.brand?.businessName || 'Store'} />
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
          placeholder="Search products, brands, keywords..."
          value={draftSearchTerm}
          onChange={(event) => setDraftSearchTerm(event.target.value)}
        />

        <button className="search-button" type="submit" aria-label="Search">
          <img className="search-icon" src="/images/icons/search-icon.png" alt="Search" />
        </button>
      </form>

      <div className="right-section">
        <ThemeToggle compact />
        {(website.navigation || []).filter((item) => item.enabled !== false).map((item) => (
          <Link key={`${item.href}-${item.label}`} className="orders-link header-link hide-on-small" to={item.href}>
            <span className="orders-text">{item.label}</span>
          </Link>
        ))}
        <details className="site-mobile-nav">
          <summary aria-label="Open store navigation">☰</summary>
          <nav aria-label="Store navigation">
            {(website.navigation || []).filter((item) => item.enabled !== false).map((item) => (
              <Link key={`mobile-${item.href}-${item.label}`} to={item.href}>{item.label}</Link>
            ))}
          </nav>
        </details>

        {isAuthenticated ? (
          <>
            {isStaff && (
              <Link className="auth-header-link header-link admin-pill-link" to="/admin">
                <span className="auth-sub-text">Portal</span>
                <span className="orders-text">Manage</span>
              </Link>
            )}

            <Link className="header-link header-bell-link" to="/notifications" title="Notifications">
              <BellIcon size={18} />
              {unreadCount > 0 && <span className="header-bell-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>}
            </Link>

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
