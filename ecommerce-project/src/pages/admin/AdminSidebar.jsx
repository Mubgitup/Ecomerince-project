import { NavLink, useLocation, useNavigate } from 'react-router';
import {
  DashboardIcon,
  PackageIcon,
  ShoppingBagIcon,
  UsersIcon,
  SettingsIcon,
  LogOutIcon,
  DollarIcon,
  MessageSquareIcon,
  FileTextIcon,
  ShieldIcon
} from '../../component/Icons.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

export function AdminSidebar({ isOpen, onClose }) {
  const { logout, isSuperAdmin, mustChangePassword, hasAnyPermission } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  async function handleLogout() {
    await logout();
    navigate('/admin/login');
  }

  const ordersDeliveryDefaultPath = hasAnyPermission('orders.read', 'orders.manage')
    ? '/admin/orders'
    : '/admin/delivery';

  const staffDefaultPath = hasAnyPermission('employees.read', 'employees.manage')
    ? '/admin/employees'
    : hasAnyPermission('approvals.review')
      ? '/admin/approvals'
      : '/admin/roles';

  const navItems = [
    {
      to: '/admin',
      label: 'Dashboard',
      icon: <DashboardIcon />,
      visible: !mustChangePassword,
      isMatch: (path) => path === '/admin'
    },
    {
      to: '/admin/products',
      label: 'Store Management',
      icon: <PackageIcon />,
      visible: !mustChangePassword && hasAnyPermission('products.read', 'products.write', 'prices.propose', 'prices.approve'),
      isMatch: (path) =>
        path.startsWith('/admin/products') ||
        path.startsWith('/admin/categories') ||
        path.startsWith('/admin/pricing')
    },
    {
      to: '/admin/inventory',
      label: 'Inventory Management',
      icon: <PackageIcon />,
      visible: !mustChangePassword && hasAnyPermission('inventory.read', 'inventory.adjust'),
      isMatch: (path) => path.startsWith('/admin/inventory')
    },
    {
      to: ordersDeliveryDefaultPath,
      label: 'Orders & Deliveries',
      icon: <ShoppingBagIcon />,
      visible: !mustChangePassword && hasAnyPermission('orders.read', 'orders.manage', 'delivery.execute', 'delivery.assign', 'delivery.exception', 'support.read'),
      isMatch: (path) => path.startsWith('/admin/orders') || path.startsWith('/admin/delivery')
    },
    {
      to: '/admin/finance',
      label: 'Finance & Payments',
      icon: <DollarIcon />,
      visible: !mustChangePassword && hasAnyPermission('payments.read', 'payments.verify', 'refunds.manage'),
      isMatch: (path) => path.startsWith('/admin/finance')
    },
    {
      to: '/admin/support',
      label: 'Customer Support',
      icon: <MessageSquareIcon />,
      visible: !mustChangePassword && hasAnyPermission('support.read', 'support.reply', 'support.manage'),
      isMatch: (path) => path.startsWith('/admin/support')
    },
    {
      to: '/admin/customers',
      label: 'Customers',
      icon: <UsersIcon />,
      visible: !mustChangePassword && hasAnyPermission('customers.read', 'customers.manage'),
      isMatch: (path) => path.startsWith('/admin/customers')
    },
    {
      to: '/admin/reports',
      label: 'Reports & Analytics',
      icon: <FileTextIcon />,
      visible: !mustChangePassword && hasAnyPermission('reports.view'),
      isMatch: (path) => path.startsWith('/admin/reports')
    },
    {
      to: staffDefaultPath,
      label: 'Staff & Permissions',
      icon: <ShieldIcon />,
      visible: !mustChangePassword && (isSuperAdmin || hasAnyPermission('employees.read', 'employees.manage', 'rbac.manage', 'approvals.review')),
      isMatch: (path) =>
        path.startsWith('/admin/employees') ||
        path.startsWith('/admin/roles') ||
        path.startsWith('/admin/approvals')
    },
    {
      to: '/admin/activity-logs',
      label: 'Activity Logs',
      icon: <FileTextIcon />,
      visible: !mustChangePassword && hasAnyPermission('logs.view'),
      isMatch: (path) => path.startsWith('/admin/activity-logs')
    },
    {
      to: '/admin/settings',
      label: 'Settings',
      icon: <SettingsIcon />,
      visible: true,
      isMatch: (path) => path.startsWith('/admin/settings') || path.startsWith('/admin/business-settings')
    }
  ].filter((item) => item.visible);

  return (
    <>
      {isOpen && <div className="admin-backdrop-mobile" onClick={onClose} />}
      <aside className={`admin-sidebar ${isOpen ? 'open' : ''}`}>
        <div className="admin-sidebar-brand">
          <img src="/images/logo-white.png" alt="Store Logo" />
          <span className="admin-badge-pill">{isSuperAdmin ? 'Owner' : 'Management'}</span>
        </div>

        <nav className="admin-nav" aria-label="Management navigation">
          {navItems.map((item) => {
            const active = item.isMatch(location.pathname);
            return (
              <NavLink
                key={item.label}
                to={item.to}
                onClick={onClose}
                className={`admin-nav-item ${active ? 'active' : ''}`}
              >
                {item.icon}
                <span>{item.label}</span>
              </NavLink>
            );
          })}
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
