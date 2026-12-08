import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Op } from 'sequelize';
import { sequelize, User, EmployeeProfile, PasswordResetToken } from '../models/index.js';
import { env } from '../config/env.js';
import { ensureCsrfToken } from '../middleware/csrf.js';
import { mergeGuestCartToUser } from '../utils/cartHelper.js';
import { isValidEmail, isValidUsername, sanitizeText, validatePasswordStrength } from '../utils/validation.js';
import { getUserPermissions, resolveRoleId } from '../services/rbacService.js';
import { recordActivity } from '../services/auditService.js';

const DUMMY_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO7H4e7c7J7uO2a9X0U8mN6h5q4z3y2xW';

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

export function getCsrf(req, res) {
  const csrfToken = ensureCsrfToken(req);
  return res.json({ csrfToken });
}

export function getMe(req, res) {
  const csrfToken = ensureCsrfToken(req);
  return res.json({
    user: req.user ? req.user.toSafeJSON() : null,
    permissions: req.userPermissions || [],
    csrfToken
  });
}

export async function register(req, res, next) {
  try {
    const fullName = sanitizeText(req.body.fullName, 120);
    const usernameInput = req.body.username ? sanitizeText(req.body.username, 60).toLowerCase() : null;
    const email = sanitizeText(req.body.email, 191).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (fullName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (usernameInput && !isValidUsername(usernameInput)) {
      return res.status(400).json({ error: 'Username must be 3-40 characters (letters, numbers, dot, underscore, hyphen).' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }

    const passwordError = validatePasswordStrength(password);
    if (passwordError) {
      return res.status(400).json({ error: passwordError });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Password and confirmation password do not match.' });
    }

    const existingUser = await User.findOne({
      where: usernameInput
        ? { [Op.or]: [{ email }, { username: usernameInput }] }
        : { email }
    });
    if (existingUser) {
      return res.status(409).json({ error: 'An account with this email or username already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const customerRoleId = await resolveRoleId('customer');
    const user = await User.create({
      fullName,
      username: usernameInput || null,
      email,
      passwordHash,
      mustChangePassword: false,
      role: 'customer',
      roleId: customerRoleId,
      accountStatus: 'active',
      lastLoginAt: new Date()
    });

    const guestCartId = req.session?.guestCartId;
    await regenerateSession(req);
    req.session.userId = user.id;
    req.session.userRole = user.role;
    const csrfToken = ensureCsrfToken(req);

    if (guestCartId) {
      await mergeGuestCartToUser(guestCartId, user.id);
    }

    await saveSession(req);
    await recordActivity({
      user,
      action: 'USER_REGISTERED',
      entityType: 'User',
      entityId: user.id,
      newValues: { email: user.email, username: user.username, role: 'customer' }
    });

    return res.status(201).json({
      user: user.toSafeJSON(),
      permissions: [],
      csrfToken
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const rawIdentifier = req.body.identifier ?? req.body.email ?? req.body.username ?? '';
    const identifier = sanitizeText(String(rawIdentifier), 191).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const rememberMe = Boolean(req.body.rememberMe);

    if (!identifier || !password) {
      return res.status(400).json({ error: 'Username or email and password are required.' });
    }

    const user = await User.scope('withPassword').findOne({
      where: {
        [Op.or]: [{ email: identifier }, { username: identifier }]
      },
      include: [{ model: EmployeeProfile, as: 'employeeProfile' }]
    });
    const hashToCompare = user ? user.passwordHash : DUMMY_HASH;
    const isMatch = await bcrypt.compare(password, hashToCompare);

    if (!user || !isMatch) {
      return res.status(401).json({ error: 'Invalid username/email or password.' });
    }

    if (user.accountStatus !== 'active') {
      return res.status(403).json({ error: 'This account has been suspended. Please contact management.' });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const guestCartId = req.session?.guestCartId;
    await regenerateSession(req);
    req.session.userId = user.id;
    req.session.userRole = user.role;
    req.session.cookie.maxAge = rememberMe
      ? 7 * 24 * 60 * 60 * 1000
      : 24 * 60 * 60 * 1000;

    const csrfToken = ensureCsrfToken(req);

    if (guestCartId) {
      await mergeGuestCartToUser(guestCartId, user.id);
    }

    await saveSession(req);
    const permissions = await getUserPermissions(user);

    await recordActivity({
      user,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user.id
    });

    return res.json({
      user: user.toSafeJSON(),
      permissions,
      csrfToken
    });
  } catch (err) {
    return next(err);
  }
}

export async function logout(req, res) {
  const actor = req.user || null;
  if (actor) {
    await recordActivity({
      user: actor,
      action: 'USER_LOGOUT',
      entityType: 'User',
      entityId: actor.id
    });
  }

  if (!req.session) {
    res.clearCookie('ecom.sid');
    return res.json({ message: 'Logged out successfully.' });
  }

  return req.session.destroy((err) => {
    res.clearCookie('ecom.sid', {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.isProduction
    });
    if (err) {
      return res.status(500).json({ error: 'Failed to clear session cleanly.' });
    }
    return res.json({ message: 'Logged out successfully.' });
  });
}

export async function forgotPassword(req, res, next) {
  try {
    const email = sanitizeText(req.body.email, 191).toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }

    const genericMessage = 'If an account with that email exists, password reset instructions have been prepared.';
    const user = await User.findOne({ where: { email, accountStatus: 'active' } });
    if (!user) {
      return res.json({ message: genericMessage });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await sequelize.transaction(async (transaction) => {
      await PasswordResetToken.update(
        { usedAt: new Date() },
        { where: { userId: user.id, usedAt: null }, transaction }
      );
      await PasswordResetToken.create(
        { userId: user.id, tokenHash, expiresAt },
        { transaction }
      );
    });

    if (!env.isProduction && !env.smtp.host) {
      const resetUrl = `${env.frontendUrl}/reset-password?token=${rawToken}`;
      console.log(`[DEV PASSWORD RESET] Reset URL for ${user.email}: ${resetUrl}`);
    }

    return res.json({
      message: genericMessage,
      deliveryMode: env.smtp.host ? 'email' : 'development-console'
    });
  } catch (err) {
    return next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const token = typeof req.body.token === 'string' ? req.body.token.trim() : '';
    const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword = typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!token || token.length < 32) {
      return res.status(400).json({ error: 'Invalid or expired password reset token.' });
    }

    const passwordError = validatePasswordStrength(newPassword);
    if (passwordError) {
      return res.status(400).json({ error: passwordError });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'Password and confirmation password do not match.' });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const resetRecord = await PasswordResetToken.findOne({
      where: {
        tokenHash,
        usedAt: null,
        expiresAt: { [Op.gt]: new Date() }
      }
    });

    if (!resetRecord) {
      return res.status(400).json({ error: 'Invalid or expired password reset token.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await sequelize.transaction(async (transaction) => {
      await User.update(
        { passwordHash, mustChangePassword: false },
        { where: { id: resetRecord.userId }, transaction }
      );
      resetRecord.usedAt = new Date();
      await resetRecord.save({ transaction });
    });

    return res.json({ message: 'Password has been reset successfully. You can now log in.' });
  } catch (err) {
    return next(err);
  }
}
