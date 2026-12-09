import { ActivityLog } from '../models/index.js';

export async function recordActivity(
  {
    user = null,
    action,
    entityType,
    entityId = null,
    previousValues = null,
    newValues = null,
    reason = null,
    ipAddress = null
  },
  options = {}
) {
  try {
    return await ActivityLog.create(
      {
        userId: user?.id || null,
        userEmail: user?.email || null,
        userRole: user?.role || null,
        ipAddress: ipAddress ? String(ipAddress).slice(0, 45) : null,
        action,
        entityType,
        entityId: entityId ? String(entityId) : null,
        previousValues,
        newValues,
        reason
      },
      options
    );
  } catch (err) {
    console.error('Failed to record activity log:', err.message);
    return null;
  }
}
