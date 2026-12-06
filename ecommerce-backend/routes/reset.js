import express from 'express';
import { env } from '../config/env.js';
import { requireAdmin } from '../middleware/auth.js';

const router = express.Router();

// Disabled by default so destructive database resets can never happen accidentally.
router.post('/', requireAdmin, async (req, res) => {
  if (!env.allowPublicResetRoute) {
    return res.status(403).json({
      error: 'Database reset endpoint is disabled for data safety.'
    });
  }

  return res.status(403).json({
    error: 'Use safe database migrations (npm run db:migrate) instead of resetting tables.'
  });
});

export default router;
