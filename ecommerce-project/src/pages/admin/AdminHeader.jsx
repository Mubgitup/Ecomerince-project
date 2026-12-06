import { Link } from 'react-router';
import { MenuIcon } from '../../component/Icons.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

export function AdminHeader({ title, onMenuClick }) {
  const { user } = useAuth();

  return (
    <header className="admin-topbar">
      <div className="admin-topbar-left">
        <button
          type="button"
          className="admin-menu-btn"
          onClick={onMenuClick}
          aria-label="Toggle navigation menu"
        >
          <MenuIcon />
        </button>
        <h1 className="admin-topbar-title">{title}</h1>
      </div>

      <div className="admin-topbar-right">
        <Link to="/" className="admin-store-link">
          View Storefront
        </Link>
        <div className="admin-user-chip">
          {user?.fullName || 'Administrator'}
        </div>
      </div>
    </header>
  );
}
