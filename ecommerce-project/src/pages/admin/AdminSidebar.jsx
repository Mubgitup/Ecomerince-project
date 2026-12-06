import { NavLink, useNavigate } from 'react-router';
import {
  DashboardIcon,
  PackageIcon,
  PlusCircleIcon,
  TagIcon,
  ShoppingBagIcon,
  UsersIcon,
  LayersIcon,
  SettingsIcon,
  LogOutIcon
} from '../../component/Icons.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

export function AdminSidebar({ isOpen, onClose }) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/admin/login');
  }

  const navItems = [
    { to: '/admin', end: true, label: 'Dashboard', icon: <DashboardIcon /> },
    { to: '/admin/products', end: true, label: 'Products', icon: <PackageIcon /> },
    { to: '/admin/products/new', end: true, label: 'Add Product', icon: <PlusCircleIcon /> },
    { to: '/admin/categories', end: true, label: 'Categories', icon: <TagIcon /> },
    { to: '/admin/orders', end: false, label: 'Orders', icon: <ShoppingBagIcon /> },
    { to: '/admin/customers', end: true, label: 'Customers', icon: <UsersIcon /> },
    { to: '/admin/inventory', end: true, label: 'Inventory', icon: <LayersIcon /> },
    { to: '/admin/settings', end: true, label: 'Settings', icon: <SettingsIcon /> }
  ];

  return (
    <>
      {isOpen && <div className="admin-backdrop-mobile" onClick={onClose} />}
      <aside className={`admin-sidebar ${isOpen ? 'open' : ''}`}>
        <div className="admin-sidebar-brand">
          <img src="/images/logo-white.png" alt="Store Logo" />
          <span className="admin-badge-pill">Admin</span>
        </div>

        <nav className="admin-nav" aria-label="Admin navigation">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onClose}
              className={({ isActive }) => `admin-nav-item ${isActive ? 'active' : ''}`}
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="admin-sidebar-footer">
          <button type="button" className="admin-nav-item" onClick={handleLogout}>
            <LogOutIcon />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
