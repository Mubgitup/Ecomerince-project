import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  sequelize,
  User,
  Product,
  ProductVariant,
  InventoryMovement,
  StockNotificationEvent,
  StockNotificationDelivery,
  StockNotificationSubscription
} from '../models/index.js';
import { env } from '../config/env.js';
import { resolveRoleId } from '../services/rbacService.js';

const apiBaseUrl = process.env.API_BASE_URL || 'http://localhost:3000/api';
const testPassword = `${crypto.randomBytes(24).toString('base64url')}Aa1!`;
const suffix = crypto.randomUUID();
const createdUserIds = [];
const sessionJars = [];
let productId = null;
let variantId = null;
let subscriptionId = null;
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

async function login(jar, email) {
  const response = await request('/auth/login', {
    jar,
    method: 'POST',
    body: { email, password: testPassword }
  });
  assert.equal(response.status, 200, `login should succeed for ${email}`);
  assert.equal(response.data.user.mustChangePassword, false, 'fixture accounts must not require a password change');
  return response.data;
}

async function waitForSubscriptionNotification(jar, id) {
  let lastSubscription = null;
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const response = await request('/stock-notifications', { jar });
    assert.equal(response.status, 200, 'customer should list their own stock notifications');
    lastSubscription = (response.data || []).find((entry) => entry.id === id) || null;
    const history = lastSubscription?.deliveryHistory || [];
    const inApp = history.find((entry) => entry.channel === 'in_app');
    const email = history.find((entry) => entry.channel === 'email');
    if (inApp?.status === 'sent' && email && email.status !== 'pending' && email.status !== 'sending') {
      return lastSubscription;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return lastSubscription;
}

async function createFixtureUser(role, label) {
  const passwordHash = await bcrypt.hash(testPassword, 12);
  const roleId = await resolveRoleId(role);
  const user = await User.create({
    fullName: `Enterprise Test ${label}`,
    email: `enterprise-${crypto.randomUUID()}@example.com`,
    passwordHash,
    mustChangePassword: false,
    role,
    roleId,
    accountStatus: 'active'
  });
  createdUserIds.push(user.id);
  return user;
}

async function cleanup() {
  for (const jar of sessionJars) {
    if (jar.cookie && jar.csrfToken) {
      try {
        await request('/auth/logout', { jar, method: 'POST', body: {} });
      } catch {
        // Ignore expired fixture sessions during cleanup.
      }
    }
  }

  if (databaseConnected) {
    if (subscriptionId) {
      await StockNotificationDelivery.destroy({ where: { subscriptionId } }).catch(() => {});
    }
    if (productId) {
      const events = await StockNotificationEvent.findAll({ where: { productId }, attributes: ['id'] }).catch(() => []);
      const eventIds = events.map((event) => event.id);
      if (eventIds.length > 0) {
        await StockNotificationDelivery.destroy({ where: { eventId: eventIds } }).catch(() => {});
        await StockNotificationEvent.destroy({ where: { id: eventIds } }).catch(() => {});
      }
      await StockNotificationSubscription.destroy({ where: { productId } }).catch(() => {});
      await InventoryMovement.destroy({ where: { productId } }).catch(() => {});
      await ProductVariant.destroy({ where: { productId } }).catch(() => {});
      await Product.destroy({ where: { id: productId } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await User.destroy({ where: { id: createdUserIds } }).catch(() => {});
    }
  }
  await sequelize.close();
}

async function main() {
  try {
    await sequelize.authenticate();
    databaseConnected = true;

    const customer = await createFixtureUser('customer', 'Customer');
    const storeManager = await createFixtureUser('store_manager', 'Store Manager');
    const storeStaff = await createFixtureUser('store_staff', 'Store Staff');
    const deliveryManager = await createFixtureUser('order_delivery_manager', 'Delivery Manager');

    const anonymousStockList = await request('/stock-notifications');
    assert.equal(anonymousStockList.status, 401, 'anonymous stock notification access must be rejected');
    console.log('PASS anonymous stock notification access returns 401');

    const customerJar = await newSessionJar();
    await login(customerJar, customer.email);

    const addressBase = {
      label: 'Home',
      recipientName: 'Enterprise Customer',
      phone: '+1555012345',
      country: 'Testland',
      region: 'Central',
      city: 'Test City',
      area: 'Test Area',
      street: '1 Integration Way',
      building: 'Block A',
      houseNumber: '12',
      landmark: 'Near the test clock',
      deliveryInstructions: 'Leave at the reception desk'
    };
    const invalidAddress = await request('/users/addresses', {
      jar: customerJar,
      method: 'POST',
      body: { ...addressBase, latitude: '999', longitude: '36.8219' }
    });
    assert.equal(invalidAddress.status, 400, 'invalid coordinates must be rejected');
    console.log('PASS invalid address coordinates are rejected');

    const createdAddress = await request('/users/addresses', {
      jar: customerJar,
      method: 'POST',
      body: { ...addressBase, latitude: '1.2921000', longitude: '36.8219000' }
    });
    assert.equal(createdAddress.status, 201, 'valid address with coordinates should be created');
    assert.ok(createdAddress.data.id, 'created address should have an id');
    const addressList = await request('/users/addresses', { jar: customerJar });
    const storedAddress = (addressList.data || []).find((entry) => entry.id === createdAddress.data.id);
    assert.ok(storedAddress, 'saved address should be listed');
    assert.ok(Math.abs(Number(storedAddress.latitude) - 1.2921) < 0.00001, 'latitude should persist');
    assert.ok(Math.abs(Number(storedAddress.longitude) - 36.8219) < 0.00001, 'longitude should persist');
    const deletedAddress = await request(`/users/addresses/${createdAddress.data.id}`, { jar: customerJar, method: 'DELETE' });
    assert.equal(deletedAddress.status, 204, 'fixture address should be removable');
    console.log('PASS address geolocation validation and persistence');

    const customerOverview = await request('/delivery/schedule/overview', { jar: customerJar });
    assert.equal(customerOverview.status, 403, 'customers must not read manager delivery schedules');
    console.log('PASS customer delivery schedule overview access is denied');

    const managerJar = await newSessionJar();
    await login(managerJar, storeManager.email);

    const productResponse = await request('/store/products', {
      jar: managerJar,
      method: 'POST',
      body: {
        name: `Enterprise Feature Test ${suffix.slice(0, 8)}`,
        brand: 'Fixture Brand',
        description: 'Temporary integration-test product. Removed automatically.',
        priceCents: 1000,
        stockQuantity: 0,
        lowStockThreshold: 2,
        image: 'images/products/integration-fixture.jpg',
        isActive: true
      }
    });
    assert.equal(productResponse.status, 201, 'store manager should create a product');
    productId = productResponse.data.id;

    const variantResponse = await request(`/store/products/${productId}/variants`, {
      jar: managerJar,
      method: 'POST',
      body: {
        sku: `ENT-${suffix.slice(0, 12)}`,
        priceCents: 1000,
        stockQuantity: 0,
        lowStockThreshold: 2,
        maxPerOrder: 5,
        attributeValues: {}
      }
    });
    assert.equal(variantResponse.status, 201, 'store manager should create a zero-stock variant');
    variantId = variantResponse.data.id;

    const singleProduct = await request(`/store/products/${productId}`, { jar: managerJar });
    assert.equal(singleProduct.status, 200, 'admin single-product fetch should work');
    assert.equal(singleProduct.data.id, productId);
    assert.ok(Array.isArray(singleProduct.data.variants), 'single-product response should include variants');
    console.log('PASS admin single-product fetch');

    const subscriptionResponse = await request('/stock-notifications', {
      jar: customerJar,
      method: 'POST',
      body: { productId, variantId }
    });
    assert.equal(subscriptionResponse.status, 201, 'customer should subscribe to an out-of-stock variant');
    subscriptionId = subscriptionResponse.data.subscription.id;

    const duplicateSubscription = await request('/stock-notifications', {
      jar: customerJar,
      method: 'POST',
      body: { productId, variantId }
    });
    assert.equal(duplicateSubscription.status, 201, 'repeating an active subscription should be idempotent');
    assert.equal(duplicateSubscription.data.subscription.id, subscriptionId, 'repeating a request must not create a duplicate subscription');
    console.log('PASS variant-level stock subscription and duplicate protection');

    const restock = await request(`/store/variants/${variantId}/inventory`, {
      jar: managerJar,
      method: 'PUT',
      body: { stockQuantity: 5, reason: 'Integration test restock' }
    });
    assert.equal(restock.status, 200, 'store manager should restock the variant');

    const notifiedSubscription = await waitForSubscriptionNotification(customerJar, subscriptionId);
    assert.ok(notifiedSubscription, 'subscription should remain visible to the customer');
    assert.equal(notifiedSubscription.status, 'notified', 'subscription should become notified after restock');
    const history = notifiedSubscription.deliveryHistory || [];
    const inAppDelivery = history.find((entry) => entry.channel === 'in_app');
    const emailDelivery = history.find((entry) => entry.channel === 'email');
    assert.equal(inAppDelivery?.status, 'sent', 'in-app delivery should be recorded as sent');
    assert.ok(emailDelivery, 'email delivery should be recorded');
    assert.notEqual(emailDelivery.status, 'sending', 'email delivery should settle');
    if (!env.smtp.host) {
      assert.equal(emailDelivery.status, 'failed', 'unconfigured email delivery should be recorded as failed');
      assert.ok(emailDelivery.attempts >= 1, 'failed email delivery should record the attempt');
      assert.match(String(emailDelivery.lastError || ''), /not configured/i, 'failed email should record the provider error');
    }
    console.log('PASS restock queues in-app and email deliveries with recorded outcomes');

    const managementList = await request('/store/stock-notifications', { jar: managerJar });
    assert.equal(managementList.status, 200, 'manager should read stock notification management data');
    assert.equal(
      managementList.data.emailProviderConfigured,
      Boolean(env.smtp.host && env.smtp.from),
      'management response should expose provider status'
    );
    const managedEmailDelivery = (managementList.data.deliveries || []).find(
      (entry) => entry.subscriptionId === subscriptionId && entry.channel === 'email'
    );
    assert.ok(managedEmailDelivery, 'management list should include the email delivery');

    const staffJar = await newSessionJar();
    await login(staffJar, storeStaff.email);

    const staffNotificationList = await request('/store/stock-notifications', { jar: staffJar });
    assert.equal(staffNotificationList.status, 403, 'store staff without notification permission must be denied');

    const staffCreateWithStock = await request('/store/products', {
      jar: staffJar,
      method: 'POST',
      body: {
        name: `Should Not Exist ${suffix.slice(0, 8)}`,
        priceCents: 500,
        stockQuantity: 3,
        image: 'images/products/integration-fixture.jpg'
      }
    });
    assert.equal(staffCreateWithStock.status, 403, 'initial stock requires inventory permission');

    const staffStockUpdate = await request(`/store/products/${productId}`, {
      jar: staffJar,
      method: 'PUT',
      body: { stockQuantity: 9 }
    });
    assert.equal(staffStockUpdate.status, 403, 'product stock changes require inventory permission');
    console.log('PASS stock changes require inventory.adjust');

    const staffPriceUpdate = await request(`/store/variants/${variantId}`, {
      jar: staffJar,
      method: 'PUT',
      body: { priceCents: 1200 }
    });
    assert.equal(staffPriceUpdate.status, 403, 'store staff cannot update variation prices');

    const managerPriceUpdate = await request(`/store/variants/${variantId}`, {
      jar: managerJar,
      method: 'PUT',
      body: { priceCents: 1050 }
    });
    assert.equal(managerPriceUpdate.status, 200, 'store manager may change a variation price within the configured limit');

    const managerExcessPrice = await request(`/store/variants/${variantId}`, {
      jar: managerJar,
      method: 'PUT',
      body: { priceCents: 2000 }
    });
    assert.equal(managerExcessPrice.status, 403, 'store manager cannot exceed the variation price change limit');
    console.log('PASS variation price governance');

    const deliveryJar = await newSessionJar();
    await login(deliveryJar, deliveryManager.email);
    const overview = await request('/delivery/schedule/overview', { jar: deliveryJar });
    assert.equal(overview.status, 200, 'delivery manager should read schedule overview');
    assert.ok(Array.isArray(overview.data.bookings), 'schedule overview should return bookings');
    assert.ok(Array.isArray(overview.data.conflicts), 'schedule overview should return conflicts');
    const invalidOverviewDate = await request('/delivery/schedule/overview?date=2026-13-40', { jar: deliveryJar });
    assert.equal(invalidOverviewDate.status, 400, 'invalid schedule overview date should be rejected');
    console.log('PASS manager delivery schedule overview and conflict data');

    const retryAsStaff = await request(`/store/stock-notifications/deliveries/${managedEmailDelivery.id}/retry`, {
      jar: staffJar,
      method: 'POST'
    });
    assert.equal(retryAsStaff.status, 403, 'store staff cannot retry notification emails');

    const retryAsManager = await request(`/store/stock-notifications/deliveries/${managedEmailDelivery.id}/retry`, {
      jar: managerJar,
      method: 'POST'
    });
    if (!env.smtp.host) {
      assert.equal(retryAsManager.status, 503, 'unconfigured email retry should report provider unavailability');
    }
    const afterRetry = await request('/store/stock-notifications', { jar: managerJar });
    const retriedDelivery = (afterRetry.data.deliveries || []).find((entry) => entry.id === managedEmailDelivery.id);
    assert.ok(retriedDelivery, 'retried delivery should still exist');
    assert.notEqual(retriedDelivery.status, 'sent', 'email must never be marked sent when the provider is unavailable');
    assert.ok(retriedDelivery.attempts > managedEmailDelivery.attempts, 'retry should record another attempt');
    console.log('PASS email retry authorization and failed-delivery recording');

    console.log('All enterprise feature integration checks passed.');
  } finally {
    await cleanup();
  }
}

main().catch((error) => {
  console.error('Enterprise integration checks failed:', error.message);
  if (error.stack) console.error(error.stack);
  process.exitCode = 1;
});
