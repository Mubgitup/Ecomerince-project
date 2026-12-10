import { NavLink } from 'react-router';
import { useAuth } from '../../context/AuthContext.jsx';

function TabBar({ tabs }) {
  const visible = tabs.filter((t) => t.visible);
  if (visible.length <= 1) return null;

  return (
    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '18px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
      {visible.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          className={({ isActive }) => `admin-btn ${isActive ? 'admin-btn-primary' : 'admin-btn-secondary'}`}
        >
          {t.label}
        </NavLink>
      ))}
    </div>
  );
}

export function StoreSubNav() {
  const { hasAnyPermission } = useAuth();
  return (
    <TabBar
      tabs={[
        { to: '/admin/products', end: true, label: 'Products', visible: hasAnyPermission('products.read', 'products.write') },
        { to: '/admin/products/new', end: true, label: '+ Add Product', visible: hasAnyPermission('products.write') },
        { to: '/admin/categories', end: true, label: 'Categories & Subcategories', visible: hasAnyPermission('products.write') },
        { to: '/admin/product-attributes', end: true, label: 'Product Attributes', visible: hasAnyPermission('products.write') },
        { to: '/admin/pricing', end: true, label: 'Price Control', visible: hasAnyPermission('prices.propose', 'prices.approve', 'prices.override') },
        { to: '/admin/inventory', end: true, label: 'Inventory & Stock', visible: hasAnyPermission('inventory.read', 'inventory.adjust') },
        { to: '/admin/inventory/notifications', end: true, label: 'Back-in-Stock Requests', visible: hasAnyPermission('inventory.notifications.manage') }
      ]}
    />
  );
}

export function OrdersDeliverySubNav() {
  const { hasAnyPermission } = useAuth();
  return (
    <TabBar
      tabs={[
        { to: '/admin/orders', end: false, label: 'Customer Orders', visible: hasAnyPermission('orders.read', 'orders.manage') },
        { to: '/admin/delivery', end: true, label: 'Deliveries & Proof of Delivery', visible: hasAnyPermission('delivery.execute', 'delivery.assign', 'delivery.exception', 'support.read') },
        { to: '/admin/delivery/configuration', end: true, label: 'Delivery Schedule & Pricing', visible: hasAnyPermission('delivery.configure') }
      ]}
    />
  );
}

export function StaffSubNav() {
  const { isSuperAdmin, hasAnyPermission } = useAuth();
  return (
    <TabBar
      tabs={[
        { to: '/admin/employees', end: true, label: 'Staff & Managers', visible: hasAnyPermission('employees.read', 'employees.manage') },
        { to: '/admin/roles', end: true, label: 'Roles & Permissions', visible: isSuperAdmin },
        { to: '/admin/approvals', end: true, label: 'Approvals Queue', visible: hasAnyPermission('approvals.review') }
      ]}
    />
  );
}

export function SettingsSubNav() {
  const { isSuperAdmin, mustChangePassword } = useAuth();
  if (mustChangePassword) return null;
  return (
    <TabBar
      tabs={[
        { to: '/admin/settings', end: true, label: 'Account & Security', visible: true },
        { to: '/admin/business-settings', end: true, label: 'Business Settings', visible: isSuperAdmin }
      ]}
    />
  );
}
