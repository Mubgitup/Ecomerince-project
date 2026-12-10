import express from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/index.js';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { recordActivity } from '../services/auditService.js';
import { isValidEmail, isValidUsername, sanitizeText, validatePasswordStrength } from '../utils/validation.js';
import {
  createCustomerAddress,
  deleteCustomerAddress,
  listCustomerAddresses,
  setDefaultCustomerAddress,
  updateCustomerAddress
} from '../controllers/customerAddressController.js';

const router = express.Router();

router.use(requireAuth);

router.get('/profile', (req, res) => {
  res.json({ user: req.user.toSafeJSON() });
});

router.get('/addresses', listCustomerAddresses);
router.post('/addresses', createCustomerAddress);
router.put('/addresses/:id', updateCustomerAddress);
router.put('/addresses/:id/default', setDefaultCustomerAddress);
router.delete('/addresses/:id', deleteCustomerAddress);

router.put('/profile', async (req, res, next) => {
  try {
    const fullName = sanitizeText(req.body.fullName ?? req.user.fullName, 120);
    const email = sanitizeText(req.body.email ?? req.user.email, 191).toLowerCase();
    const rawUsername = req.body.username !== undefined ? sanitizeText(req.body.username, 60).toLowerCase() : req.user.username;
    const phone = sanitizeText(req.body.phone ?? req.user.phone ?? '', 30);
    const shippingAddress = sanitizeText(req.body.shippingAddress ?? req.user.shippingAddress ?? '', 500);

    if (fullName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (rawUsername && !isValidUsername(rawUsername)) {
      return res.status(400).json({
        error: 'Username must be 3-40 characters (letters, numbers, dot, underscore, hyphen).'
      });
    }

    if (email !== req.user.email) {
      const existingEmail = await User.findOne({ where: { email } });
      if (existingEmail && existingEmail.id !== req.user.id) {
        return res.status(409).json({ error: 'That email address is already in use.' });
      }
    }

    if (rawUsername && rawUsername !== req.user.username) {
      const existingUsername = await User.findOne({ where: { username: rawUsername } });
      if (existingUsername && existingUsername.id !== req.user.id) {
        return res.status(409).json({ error: 'That username is already in use.' });
      }
    }

    const previousValues = {
      fullName: req.user.fullName,
      username: req.user.username,
      email: req.user.email
    };

    // Never allow role or accountStatus updates from profile endpoint
    req.user.fullName = fullName;
    req.user.email = email;
    req.user.username = rawUsername || null;
    req.user.phone = phone;
    req.user.shippingAddress = shippingAddress;
    await req.user.save();

    await recordActivity({
      user: req.user,
      action: 'ACCOUNT_PROFILE_UPDATED',
      entityType: 'User',
      entityId: req.user.id,
      previousValues,
      newValues: { fullName: req.user.fullName, username: req.user.username, email: req.user.email }
    });

    return res.json({
      message: 'Profile updated successfully.',
      user: req.user.toSafeJSON()
    });
  } catch (err) {
    return next(err);
  }
});

router.put('/change-password', async (req, res, next) => {
  try {
    const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword = typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';
    const forceRelogin = Boolean(req.body.reauthenticate);

    if (!currentPassword) {
      return res.status(400).json({ error: 'Current password is required.' });
    }

    const passwordError = validatePasswordStrength(newPassword);
    if (passwordError) {
      return res.status(400).json({ error: passwordError });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New password and confirmation do not match.' });
    }
    if (newPassword === currentPassword) {
      return res.status(400).json({ error: 'New password must be different from your current temporary password.' });
    }

    const userWithPassword = await User.scope('withPassword').findByPk(req.user.id);
    if (!userWithPassword) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const isMatch = await bcrypt.compare(currentPassword, userWithPassword.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const wasForcedFirstLogin = Boolean(userWithPassword.mustChangePassword);
    userWithPassword.passwordHash = await bcrypt.hash(newPassword, 12);
    userWithPassword.mustChangePassword = false;
    await userWithPassword.save();

    await recordActivity({
      user: req.user,
      action: wasForcedFirstLogin ? 'FIRST_LOGIN_PASSWORD_CHANGED' : 'ACCOUNT_PASSWORD_CHANGED',
      entityType: 'User',
      entityId: req.user.id,
      reason: wasForcedFirstLogin ? 'Replaced initial temporary password' : 'User updated password'
    });

    if (wasForcedFirstLogin || forceRelogin) {
      return req.session.destroy(() => {
        res.clearCookie('ecom.sid', {
          httpOnly: true,
          sameSite: 'lax',
          secure: env.isProduction
        });
        return res.json({
          message: 'Password updated! Please sign in again with your new password.',
          requireRelogin: true
        });
      });
    }

    return res.json({
      message: 'Password updated successfully.',
      requireRelogin: false
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
