import express from 'express';
import { requireSuperAdmin } from '../middleware/auth.js';
import { listSecurityAccounts, manuallyUnlockAccount } from '../controllers/accountSecurityController.js';

const router = express.Router();

router.get('/accounts', requireSuperAdmin, listSecurityAccounts);
router.post('/accounts/:id/unlock', requireSuperAdmin, manuallyUnlockAccount);

export default router;
