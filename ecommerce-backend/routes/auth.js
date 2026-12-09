import express from 'express';
import { authLimiter, loginBurstLimiter, loginDailyLimiter } from '../middleware/rateLimiters.js';
import {
  getCsrf,
  getMe,
  register,
  login,
  logout,
  forgotPassword,
  resetPassword
} from '../controllers/authController.js';

const router = express.Router();

router.get('/csrf', getCsrf);
router.get('/me', getMe);
router.post('/register', authLimiter, register);
router.post('/login', loginBurstLimiter, loginDailyLimiter, login);
router.post('/logout', logout);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);

export default router;
