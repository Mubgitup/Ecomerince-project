import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { pathToFileURL } from 'url';
import { Op } from 'sequelize';
import { sequelize, User, EmployeeProfile } from '../models/index.js';
import { ensureRbacSeeded, resolveRoleId } from '../services/rbacService.js';
import { recordActivity } from '../services/auditService.js';
import { validatePasswordStrength } from '../utils/validation.js';

function generateInitialPassword() {
  let password;
  do {
    password = crypto.randomBytes(32).toString('base64url');
  } while (validatePasswordStrength(password));
  return password;
}

const INITIAL_MANAGEMENT_ACCOUNTS = [
  {
    fullName: 'Business Owner',
    username: 'owner',
    email: 'owner@ecommerce.local',
    tempPassword: process.env.DEFAULT_OWNER_PASSWORD,
    role: 'super_admin',
    department: 'Executive Ownership',
    jobTitle: 'Business Owner / Super Admin',
    employeeCode: 'MGT-001'
  },
  {
    fullName: 'Store Manager',
    username: 'storemanager',
    email: 'storemanager@ecommerce.local',
    tempPassword: process.env.DEFAULT_STORE_MANAGER_PASSWORD,
    role: 'store_manager',
    department: 'Store & Inventory Management',
    jobTitle: 'Store Manager',
    employeeCode: 'MGT-002'
  },
  {
    fullName: 'Order & Delivery Manager',
    username: 'orderdeliverymanager',
    email: 'orderdeliverymanager@ecommerce.local',
    tempPassword: process.env.DEFAULT_ORDER_DELIVERY_MANAGER_PASSWORD,
    role: 'order_delivery_manager',
    department: 'Order & Delivery Operations',
    jobTitle: 'Order & Delivery Manager',
    employeeCode: 'MGT-003'
  },
  {
    fullName: 'Finance Manager',
    username: 'financemanager',
    email: 'financemanager@ecommerce.local',
    tempPassword: process.env.DEFAULT_FINANCE_MANAGER_PASSWORD,
    role: 'finance_manager',
    department: 'Finance & Payments',
    jobTitle: 'Finance Manager',
    employeeCode: 'MGT-004'
  },
  {
    fullName: 'Customer Support Manager',
    username: 'supportmanager',
    email: 'supportmanager@ecommerce.local',
    tempPassword: process.env.DEFAULT_SUPPORT_MANAGER_PASSWORD,
    role: 'support_manager',
    department: 'Customer Support',
    jobTitle: 'Customer Support Manager',
    employeeCode: 'MGT-005'
  },
  {
    fullName: 'General Manager',
    username: 'generalmanager',
    email: 'generalmanager@ecommerce.local',
    role: 'general_manager',
    department: 'Business Operations',
    jobTitle: 'General Manager',
    employeeCode: 'MGT-006'
  },
  {
    fullName: 'Website Manager',
    username: 'websitemanager',
    email: 'websitemanager@ecommerce.local',
    role: 'website_manager',
    department: 'Website Operations',
    jobTitle: 'Website Manager',
    employeeCode: 'MGT-007'
  }
];

export async function seedInitialManagementAccounts({ skipDbInit = false } = {}) {
  if (!skipDbInit) {
    await sequelize.authenticate();
    await sequelize.sync();
    await ensureRbacSeeded();
  }

  const results = [];

  for (const spec of INITIAL_MANAGEMENT_ACCOUNTS) {
    const existingProfile = await EmployeeProfile.findOne({
      where: { employeeCode: spec.employeeCode },
      include: [{ model: User, as: 'user' }]
    });

    if (existingProfile?.user) {
      results.push({
        username: existingProfile.user.username || spec.username,
        email: existingProfile.user.email,
        role: existingProfile.user.role,
        status: 'already_exists'
      });
      continue;
    }

    const expectedEmail = spec.email.toLowerCase();
    const expectedUsername = spec.username.toLowerCase();
    const existing = await User.findOne({
      where: {
        [Op.or]: [
          { email: expectedEmail },
          { username: expectedUsername }
        ]
      }
    });

    if (existing) {
      const isExactMatch =
        existing.email === expectedEmail &&
        existing.username === expectedUsername &&
        existing.role === spec.role;

      if (isExactMatch) {
        const profile = await EmployeeProfile.findOne({ where: { userId: existing.id } });
        if (!profile) {
          await EmployeeProfile.create({
            userId: existing.id,
            department: spec.department,
            jobTitle: spec.jobTitle,
            employeeCode: spec.employeeCode,
            isAvailableForDelivery: false
          });
        }
        results.push({ username: existing.username, email: existing.email, role: existing.role, status: 'already_exists' });
      } else {
        const conflictMsg = `Conflict for "${spec.username}" (${spec.role}): existing user ${existing.id} has username="${existing.username}", email="${existing.email}", role="${existing.role}". Existing credentials preserved.`;
        console.warn(`[Management Init Conflict] ${conflictMsg}`);
        results.push({
          username: spec.username,
          email: spec.email,
          role: existing.role,
          status: 'conflict',
          conflict: conflictMsg
        });
      }
      continue;
    }

    if (spec.role === 'super_admin' && !spec.tempPassword) {
      const existingOwner = await User.findOne({ where: { role: 'super_admin' } });
      if (existingOwner) {
        results.push({
          username: existingOwner.username || '(existing Owner)',
          email: existingOwner.email,
          role: existingOwner.role,
          status: 'existing_owner_preserved'
        });
        continue;
      }
      throw new Error('Create the initial Owner with "npm run create-admin" or set DEFAULT_OWNER_PASSWORD before seeding management accounts.');
    }

    const roleId = await resolveRoleId(spec.role);
    const initialPassword = spec.tempPassword || generateInitialPassword();
    const passwordError = validatePasswordStrength(initialPassword);
    if (passwordError) throw new Error(`Invalid initial password configured for ${spec.role}: ${passwordError}`);
    const passwordHash = await bcrypt.hash(initialPassword, 12);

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

    results.push({ username: created.username, email: created.email, role: created.role, status: 'created_with_owner_reset_required' });
  }

  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedInitialManagementAccounts()
    .then((results) => {
      console.log('Initial management account setup summary:');
      console.table(results.map(({ username, email, role, status }) => ({ username, email, role, status })));
      const conflicts = results.filter((r) => r.status === 'conflict');
      if (conflicts.length > 0) {
        console.warn('Conflicts detected (existing accounts were NOT overwritten):');
        conflicts.forEach((c) => console.warn(` - ${c.conflict}`));
      }
      process.exit(0);
    })
    .catch((err) => {
      console.error('Failed to seed management accounts:', err);
      process.exit(1);
    });
}
