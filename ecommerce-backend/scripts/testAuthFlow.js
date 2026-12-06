import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { sequelize, User } from '../models/index.js';

const apiBaseUrl = process.env.API_BASE_URL || 'http://localhost:3000/api';
const testPassword = `${crypto.randomBytes(24).toString('base64url')}Aa1!`;
const uniqueSuffix = crypto.randomUUID();
const registrationEmail = `auth-register-${uniqueSuffix}@example.com`;
const testUsers = [
  { fullName: 'Temporary Auth Admin', email: `auth-admin-${uniqueSuffix}@example.com`, role: 'admin', accountStatus: 'active' },
  { fullName: 'Temporary Auth Customer', email: `auth-customer-${uniqueSuffix}@example.com`, role: 'customer', accountStatus: 'active' },
  { fullName: 'Temporary Disabled Admin', email: `auth-disabled-${uniqueSuffix}@example.com`, role: 'admin', accountStatus: 'suspended' }
];
const createdUserIds = [];
const sessionJars = [];
let databaseConnected = false;

function setCookieFrom(response, currentCookie = '') {
  const values = response.headers.getSetCookie?.() || [response.headers.get('set-cookie')].filter(Boolean);
  const sessionCookie = values.find((value) => value.startsWith('ecom.sid='));
  if (!sessionCookie) return currentCookie;
  const pair = sessionCookie.split(';', 1)[0];
  return pair === 'ecom.sid=' ? '' : pair;
}

async function request(path, { jar, method = 'GET', body } = {}) {
  const headers = {};
  if (jar?.cookie) headers.Cookie = jar.cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (jar?.csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers['X-CSRF-Token'] = jar.csrfToken;
  }

  const response = await fetch(`${apiBaseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (jar) jar.cookie = setCookieFrom(response, jar.cookie);
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (data?.csrfToken && jar) jar.csrfToken = data.csrfToken;
  return { status: response.status, data };
}

async function newSessionJar() {
  const jar = { cookie: '', csrfToken: null };
  sessionJars.push(jar);
  const response = await request('/auth/csrf', { jar });
  assert.equal(response.status, 200, 'CSRF bootstrap should succeed');
  assert.ok(jar.csrfToken, 'CSRF token should be returned');
  return jar;
}

async function logout(jar) {
  const response = await request('/auth/logout', { jar, method: 'POST', body: {} });
  assert.equal(response.status, 200, 'logout should destroy the session');
  jar.cookie = '';
}

async function main() {
  try {
    await sequelize.authenticate();
    databaseConnected = true;

    const passwordHash = await bcrypt.hash(testPassword, 12);
    for (const user of testUsers) {
      const created = await User.create({ ...user, passwordHash });
      createdUserIds.push(created.id);
    }

    const anonymous = await request('/admin/dashboard');
    assert.equal(anonymous.status, 401, 'anonymous admin API access should be rejected');
    console.log('PASS unauthenticated admin API returns 401');

    const wrongPasswordJar = await newSessionJar();
    const wrongPassword = await request('/auth/admin/login', {
      jar: wrongPasswordJar,
      method: 'POST',
      body: { email: testUsers[0].email, password: `${testPassword}wrong` }
    });
    assert.equal(wrongPassword.status, 401, 'incorrect password should fail');
    console.log('PASS incorrect password returns 401');
    await logout(wrongPasswordJar);

    const customerAdminJar = await newSessionJar();
    const customerAdminLogin = await request('/auth/admin/login', {
      jar: customerAdminJar,
      method: 'POST',
      body: { email: testUsers[1].email, password: testPassword }
    });
    assert.equal(customerAdminLogin.status, 403, 'customer admin login should be denied');
    assert.match(customerAdminLogin.data.error, /restricted to administrators/i);
    const rejectedSession = await request('/auth/me', { jar: customerAdminJar });
    assert.equal(rejectedSession.data.user, null, 'customer admin login must not create an authenticated session');
    console.log('PASS admin login rejects customers before creating a session');
    await logout(customerAdminJar);

    const adminJar = await newSessionJar();
    const adminLogin = await request('/auth/admin/login', {
      jar: adminJar,
      method: 'POST',
      body: { email: testUsers[0].email, password: testPassword }
    });
    assert.equal(adminLogin.status, 200, 'active admin login should succeed');
    assert.equal(adminLogin.data.user.role, 'admin', 'login should return the admin role');
    const refreshedUser = await request('/auth/me', { jar: adminJar });
    assert.equal(refreshedUser.data.user.role, 'admin', 'session should survive a new request');
    const dashboard = await request('/admin/dashboard', { jar: adminJar });
    assert.equal(dashboard.status, 200, 'admin should access the dashboard API');
    console.log('PASS admin login, dashboard access, and session persistence');
    await logout(adminJar);
    const afterLogout = await request('/admin/dashboard', { jar: adminJar });
    assert.equal(afterLogout.status, 401, 'logged-out admin should lose dashboard access');
    console.log('PASS logout destroys admin access');

    const customerJar = await newSessionJar();
    const customerLogin = await request('/auth/login', {
      jar: customerJar,
      method: 'POST',
      body: { email: testUsers[1].email, password: testPassword }
    });
    assert.equal(customerLogin.status, 200, 'active customer login should succeed');
    assert.equal(customerLogin.data.user.role, 'customer', 'login should return the customer role');
    const customerAdminAccess = await request('/admin/dashboard', { jar: customerJar });
    assert.equal(customerAdminAccess.status, 403, 'customers should be denied admin API access');
    const attemptedPromotion = await request('/users/profile', {
      jar: customerJar,
      method: 'PUT',
      body: {
        fullName: testUsers[1].fullName,
        email: testUsers[1].email,
        phone: '',
        shippingAddress: '',
        role: 'admin',
        accountStatus: 'active'
      }
    });
    assert.equal(attemptedPromotion.status, 200, 'customer profile update should succeed');
    assert.equal(attemptedPromotion.data.user.role, 'customer', 'profile updates must not change user role');
    console.log('PASS customer login is denied admin API access with 403');
    await logout(customerJar);

    const registrationJar = await newSessionJar();
    const registration = await request('/auth/register', {
      jar: registrationJar,
      method: 'POST',
      body: {
        fullName: 'Temporary Registered Customer',
        email: registrationEmail,
        password: testPassword,
        confirmPassword: testPassword,
        role: 'admin'
      }
    });
    assert.equal(registration.status, 201, 'public registration should succeed');
    assert.equal(registration.data.user.role, 'customer', 'public registration must ignore requested admin role');
    createdUserIds.push(registration.data.user.id);
    console.log('PASS public registration always creates customer accounts');
    await logout(registrationJar);

    const disabledJar = await newSessionJar();
    const disabledLogin = await request('/auth/admin/login', {
      jar: disabledJar,
      method: 'POST',
      body: { email: testUsers[2].email, password: testPassword }
    });
    assert.equal(disabledLogin.status, 403, 'suspended account login should be denied');
    console.log('PASS suspended account login returns 403');
    await logout(disabledJar);

    console.log('All backend authentication integration checks passed.');
  } finally {
    if (databaseConnected) {
      for (const jar of sessionJars) {
        if (jar.cookie && jar.csrfToken) {
          try {
            await request('/auth/logout', { jar, method: 'POST', body: {} });
          } catch {
            // Continue to remove the temporary database fixtures even if a session expired.
          }
        }
      }
      const registrationUser = await User.findOne({
        where: { email: registrationEmail },
        attributes: ['id']
      });
      if (registrationUser) createdUserIds.push(registrationUser.id);
      if (createdUserIds.length > 0) {
        await User.destroy({ where: { id: [...new Set(createdUserIds)] } });
      }
    }
    await sequelize.close();
  }
}

main().catch((error) => {
  console.error('Authentication integration checks failed:', error.message);
  process.exitCode = 1;
});
