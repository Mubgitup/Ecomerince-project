export const ROLE_LEVELS = {
  super_admin: 1,
  general_manager: 2,
  store_manager: 2,
  order_delivery_manager: 2,
  finance_manager: 2,
  support_manager: 2,
  website_manager: 2,
  store_staff: 3,
  order_staff: 3,
  finance_staff: 3,
  delivery_staff: 3,
  support_staff: 3,
  inventory_staff: 3,
  customer: 4
};

export const ROLE_DEFINITIONS = [
  {
    slug: 'super_admin',
    name: 'Business Owner / Super Admin',
    level: 1,
    description: 'Full business ownership and unrestricted authority over all departments, settings, staff, and approvals.'
  },
  {
    slug: 'store_manager',
    name: 'Store & Inventory Manager',
    level: 2,
    description: 'Combines Store Management and Inventory Management: products, categories, pricing, incoming stock, damaged/expired/missing adjustments, and inventory reports.'
  },
  {
    slug: 'order_delivery_manager',
    name: 'Order & Delivery Manager',
    level: 2,
    description: 'Combines Order Management and Delivery Management: order processing, packing, courier assignment, delivery tracking, failed/delayed delivery resolution.'
  },
  {
    slug: 'finance_manager',
    name: 'Finance Manager',
    level: 2,
    description: 'Monitors payments, verifies manual/COD payments, manages authorized refunds, and generates financial reports.'
  },
  {
    slug: 'support_manager',
    name: 'Customer Relations Manager',
    level: 2,
    description: 'Handles customer records, inquiries, complaints, support cases, and return/refund coordination.'
  },
  {
    slug: 'website_manager',
    name: 'Website Manager',
    level: 2,
    description: 'Manages approved public website content, branding, navigation, and publishing.'
  },
  {
    slug: 'general_manager',
    name: 'General Manager',
    level: 2,
    description: 'Supervises daily business operations, employees, departments, escalations, and operational approvals.'
  },
  {
    slug: 'store_staff',
    name: 'Store Management Staff',
    level: 3,
    description: 'Manages catalog products, descriptions, images, availability, and proposes price changes.'
  },
  {
    slug: 'inventory_staff',
    name: 'Inventory Management Staff',
    level: 3,
    description: 'Monitors stock levels, incoming stock, stock adjustments, damaged goods, and low-stock alerts.'
  },
  {
    slug: 'order_staff',
    name: 'Order Management Staff',
    level: 3,
    description: 'Reviews, confirms, packs, and dispatches orders, and coordinates delivery assignments.'
  },
  {
    slug: 'finance_staff',
    name: 'Finance & Payments Staff',
    level: 3,
    description: 'Monitors transactions, verifies manual/COD payments, and manages refund reviews.'
  },
  {
    slug: 'delivery_staff',
    name: 'Delivery Staff',
    level: 3,
    description: 'Handles assigned deliveries, records delivery progress, failed attempts, and OTP receipt confirmations.'
  },
  {
    slug: 'support_staff',
    name: 'Customer Support Staff',
    level: 3,
    description: 'Handles customer inquiries, support tickets, order/delivery complaints, and escalations.'
  },
  {
    slug: 'customer',
    name: 'Customer',
    level: 4,
    description: 'Standard customer storefront account.'
  }
];

export const PERMISSION_DEFINITIONS = [
  { code: 'dashboard.owner', name: 'Owner Dashboard', category: 'Dashboard' },
  { code: 'dashboard.manager', name: 'Manager Dashboard', category: 'Dashboard' },
  { code: 'products.read', name: 'View Products', category: 'Store' },
  { code: 'products.write', name: 'Create & Edit Products', category: 'Store' },
  { code: 'products.delete', name: 'Archive or Delete Products', category: 'Store' },
  { code: 'prices.propose', name: 'Propose Price Changes', category: 'Store' },
  { code: 'prices.approve', name: 'Approve Price Changes', category: 'Store' },
  { code: 'prices.override', name: 'Override Prices Directly', category: 'Store' },
  { code: 'inventory.read', name: 'View Inventory & Movements', category: 'Inventory' },
  { code: 'inventory.adjust', name: 'Adjust Stock & Record Incoming', category: 'Inventory' },
  { code: 'inventory.notifications.manage', name: 'Manage Back-in-Stock Notifications', category: 'Inventory' },
  { code: 'orders.read', name: 'View All Orders', category: 'Orders' },
  { code: 'orders.manage', name: 'Confirm, Pack & Update Orders', category: 'Orders' },
  { code: 'payments.read', name: 'View Payments & Financial Summary', category: 'Finance' },
  { code: 'payments.verify', name: 'Verify Manual & COD Payments', category: 'Finance' },
  { code: 'refunds.manage', name: 'Review & Process Refunds', category: 'Finance' },
  { code: 'delivery.assign', name: 'Assign & Monitor All Deliveries', category: 'Delivery' },
  { code: 'delivery.execute', name: 'Execute Assigned Deliveries & OTP', category: 'Delivery' },
  { code: 'delivery.exception', name: 'Authorize Delivery Exceptions & Disputes', category: 'Delivery' },
  { code: 'delivery.configure', name: 'Configure Delivery Rules & Schedules', category: 'Delivery' },
  { code: 'support.read', name: 'View Support Tickets', category: 'Support' },
  { code: 'support.reply', name: 'Reply & Manage Assigned Tickets', category: 'Support' },
  { code: 'support.manage', name: 'Assign & Escalate Support Tickets', category: 'Support' },
  { code: 'customers.read', name: 'View Customer Profiles', category: 'Customers' },
  { code: 'customers.edit', name: 'Edit Permitted Customer Details', category: 'Customers' },
  { code: 'customers.manage', name: 'Suspend or Reactivate Customers', category: 'Customers' },
  { code: 'employees.read', name: 'View Employees & Performance', category: 'Organization' },
  { code: 'employees.manage', name: 'Create & Manage Employees', category: 'Organization' },
  { code: 'managers.manage', name: 'Appoint & Manage General Managers', category: 'Organization' },
  { code: 'rbac.manage', name: 'Manage Roles & Permissions', category: 'Organization' },
  { code: 'approvals.review', name: 'Review Operational Approval Requests', category: 'Governance' },
  { code: 'reports.view', name: 'View Business & Financial Reports', category: 'Governance' },
  { code: 'logs.view', name: 'View Activity & Audit Logs', category: 'Governance' },
  { code: 'settings.manage', name: 'Configure Business Settings', category: 'Governance' },
  { code: 'expenses.read', name: 'View Expenses', category: 'Finance' },
  { code: 'expenses.create', name: 'Record Expenses', category: 'Finance' },
  { code: 'website.view', name: 'View Website Operations', category: 'Website' },
  { code: 'website.branding.edit', name: 'Edit Website Branding', category: 'Website' },
  { code: 'website.navigation.edit', name: 'Edit Website Navigation', category: 'Website' },
  { code: 'website.content.edit', name: 'Edit Website Content', category: 'Website' },
  { code: 'website.publish', name: 'Publish Website Content', category: 'Website' },
  { code: 'website.history.view', name: 'View Website Publishing History', category: 'Website' }
];

export const DEFAULT_ROLE_PERMISSIONS = {
  super_admin: PERMISSION_DEFINITIONS.map((p) => p.code),
  store_manager: [
    'products.read',
    'products.write',
    'products.delete',
    'prices.propose',
    'inventory.read',
    'inventory.adjust',
    'inventory.notifications.manage',
    'reports.view'
  ],
  order_delivery_manager: [
    'products.read',
    'inventory.read',
    'orders.read',
    'orders.manage',
    'payments.read',
    'delivery.assign',
    'delivery.execute',
    'delivery.exception',
    'delivery.configure',
    'support.read',
    'customers.read',
    'reports.view'
  ],
  finance_manager: [
    'products.read',
    'inventory.read',
    'orders.read',
    'prices.propose',
    'payments.read',
    'payments.verify',
    'refunds.manage',
    'expenses.read',
    'expenses.create',
    'reports.view'
  ],
  support_manager: [
    'products.read',
    'inventory.read',
    'orders.read',
    'support.read',
    'support.reply',
    'support.manage',
    'customers.read',
    'customers.edit',
    'reports.view'
  ],
  general_manager: [
    'dashboard.manager',
    'products.read',
    'prices.propose',
    'prices.approve',
    'inventory.read',
    'orders.read',
    'payments.read',
    'expenses.read',
    'delivery.assign',
    'delivery.exception',
    'support.read',
    'customers.read',
    'employees.read',
    'approvals.review',
    'reports.view',
    'logs.view',
    'website.view'
  ],
  store_staff: [
    'products.read',
    'products.write',
    'prices.propose',
    'inventory.read'
  ],
  inventory_staff: [
    'products.read',
    'inventory.read',
    'inventory.adjust',
    'inventory.notifications.manage'
  ],
  order_staff: [
    'orders.read',
    'orders.manage',
    'delivery.assign',
    'customers.read',
    'inventory.read'
  ],
  finance_staff: [
    'orders.read',
    'payments.read',
    'payments.verify',
    'refunds.manage',
    'reports.view'
  ],
  delivery_staff: [
    'delivery.execute'
  ],
  support_staff: [
    'support.read',
    'support.reply',
    'support.manage',
    'orders.read',
    'customers.read'
  ],
  website_manager: [
    'dashboard.manager',
    'website.view',
    'website.branding.edit',
    'website.navigation.edit',
    'website.content.edit',
    'website.publish',
    'website.history.view'
  ],
  customer: []
};

// One-time additions for permissions introduced after a role was first seeded.
// Activity logs act as the idempotency marker so custom role edits are not
// continuously overwritten on every server start.
export const ROLE_PERMISSION_BACKFILLS = [
  {
    action: 'RBAC_BACKFILL_INVENTORY_NOTIFICATIONS',
    permissionCode: 'inventory.notifications.manage',
    roleSlugs: ['store_manager', 'inventory_staff']
  }
];

export function isStaffRole(role) {
  return Boolean(role && role !== 'customer');
}

export function normalizeRoleSlug(role) {
  if (role === 'admin') return 'super_admin';
  return role || 'customer';
}
