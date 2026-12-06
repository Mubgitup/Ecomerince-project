import { User } from '../models/index.js';

export async function attachCurrentUser(req, res, next) {
  try {
    if (!req.session || !req.session.userId) {
      req.user = null;
      return next();
    }

    const user = await User.findByPk(req.session.userId);
    if (!user || user.accountStatus !== 'active') {
      delete req.session.userId;
      delete req.session.userRole;
      req.user = null;
      return next();
    }

    req.user = user;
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

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  return next();
}
