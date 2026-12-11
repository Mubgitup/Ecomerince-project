import {
  ActivityLog,
  Role,
  Permission,
  RolePermission,
  BusinessSetting
} from '../models/index.js';
import {
  ROLE_DEFINITIONS,
  PERMISSION_DEFINITIONS,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_PERMISSION_BACKFILLS,
  normalizeRoleSlug
} from '../config/rbac.js';

export const DEFAULT_BUSINESS_SETTINGS = [
  {
    settingKey: 'store_profile',
    settingValue: {
      storeName: 'Ecomerince Store',
      supportEmail: 'support@ecomerince.local',
      supportPhone: '+1 (555) 010-2000',
      businessHours: 'Mon-Sat, 9:00 AM - 6:00 PM'
    },
    description: 'Public store branding and customer support contact information.'
  },
  {
    settingKey: 'approval_policies',
    settingValue: {
      priceChangeRequiresApproval: true,
      priceChangeThresholdPercent: 10,
      refundApprovalRequired: true,
      refundApprovalThresholdCents: 10000,
      expenseApprovalRequired: true,
      expenseApprovalThresholdCents: 50000,
      deliveryExceptionRequiresManager: true
    },
    description: 'Controls which sensitive operational changes require manager or owner approval.'
  },
  {
    settingKey: 'order_policies',
    settingValue: {
      allowBackordersDefault: false,
      otpExpiryMinutes: 20,
      maxOtpAttempts: 5,
      allowCustomerCancelBeforeStatus: 'Packed'
    },
    description: 'Order cancellation, stock backorder, and OTP delivery confirmation rules.'
  }
];

export async function ensureRbacSeeded() {
  const roleBySlug = new Map();
  for (const def of ROLE_DEFINITIONS) {
    const [role] = await Role.findOrCreate({
      where: { slug: def.slug },
      defaults: def
    });
    roleBySlug.set(def.slug, role);
  }

  const permByCode = new Map();
  for (const pDef of PERMISSION_DEFINITIONS) {
    const [perm] = await Permission.findOrCreate({
      where: { code: pDef.code },
      defaults: pDef
    });
    permByCode.set(pDef.code, perm);
  }

  // Only seed default role permissions for roles that have 0 mapped permissions yet
  for (const [slug, codes] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
    const role = roleBySlug.get(slug);
    if (!role) continue;
    const existingCount = await RolePermission.count({ where: { roleId: role.id } });
    if (existingCount === 0 && codes.length > 0) {
      for (const code of codes) {
        const perm = permByCode.get(code);
        if (perm) {
          await RolePermission.findOrCreate({
            where: { roleId: role.id, permissionId: perm.id },
            defaults: { roleId: role.id, permissionId: perm.id }
          });
        }
      }
    }
  }

  for (const backfill of ROLE_PERMISSION_BACKFILLS) {
    const alreadyApplied = await ActivityLog.findOne({
      where: { action: backfill.action, entityType: 'RoleBackfill' },
      attributes: ['id']
    });
    if (alreadyApplied) continue;
    const permission = permByCode.get(backfill.permissionCode);
    if (!permission) continue;
    const grantedRoles = [];
    for (const slug of backfill.roleSlugs) {
      const role = roleBySlug.get(slug);
      if (!role) continue;
      const [, created] = await RolePermission.findOrCreate({
        where: { roleId: role.id, permissionId: permission.id },
        defaults: { roleId: role.id, permissionId: permission.id }
      });
      if (created) grantedRoles.push(slug);
    }
    await ActivityLog.create({
      action: backfill.action,
      entityType: 'RoleBackfill',
      entityId: permission.id,
      newValues: { permissionCode: backfill.permissionCode, roles: grantedRoles }
    });
  }

  for (const setting of DEFAULT_BUSINESS_SETTINGS) {
    await BusinessSetting.findOrCreate({
      where: { settingKey: setting.settingKey },
      defaults: setting
    });
  }

  return { roleBySlug, permByCode };
}

export async function getUserPermissions(user) {
  if (!user) return [];
  const slug = normalizeRoleSlug(user.role);

  if (slug === 'super_admin') {
    return PERMISSION_DEFINITIONS.map((p) => p.code);
  }

  const role = await Role.findOne({
    where: { slug },
    include: [{ model: Permission, as: 'permissions', attributes: ['code'] }]
  });

  if (!role || !Array.isArray(role.permissions)) {
    return DEFAULT_ROLE_PERMISSIONS[slug] || [];
  }

  return role.permissions.map((p) => p.code);
}

export async function resolveRoleId(roleSlug) {
  const normalized = normalizeRoleSlug(roleSlug);
  const role = await Role.findOne({ where: { slug: normalized } });
  return role ? role.id : null;
}
