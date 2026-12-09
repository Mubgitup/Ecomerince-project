import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRST_LOCKOUT_MS,
  MAX_FAILED_LOGINS,
  REPEAT_LOCKOUT_MS,
  activeLockoutRemainingMs,
  clearLoginSecurityState,
  expireLoginLockout,
  recordFailedLogin
} from '../services/loginLockout.js';

function accountState() {
  return {
    failedLoginAttempts: 0,
    loginLockoutLevel: 0,
    lastFailedLoginAt: null,
    lockoutStartedAt: null,
    lockoutUntil: null
  };
}

test('failed attempts one through four do not lock an account', () => {
  const account = accountState();
  const start = Date.UTC(2026, 0, 1);
  for (let attempt = 1; attempt < MAX_FAILED_LOGINS; attempt += 1) {
    const result = recordFailedLogin(account, start + attempt * 1000);
    assert.equal(result.locked, false);
    assert.equal(account.failedLoginAttempts, attempt);
    assert.equal(account.lockoutUntil, null);
  }
});

test('the fifth consecutive failure starts a fifteen minute lockout', () => {
  const account = accountState();
  const start = Date.UTC(2026, 0, 1);
  for (let attempt = 1; attempt <= 4; attempt += 1) recordFailedLogin(account, start + attempt * 1000);

  const fifth = recordFailedLogin(account, start + 5000);
  assert.equal(fifth.locked, true);
  assert.equal(fifth.lockoutLevel, 1);
  assert.equal(fifth.durationMs, FIRST_LOCKOUT_MS);
  assert.equal(new Date(account.lockoutUntil).getTime() - new Date(account.lockoutStartedAt).getTime(), FIRST_LOCKOUT_MS);
});

test('an active lockout rejects attempts and reports its remaining duration', () => {
  const account = accountState();
  account.lockoutStartedAt = new Date(1000);
  account.lockoutUntil = new Date(1000 + FIRST_LOCKOUT_MS);
  assert.equal(activeLockoutRemainingMs(account, 2000), FIRST_LOCKOUT_MS - 1000);
  assert.equal(activeLockoutRemainingMs(account, 1000 + FIRST_LOCKOUT_MS), 0);
});

test('after the first lockout expires, five new failures create a 24 hour lockout', () => {
  const account = accountState();
  const firstStart = 1_000_000;
  for (let attempt = 1; attempt <= 5; attempt += 1) recordFailedLogin(account, firstStart + attempt);

  const secondStart = firstStart + 5 + FIRST_LOCKOUT_MS + 1;
  assert.equal(expireLoginLockout(account, secondStart), true);
  assert.equal(account.failedLoginAttempts, 0);
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    assert.equal(recordFailedLogin(account, secondStart + attempt).locked, false);
  }
  const result = recordFailedLogin(account, secondStart + 5);
  assert.equal(result.locked, true);
  assert.equal(result.lockoutLevel, 2);
  assert.equal(result.durationMs, REPEAT_LOCKOUT_MS);
});

test('subsequent lockouts stay capped at 24 hours', () => {
  const account = accountState();
  let now = 5_000_000;
  for (let cycle = 0; cycle < 4; cycle += 1) {
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const result = recordFailedLogin(account, now + attempt);
      if (attempt === 5) {
        assert.equal(result.locked, true);
        assert.equal(result.durationMs, cycle === 0 ? FIRST_LOCKOUT_MS : REPEAT_LOCKOUT_MS);
      }
    }
    now = new Date(account.lockoutUntil).getTime() + 1;
    expireLoginLockout(account, now);
  }
  assert.equal(account.loginLockoutLevel, 2);
});

test('successful login or owner unlock clears attempts and lockout level', () => {
  const account = accountState();
  account.failedLoginAttempts = 5;
  account.loginLockoutLevel = 2;
  account.lastFailedLoginAt = new Date(1);
  account.lockoutStartedAt = new Date(1);
  account.lockoutUntil = new Date(2);

  clearLoginSecurityState(account);
  assert.deepEqual(account, {
    failedLoginAttempts: 0,
    loginLockoutLevel: 0,
    lastFailedLoginAt: null,
    lockoutStartedAt: null,
    lockoutUntil: null
  });
});

test('lockout state survives serialization as database-ready fields', () => {
  const account = accountState();
  recordFailedLogin(account, 10_000);
  const restored = JSON.parse(JSON.stringify(account));
  assert.equal(restored.failedLoginAttempts, 1);
  assert.equal(restored.loginLockoutLevel, 0);
  assert.equal(new Date(restored.lastFailedLoginAt).getTime(), 10_000);
});
