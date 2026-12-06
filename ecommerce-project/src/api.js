import axios from 'axios';

let csrfToken = null;
let csrfPromise = null;

export const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
  withCredentials: true
});

export function setCsrfToken(token) {
  csrfToken = token || null;
}

export async function fetchCsrfToken() {
  if (!csrfPromise) {
    csrfPromise = api
      .get('/auth/csrf')
      .then((res) => {
        csrfToken = res.data?.csrfToken || null;
        return csrfToken;
      })
      .finally(() => {
        csrfPromise = null;
      });
  }
  return csrfPromise;
}

api.interceptors.request.use(async (config) => {
  const method = (config.method || 'get').toLowerCase();
  if (['post', 'put', 'patch', 'delete'].includes(method)) {
    if (!csrfToken) {
      await fetchCsrfToken();
    }
    if (csrfToken) {
      config.headers['X-CSRF-Token'] = csrfToken;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    if (response.data && typeof response.data === 'object' && response.data.csrfToken) {
      csrfToken = response.data.csrfToken;
    }
    return response;
  },
  async (error) => {
    const original = error.config;
    if (
      error.response?.status === 403 &&
      error.response?.data?.error?.toLowerCase().includes('csrf') &&
      original &&
      !original._csrfRetried
    ) {
      original._csrfRetried = true;
      csrfToken = null;
      await fetchCsrfToken();
      if (csrfToken) {
        original.headers['X-CSRF-Token'] = csrfToken;
      }
      return api(original);
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  return error?.response?.data?.error || error?.message || fallback;
}

/**
 * Auth API
 */
export async function getMe() {
  const response = await api.get('/auth/me');
  return response.data;
}

export async function registerUser(payload) {
  const response = await api.post('/auth/register', payload);
  return response.data;
}

export async function loginUser(payload) {
  const response = await api.post('/auth/login', payload);
  return response.data;
}

export async function adminLoginUser(payload) {
  const response = await api.post('/auth/admin/login', payload);
  return response.data;
}

export async function logoutUser() {
  const response = await api.post('/auth/logout');
  csrfToken = null;
  return response.data;
}

export async function forgotPassword(email) {
  const response = await api.post('/auth/forgot-password', { email });
  return response.data;
}

export async function resetPassword(payload) {
  const response = await api.post('/auth/reset-password', payload);
  return response.data;
}

/**
 * User Profile API
 */
export async function getProfile() {
  const response = await api.get('/users/profile');
  return response.data;
}

export async function updateProfile(payload) {
  const response = await api.put('/users/profile', payload);
  return response.data;
}

export async function changePassword(payload) {
  const response = await api.put('/users/change-password', payload);
  return response.data;
}

/**
 * Products & Categories API
 */
export async function getProducts(search = '', category = '') {
  const params = {};
  if (search) params.search = search;
  if (category) params.category = category;
  const response = await api.get('/products', { params });
  return response.data;
}

export async function getProduct(productId) {
  const response = await api.get(`/products/${productId}`);
  return response.data;
}

export async function getCategories() {
  const response = await api.get('/products/categories');
  return response.data;
}

/**
 * Cart Items API
 */
export async function getCartItems(expand = '') {
  const params = expand ? { expand } : {};
  const response = await api.get('/cart-items', { params });
  return response.data;
}

export async function addCartItem(productId, quantity) {
  const response = await api.post('/cart-items', { productId, quantity });
  return response.data;
}

export async function updateCartItem(productId, updates) {
  const response = await api.put(`/cart-items/${productId}`, updates);
  return response.data;
}

export async function deleteCartItem(productId) {
  await api.delete(`/cart-items/${productId}`);
}

/**
 * Delivery Options API
 */
export async function getDeliveryOptions(expand = '') {
  const params = expand ? { expand } : {};
  const response = await api.get('/delivery-options', { params });
  return response.data;
}

/**
 * Payment Summary API
 */
export async function getPaymentSummary() {
  const response = await api.get('/payment-summary');
  return response.data;
}

/**
 * Orders API
 */
export async function getOrders(expand = '') {
  const params = expand ? { expand } : {};
  const response = await api.get('/orders', { params });
  return response.data;
}

export async function getOrder(orderId, expand = '') {
  const params = expand ? { expand } : {};
  const response = await api.get(`/orders/${orderId}`, { params });
  return response.data;
}

export async function createOrder(deliveryInfo = {}) {
  const response = await api.post('/orders', deliveryInfo);
  return response.data;
}

/**
 * Admin API
 */
export async function getAdminDashboard() {
  const response = await api.get('/admin/dashboard');
  return response.data;
}

export async function getAdminCategories() {
  const response = await api.get('/admin/categories');
  return response.data;
}

export async function createAdminCategory(name) {
  const response = await api.post('/admin/categories', { name });
  return response.data;
}

export async function getAdminProducts(params = {}) {
  const response = await api.get('/admin/products', { params });
  return response.data;
}

export async function createAdminProduct(data) {
  const response = await api.post('/admin/products', data);
  return response.data;
}

export async function updateAdminProduct(id, data) {
  const response = await api.put(`/admin/products/${id}`, data);
  return response.data;
}

export async function deleteAdminProduct(id) {
  const response = await api.delete(`/admin/products/${id}`);
  return response.data;
}

export async function getAdminInventory(params = {}) {
  const response = await api.get('/admin/inventory', { params });
  return response.data;
}

export async function updateAdminInventory(id, payload) {
  const response = await api.put(`/admin/inventory/${id}`, payload);
  return response.data;
}

export async function getAdminOrders(params = {}) {
  const response = await api.get('/admin/orders', { params });
  return response.data;
}

export async function getAdminOrder(id) {
  const response = await api.get(`/admin/orders/${id}`);
  return response.data;
}

export async function updateAdminOrderStatus(id, payload) {
  const response = await api.put(`/admin/orders/${id}/status`, payload);
  return response.data;
}

export async function getAdminCustomers(params = {}) {
  const response = await api.get('/admin/customers', { params });
  return response.data;
}

export async function getAdminCustomer(id) {
  const response = await api.get(`/admin/customers/${id}`);
  return response.data;
}

export async function updateAdminCustomerStatus(id, accountStatus) {
  const response = await api.put(`/admin/customers/${id}/status`, { accountStatus });
  return response.data;
}

export default api;
