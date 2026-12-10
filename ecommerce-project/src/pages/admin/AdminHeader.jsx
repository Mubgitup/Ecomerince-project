import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { BellIcon, MenuIcon } from '../../component/Icons.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getNotifications } from '../../api.js';
import { ThemeToggle } from '../../component/ThemeToggle.jsx';

export function AdminHeader({ title, onMenuClick }) {
  const { user, roleLabel } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let ignore = false;
    getNotifications()
      .then((res) => {
        if (!ignore) setUnreadCount(res?.unreadCount || 0);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);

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
        <ThemeToggle compact />
        <Link to="/notifications" className="admin-store-link" title="Notifications">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <BellIcon size={16} />
            {unreadCount > 0 ? `${unreadCount} New` : 'Alerts'}
          </span>
        </Link>
        <Link to="/" className="admin-store-link">
          Storefront
        </Link>
        <div className="admin-user-chip">
          {user?.fullName || 'Staff'} &middot; {roleLabel}
        </div>
      </div>
    </header>
  );
}
