import express from 'express';
import { requirePermission, requireStaff, requireSuperAdmin } from '../middleware/auth.js';
import {
  getUnifiedDashboard,
  getOwnerDashboard,
  getManagerDashboard,
  listEmployees,
  createEmployee,
  updateEmployee,
  resetEmployeePassword,
  listRolesAndPermissions,
  updateRolePermissions,
  listApprovals,
  reviewApprovalRequest,
  getBusinessReports,
  listActivityLogs,
  listBusinessSettings,
  updateBusinessSetting
} from '../controllers/adminOrgController.js';

const router = express.Router();

router.get('/dashboard', requireStaff, getUnifiedDashboard);
router.get('/owner-dashboard', requireSuperAdmin, getOwnerDashboard);
router.get('/manager-dashboard', requirePermission('dashboard.manager', 'dashboard.owner'), getManagerDashboard);

router.get('/employees', requirePermission('employees.read', 'employees.manage'), listEmployees);
router.post('/employees', requirePermission('employees.manage'), createEmployee);
router.put('/employees/:id', requirePermission('employees.manage'), updateEmployee);
router.post('/employees/:id/reset-password', requirePermission('employees.manage'), resetEmployeePassword);

router.get('/roles', requirePermission('rbac.manage', 'employees.read'), listRolesAndPermissions);
router.put('/roles/:roleId/permissions', requireSuperAdmin, updateRolePermissions);

router.get('/approvals', requirePermission('approvals.review'), listApprovals);
router.post('/approvals/:id/review', requirePermission('approvals.review'), reviewApprovalRequest);

router.get('/reports', requirePermission('reports.view'), getBusinessReports);
router.get('/activity-logs', requirePermission('logs.view'), listActivityLogs);

router.get('/settings', requirePermission('settings.manage', 'dashboard.manager'), listBusinessSettings);
router.put('/settings/:key', requireSuperAdmin, updateBusinessSetting);

export default router;
