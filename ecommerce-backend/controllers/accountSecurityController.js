import { Op } from 'sequelize';
import { sequelize, User } from '../models/index.js';
import { recordActivity } from '../services/auditService.js';
import { sanitizeText } from '../utils/validation.js';

export async function listSecurityAccounts(req, res, next) {
  try {
    const search = sanitizeText(req.query.search || '', 100);
    const where = {
      [Op.or]: [
        { lockoutUntil: { [Op.gt]: new Date() } },
        { failedLoginAttempts: { [Op.gt]: 0 } }
      ]
    };
    let accounts = await User.findAll({
      where,
      attributes: [
        'id', 'fullName', 'username', 'email', 'role', 'accountStatus',
        'failedLoginAttempts', 'loginLockoutLevel', 'lastFailedLoginAt',
        'lockoutStartedAt', 'lockoutUntil', 'lastLoginAt'
      ],
      order: [['lockoutUntil', 'DESC'], ['lastFailedLoginAt', 'DESC']],
      limit: 200
    });

    if (search) {
      const query = search.toLowerCase();
      accounts = accounts.filter((account) =>
        account.fullName.toLowerCase().includes(query) ||
        account.email.toLowerCase().includes(query) ||
        (account.username || '').toLowerCase().includes(query)
      );
    }

    return res.json({ accounts });
  } catch (err) {
    return next(err);
  }
}

export async function manuallyUnlockAccount(req, res, next) {
  try {
    const reason = sanitizeText(req.body.reason || '', 500);
    if (reason.length < 5) return res.status(400).json({ error: 'Provide a reason of at least 5 characters.' });

    const result = await sequelize.transaction(async (transaction) => {
      const target = await User.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!target) return null;
      const previousValues = {
        failedLoginAttempts: target.failedLoginAttempts,
        loginLockoutLevel: target.loginLockoutLevel,
        lockoutStartedAt: target.lockoutStartedAt,
        lockoutUntil: target.lockoutUntil
      };
      target.failedLoginAttempts = 0;
      target.loginLockoutLevel = 0;
      target.lastFailedLoginAt = null;
      target.lockoutStartedAt = null;
      target.lockoutUntil = null;
      await target.save({ transaction });
      return { target, previousValues };
    });

    if (!result) return res.status(404).json({ error: 'Account not found.' });
    await recordActivity({
      user: req.user,
      action: 'ACCOUNT_MANUALLY_UNLOCKED',
      entityType: 'User',
      entityId: result.target.id,
      previousValues: result.previousValues,
      newValues: { failedLoginAttempts: 0, loginLockoutLevel: 0, lockoutUntil: null },
      reason,
      ipAddress: req.ip
    });

    return res.json({ message: `Login security state reset for ${result.target.email}.` });
  } catch (err) {
    return next(err);
  }
}
