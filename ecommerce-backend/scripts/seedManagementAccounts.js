import bcrypt from 'bcryptjs';
import { Op } from 'sequelize';
import { sequelize, User, EmployeeProfile } from '../models/index.js';
import { ensureRbacSeeded, resolveRoleId } from '../services/rbacService.js';
import { recordActivity } from '../services/auditService.js';

const INITIAL_MANAGEMENT_ACCOUNTS = [
  {
    fullName: 'Business Owner',
    username: 'owner',
    email: 'owner@ecommerce.local',
    tempPassword: process.env.DEFAULT_OWNER_PASSWORD || 'Owner@12345',
    role: 'super_admin',
    department: 'Executive Ownership',
    jobTitle: 'Business Owner / Super Admin',
    employeeCode: 'MGT-001'
  },
  {
    fullName: 'Store Manager',
    username: 'storemanager',
    email: 'storemanager@ecommerce.local',
    tempPassword: process.env.DEFAULT_STORE_MANAGER_PASSWORD || 'Store@12345',
    role: 'store_manager',
    department: 'Store & Inventory Management',
    jobTitle: 'Store Manager',
    employeeCode: 'MGT-002'
  },
  {
    fullName: 'Order & Delivery Manager',
    username: 'orderdeliverymanager',
    email: 'orderdeliverymanager@ecommerce.local',
    tempPassword: process.env.DEFAULT_ORDER_DELIVERY_MANAGER_PASSWORD || 'OrderDelivery@12345',
    role: 'order_delivery_manager',
    department: 'Order & Delivery Operations',
    jobTitle: 'Order & Delivery Manager',
    employeeCode: 'MGT-003'
  },
  {
    fullName: 'Finance Manager',
    username: 'financemanager',
    email: 'financemanager@ecommerce.local',
    tempPassword: process.env.DEFAULT_FINANCE_MANAGER_PASSWORD || 'Finance@12345',
    role: 'finance_manager',
    department: 'Finance & Payments',
    jobTitle: 'Finance Manager',
    employeeCode: 'MGT-004'
  },
  {
    fullName: 'Customer Support Manager',
    username: 'supportmanager',
    email: 'supportmanager@ecommerce.local',
    tempPassword: process.env.DEFAULT_SUPPORT_MANAGER_PASSWORD || 'Support@12345',
    role: 'support_manager',
    department: 'Customer Support',
    jobTitle: 'Customer Support Manager',
    employeeCode: 'MGT-005'
  }
];

export async function seedInitialManagementAccounts() {
  await sequelize.authenticate();
  await sequelize.sync();
  await ensureRbacSeeded();

  const results = [];

  for (const spec of INITIAL_MANAGEMENT_ACCOUNTS) {
    const existing = await User.findOne({
      where: {
        [Op.or]: [
          { email: spec.email.toLowerCase() },
          { username: spec.username.toLowerCase() }
        ]
      }
    });

    if (existing) {
      results.push({ username: spec.username, email: spec.email, role: existing.role, status: 'already_exists' });
      continue;
    }

    const roleId = await resolveRoleId(spec.role);
    const passwordHash = await bcrypt.hash(spec.tempPassword, 12);

    const created = await sequelize.transaction(async (transaction) => {
      const user = await User.create(
        {
          fullName: spec.fullName,
          username: spec.username.toLowerCase(),
          email: spec.email.toLowerCase(),
          passwordHash,
          mustChangePassword: true,
          role: spec.role,
          roleId,
          accountStatus: 'active'
        },
        { transaction }
      );

      await EmployeeProfile.create(
        {
          userId: user.id,
          department: spec.department,
          jobTitle: spec.jobTitle,
          employeeCode: spec.employeeCode,
          isAvailableForDelivery: false
        },
        { transaction }
      );

      return user;
    });

    await recordActivity({
      user: created,
      action: 'INITIAL_MANAGEMENT_ACCOUNT_SEEDED',
      entityType: 'User',
      entityId: created.id,
      newValues: { username: created.username, email: created.email, role: created.role }
    });

    results.push({ username: created.username, email: created.email, role: created.role, status: 'created' });
  }

  return results;
}

seedInitialManagementAccounts()
  .then((results) => {
    console.log('Initial management account setup summary:');
    console.table(results);
    process.exit(0);
  })
  .catch((err) => {
    console.error('Failed to seed management accounts:', err);
    process.exit(1);
  });
