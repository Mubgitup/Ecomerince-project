import { User, EmployeeProfile } from '../models/index.js';
import { normalizeRoleSlug } from '../config/rbac.js';
import { getUserPermissions } from '../services/rbacService.js';

function shouldEnforcePasswordChange(user) {
  return Boolean(user?.mustChangePassword);
}

export async function attachCurrentUser(req, res, next) {
  try {
    if (!req.session || !req.session.userId) {
      req.user = null;
      req.userRole = 'guest';
      req.userPermissions = [];
      return next();
    }

    const user = await User.findByPk(req.session.userId, {
      include: [{ model: EmployeeProfile, as: 'employeeProfile' }]
    });
    if (!user || user.accountStatus !== 'active') {
      delete req.session.userId;
      delete req.session.userRole;
      req.user = null;
      req.userRole = 'guest';
      req.userPermissions = [];
      return next();
    }

    req.user = user;
    req.userRole = normalizeRoleSlug(user.role);
    req.userPermissions = await getUserPermissions(user);
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }
  return next();
}

export function requirePasswordChanged(req, res, next) {
  if (shouldEnforcePasswordChange(req.user)) {
    return res.status(403).json({
      error: 'You must change your temporary password before accessing management or operational features.',
      code: 'PASSWORD_CHANGE_REQUIRED'
    });
  }
  return next();
}

export function requireStaff(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.userRole === 'customer' || req.userRole === 'guest') {
    return res.status(403).json({ error: 'Staff or management access required.' });
  }
  if (shouldEnforcePasswordChange(req.user)) {
    return res.status(403).json({
      error: 'You must change your temporary password before accessing management modules.',
      code: 'PASSWORD_CHANGE_REQUIRED'
    });
  }
  return next();
}

export function requireSuperAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.userRole !== 'super_admin') {
    return res.status(403).json({ error: 'Business Owner / Super Admin access required.' });
  }
  if (shouldEnforcePasswordChange(req.user)) {
    return res.status(403).json({
      error: 'You must change your temporary password before accessing Super Admin controls.',
      code: 'PASSWORD_CHANGE_REQUIRED'
    });
  }
  return next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (shouldEnforcePasswordChange(req.user)) {
      return res.status(403).json({
        error: 'You must change your temporary password first.',
        code: 'PASSWORD_CHANGE_REQUIRED'
      });
    }
    if (req.userRole === 'super_admin' || allowedRoles.includes(req.userRole)) {
      return next();
    }
    return res.status(403).json({ error: 'You do not have the required role for this action.' });
  };
}

export function requirePermission(...requiredPermissions) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (shouldEnforcePasswordChange(req.user)) {
      return res.status(403).json({
        error: 'You must change your temporary password before accessing this module.',
        code: 'PASSWORD_CHANGE_REQUIRED'
      });
    }
    if (req.userRole === 'super_admin') {
      return next();
    }
    const permSet = new Set(req.userPermissions || []);
    const hasAny = requiredPermissions.some((p) => permSet.has(p));
    if (!hasAny) {
      return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    }
    return next();
  };
}

export const requireAdmin = requireStaff;
