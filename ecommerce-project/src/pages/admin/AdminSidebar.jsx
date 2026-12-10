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
  const { logout, isSuperAdmin, hasAnyPermission, mustChangePassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  async function handleLogout() {
    await logout();
    navigate('/admin/login');
  }

  const storeDefaultPath = hasAnyPermission('products.read', 'products.write')
    ? '/admin/products'
    : '/admin/pricing';

  const ordersDeliveryDefaultPath = hasAnyPermission('orders.read', 'orders.manage')
    ? '/admin/orders'
    : hasAnyPermission('delivery.execute', 'delivery.assign', 'delivery.exception', 'support.read')
      ? '/admin/delivery'
      : '/admin/delivery/configuration';

  const inventoryDefaultPath = hasAnyPermission('inventory.read', 'inventory.adjust')
    ? '/admin/inventory'
    : '/admin/inventory/notifications';

  const staffDefaultPath = hasAnyPermission('employees.read', 'employees.manage')
    ? '/admin/employees'
    : hasAnyPermission('approvals.review')
      ? '/admin/approvals'
      : '/admin';

  const navItems = [
    {
      to: '/admin',
      label: 'Dashboard',
      icon: <DashboardIcon />,
      visible: true,
      isMatch: (path) => path === '/admin'
    },
    {
      to: storeDefaultPath,
      label: 'Store Management',
      icon: <PackageIcon />,
      visible: hasAnyPermission('products.read', 'products.write', 'prices.propose', 'prices.approve', 'prices.override'),
      isMatch: (path) =>
        path.startsWith('/admin/products') ||
        path.startsWith('/admin/categories') ||
        path.startsWith('/admin/product-attributes') ||
        path.startsWith('/admin/pricing')
    },
    {
      to: inventoryDefaultPath,
      label: 'Inventory Management',
      icon: <PackageIcon />,
      visible: hasAnyPermission('inventory.read', 'inventory.adjust', 'inventory.notifications.manage'),
      isMatch: (path) => path.startsWith('/admin/inventory')
    },
    {
      to: ordersDeliveryDefaultPath,
      label: 'Orders & Deliveries',
      icon: <ShoppingBagIcon />,
      visible: hasAnyPermission('orders.read', 'orders.manage', 'delivery.execute', 'delivery.assign', 'delivery.exception', 'support.read', 'delivery.configure'),
      isMatch: (path) => path.startsWith('/admin/orders') || path.startsWith('/admin/delivery')
    },
    {
      to: '/admin/finance',
      label: 'Finance & Payments',
      icon: <DollarIcon />,
      visible: hasAnyPermission('payments.read', 'payments.verify', 'refunds.manage'),
      isMatch: (path) => path.startsWith('/admin/finance')
    },
    {
      to: '/admin/expenses',
      label: 'Expenses',
      icon: <DollarIcon />,
      visible: hasAnyPermission('expenses.read', 'expenses.create'),
      isMatch: (path) => path.startsWith('/admin/expenses')
    },
    {
      to: '/admin/support',
      label: 'Customer Support',
      icon: <MessageSquareIcon />,
      visible: hasAnyPermission('support.read', 'support.reply', 'support.manage'),
      isMatch: (path) => path.startsWith('/admin/support')
    },
    {
      to: '/admin/customers',
      label: 'Customers',
      icon: <UsersIcon />,
      visible: hasAnyPermission('customers.read', 'customers.edit', 'customers.manage'),
      isMatch: (path) => path.startsWith('/admin/customers')
    },
    {
      to: '/admin/reports',
      label: 'Reports & Analytics',
      icon: <FileTextIcon />,
      visible: hasAnyPermission('reports.view'),
      isMatch: (path) => path.startsWith('/admin/reports')
    },
    {
      to: staffDefaultPath,
      label: 'Staff & Permissions',
      icon: <ShieldIcon />,
      visible: isSuperAdmin || hasAnyPermission('employees.read', 'employees.manage', 'approvals.review'),
      isMatch: (path) =>
        path.startsWith('/admin/employees') ||
        path.startsWith('/admin/roles') ||
        path.startsWith('/admin/approvals')
    },
    {
      to: '/admin/activity-logs',
      label: 'Activity Logs',
      icon: <FileTextIcon />,
      visible: hasAnyPermission('logs.view'),
      isMatch: (path) => path.startsWith('/admin/activity-logs')
    },
    {
      to: '/admin/website',
      label: 'Website Management',
      icon: <SettingsIcon />,
      visible: hasAnyPermission('website.view', 'website.content.edit', 'website.publish'),
      isMatch: (path) => path.startsWith('/admin/website')
    },
    {
      to: '/admin/security',
      label: 'Security Settings',
      icon: <ShieldIcon />,
      visible: isSuperAdmin,
      isMatch: (path) => path.startsWith('/admin/security')
    },
    {
      to: '/admin/settings',
      label: 'Settings',
      icon: <SettingsIcon />,
      visible: true,
      isMatch: (path) => path.startsWith('/admin/settings') || path.startsWith('/admin/business-settings')
    }
  ].filter((item) => item.visible && (!mustChangePassword || item.to === '/admin/settings'));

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
                end={item.to === '/admin'}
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
