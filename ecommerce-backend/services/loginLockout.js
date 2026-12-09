export const MAX_FAILED_LOGINS = 5;
export const FIRST_LOCKOUT_MS = 15 * 60 * 1000;
export const REPEAT_LOCKOUT_MS = 24 * 60 * 60 * 1000;

export function activeLockoutRemainingMs(user, now = Date.now()) {
  if (!user?.lockoutUntil) return 0;
  return Math.max(0, new Date(user.lockoutUntil).getTime() - now);
}

export function expireLoginLockout(user, now = Date.now()) {
  if (!user?.lockoutUntil || activeLockoutRemainingMs(user, now) > 0) return false;
  user.failedLoginAttempts = 0;
  user.lockoutStartedAt = null;
  user.lockoutUntil = null;
  return true;
}

export function recordFailedLogin(user, now = Date.now()) {
  expireLoginLockout(user, now);
  user.failedLoginAttempts = Math.min(MAX_FAILED_LOGINS, Number(user.failedLoginAttempts || 0) + 1);
  user.lastFailedLoginAt = new Date(now);

  if (user.failedLoginAttempts < MAX_FAILED_LOGINS) {
    return { locked: false, failedAttempts: user.failedLoginAttempts };
  }

  user.loginLockoutLevel = Math.min(2, Number(user.loginLockoutLevel || 0) + 1);
  const durationMs = user.loginLockoutLevel === 1 ? FIRST_LOCKOUT_MS : REPEAT_LOCKOUT_MS;
  user.lockoutStartedAt = new Date(now);
  user.lockoutUntil = new Date(now + durationMs);
  return {
    locked: true,
    lockoutLevel: user.loginLockoutLevel,
    durationMs,
    remainingSeconds: Math.ceil(durationMs / 1000)
  };
}

export function clearLoginSecurityState(user) {
  user.failedLoginAttempts = 0;
  user.loginLockoutLevel = 0;
  user.lastFailedLoginAt = null;
  user.lockoutStartedAt = null;
  user.lockoutUntil = null;
}
