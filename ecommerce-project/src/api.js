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

/* Auth & Profile */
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

/* Storefront Products */
export async function getProducts(paramsOrSearch = '') {
  const params =
    typeof paramsOrSearch === 'string'
      ? (paramsOrSearch ? { search: paramsOrSearch } : {})
      : paramsOrSearch;
  const response = await api.get('/products', { params });
  return response.data;
}

export async function getProduct(productId) {
  const response = await api.get(`/products/${productId}`);
  return response.data;
}

export async function getRelatedProducts(productId) {
  const response = await api.get(`/products/${productId}/related`);
  return response.data;
}

export async function getCategories() {
  const response = await api.get('/products/categories');
  return response.data;
}

/* Cart, Delivery Options, Payment Summary */
export async function getCartItems(expand = '') {
  const params = expand ? { expand } : {};
  const response = await api.get('/cart-items', { params });
  return response.data;
}

export async function addCartItem(productId, quantity, variantId = null) {
  const response = await api.post('/cart-items', { productId, quantity, variantId });
  return response.data;
}

export async function updateCartItem(productId, updates) {
  const response = await api.put(`/cart-items/${productId}`, updates);
  return response.data;
}

export async function deleteCartItem(productId, variantId = null) {
  await api.delete(`/cart-items/${productId}`, { params: variantId ? { variantId } : {} });
}

export async function getDeliveryOptions(expand = '') {
  const params = expand ? { expand } : {};
  const response = await api.get('/delivery-options', { params });
  return response.data;
}

export async function getCustomerDeliverySchedule(addressId, date) {
  const response = await api.get('/delivery/schedule', { params: { addressId, date } });
  return response.data;
}

export async function getDeliveryConfiguration() {
  const response = await api.get('/delivery/configuration');
  return response.data;
}

export async function getDeliveryScheduleOverview(date = '') {
  const response = await api.get('/delivery/schedule/overview', { params: date ? { date } : {} });
  return response.data;
}

export async function saveDeliveryConfiguration(type, id, payload) {
  const url = `/delivery/configuration/${type}${id ? `/${id}` : ''}`;
  const response = id ? await api.put(url, payload) : await api.post(url, payload);
  return response.data;
}

export async function removeDeliveryConfiguration(type, id) {
  await api.delete(`/delivery/configuration/${type}/${id}`);
}

export async function getPaymentSummary() {
  const response = await api.get('/payment-summary');
  return response.data;
}

export async function getCustomerAddresses() {
  const response = await api.get('/users/addresses');
  return response.data;
}

export async function createCustomerAddress(payload) {
  const response = await api.post('/users/addresses', payload);
  return response.data;
}

export async function updateCustomerAddress(id, payload) {
  const response = await api.put(`/users/addresses/${id}`, payload);
  return response.data;
}

export async function setDefaultCustomerAddress(id) {
  const response = await api.put(`/users/addresses/${id}/default`);
  return response.data;
}

export async function deleteCustomerAddress(id) {
  await api.delete(`/users/addresses/${id}`);
}

export async function createStockNotificationSubscription(productId, variantId = null) {
  const response = await api.post('/stock-notifications', { productId, variantId });
  return response.data;
}

export async function getMyStockNotifications() {
  const response = await api.get('/stock-notifications');
  return response.data;
}

export async function cancelStockNotificationSubscription(id) {
  await api.delete(`/stock-notifications/${id}`);
}

/* Customer Orders & Delivery Confirmation */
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

export async function cancelCustomerOrder(orderId, reason) {
  const response = await api.post(`/orders/${orderId}/cancel`, { reason });
  return response.data;
}

export async function createRefundRequest(orderId, payload) {
  const response = await api.post(`/orders/${orderId}/refund-request`, payload);
  return response.data;
}

export async function customerConfirmDeliveryOtp(orderId, payload) {
  const response = await api.post(`/delivery/orders/${orderId}/customer-confirm`, payload);
  return response.data;
}

export async function createDeliveryDispute(orderId, payload) {
  const response = await api.post(`/delivery/orders/${orderId}/dispute`, payload);
  return response.data;
}

/* Support & Notifications */
export async function getPublicBusinessInfo() {
  const response = await api.get('/support/public-info');
  return response.data;
}

export async function createSupportTicket(payload) {
  const response = await api.post('/support/tickets', payload);
  return response.data;
}

export async function getSupportTickets(params = {}) {
  const response = await api.get('/support/tickets', { params });
  return response.data;
}

export async function getSupportTicket(id) {
  const response = await api.get(`/support/tickets/${id}`);
  return response.data;
}

export async function addSupportMessage(id, payload) {
  const response = await api.post(`/support/tickets/${id}/messages`, payload);
  return response.data;
}

export async function manageSupportTicket(id, payload) {
  const response = await api.put(`/support/tickets/${id}/manage`, payload);
  return response.data;
}

export async function forwardTicketRefundRequest(id, payload) {
  const response = await api.post(`/support/tickets/${id}/forward-refund`, payload);
  return response.data;
}

export async function getSupportStaff() {
  const response = await api.get('/support/staff');
  return response.data;
}

export async function getNotifications() {
  const response = await api.get('/notifications');
  return response.data;
}

export async function markNotificationRead(id) {
  const response = await api.put(`/notifications/${id}/read`);
  return response.data;
}

export async function markAllNotificationsRead() {
  const response = await api.put('/notifications/read-all');
  return response.data;
}

/* Store, Pricing & Inventory */
export async function getAdminCategories() {
  const response = await api.get('/store/categories');
  return response.data;
}

export async function createAdminCategory(payloadOrName) {
  const body = typeof payloadOrName === 'string' ? { name: payloadOrName } : payloadOrName;
  const response = await api.post('/store/categories', body);
  return response.data;
}

export async function getAdminProducts(params = {}) {
  const response = await api.get('/store/products', { params });
  return response.data;
}

export async function getAdminProduct(id) {
  const response = await api.get(`/store/products/${id}`);
  return response.data;
}

export async function getStoreProductHistory(id) {
  const response = await api.get(`/store/products/${id}/history`);
  return response.data;
}

export async function createAdminProduct(data) {
  const response = await api.post('/store/products', data);
  return response.data;
}

export async function updateAdminProduct(id, data) {
  const response = await api.put(`/store/products/${id}`, data);
  return response.data;
}

export async function deleteAdminProduct(id) {
  const response = await api.delete(`/store/products/${id}`);
  return response.data;
}

export async function getPricingData() {
  const response = await api.get('/store/pricing');
  return response.data;
}

export async function proposePriceChange(payload) {
  const response = await api.post('/store/pricing/propose', payload);
  return response.data;
}

export async function reviewPriceChange(id, payload) {
  const response = await api.post(`/store/pricing/${id}/review`, payload);
  return response.data;
}

export async function getAdminInventory(params = {}) {
  const response = await api.get('/store/inventory', { params });
  return response.data;
}

export async function updateAdminInventory(id, payload) {
  const response = await api.put(`/store/inventory/${id}`, payload);
  return response.data;
}

export async function notifyStockShortage(id, note = '') {
  const response = await api.post(`/store/inventory/${id}/notify-shortage`, { note });
  return response.data;
}

export async function getProductAttributes(params = {}) {
  const response = await api.get('/store/attributes', { params });
  return response.data;
}

export async function saveProductAttribute(id, payload) {
  const response = id ? await api.put(`/store/attributes/${id}`, payload) : await api.post('/store/attributes', payload);
  return response.data;
}

export async function getCategoryProductAttributes(categoryId) {
  const response = await api.get(`/store/categories/${categoryId}/attributes`);
  return response.data;
}

export async function getProductVariants(productId) {
  const response = await api.get(`/store/products/${productId}/variants`);
  return response.data;
}

export async function createProductVariant(productId, payload) {
  const response = await api.post(`/store/products/${productId}/variants`, payload);
  return response.data;
}

export async function updateProductVariant(variantId, payload) {
  const response = await api.put(`/store/variants/${variantId}`, payload);
  return response.data;
}

export async function updateVariantInventory(variantId, payload) {
  const response = await api.put(`/store/variants/${variantId}/inventory`, payload);
  return response.data;
}

export async function getStockNotificationManagement(params = {}) {
  const response = await api.get('/store/stock-notifications', { params });
  return response.data;
}

export async function getBackInStockHistory() {
  const response = await api.get('/store/stock-notifications/history');
  return response.data;
}

export async function cancelManagedStockSubscription(id) {
  const response = await api.delete(`/store/stock-notifications/${id}`);
  return response.data;
}

export async function retryStockNotificationDelivery(deliveryId) {
  const response = await api.post(`/store/stock-notifications/deliveries/${deliveryId}/retry`);
  return response.data;
}

/* Orders Management & Customers */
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

export async function updateAdminCustomer(id, payload) {
  const response = await api.put(`/admin/customers/${id}`, payload);
  return response.data;
}

/* Finance & Refunds */
export async function getFinancePayments(params = {}) {
  const response = await api.get('/finance/payments', { params });
  return response.data;
}

export async function verifyPayment(id, payload) {
  const response = await api.post(`/finance/payments/${id}/verify`, payload);
  return response.data;
}

export async function getFinanceExpenses(params = {}) {
  const response = await api.get('/finance/expenses', { params });
  return response.data;
}

export async function createFinanceExpense(payload) {
  const response = await api.post('/finance/expenses', payload);
  return response.data;
}

export async function getFinanceRefunds(params = {}) {
  const response = await api.get('/finance/refunds', { params });
  return response.data;
}

export async function reviewRefundRequest(id, payload) {
  const response = await api.post(`/finance/refunds/${id}/review`, payload);
  return response.data;
}

/* Delivery & Proof of Delivery */
export async function getDeliveryDrivers() {
  const response = await api.get('/delivery/drivers');
  return response.data;
}

export async function getDeliveryAssignments(params = {}) {
  const response = await api.get('/delivery/assignments', { params });
  return response.data;
}

export async function assignDeliveryDriver(orderId, payload) {
  const response = await api.post(`/delivery/assignments/${orderId}/assign`, payload);
  return response.data;
}

export async function updateDeliveryProgress(assignmentId, payload) {
  const response = await api.put(`/delivery/assignments/${assignmentId}/progress`, payload);
  return response.data;
}

export async function resendDeliveryOtp(assignmentId) {
  const response = await api.post(`/delivery/assignments/${assignmentId}/resend-otp`);
  return response.data;
}

export async function confirmDeliveryWithOtp(assignmentId, data) {
  const response = await api.post(`/delivery/assignments/${assignmentId}/confirm-otp`, data);
  return response.data;
}

export async function recordFailedDelivery(assignmentId, data) {
  const response = await api.post(`/delivery/assignments/${assignmentId}/fail`, data);
  return response.data;
}

export async function managerExceptionConfirm(assignmentId, data) {
  const response = await api.post(`/delivery/assignments/${assignmentId}/exception-confirm`, data);
  return response.data;
}

export async function getDeliveryDisputes() {
  const response = await api.get('/delivery/disputes');
  return response.data;
}

export async function resolveDeliveryDispute(id, payload) {
  const response = await api.post(`/delivery/disputes/${id}/resolve`, payload);
  return response.data;
}

/* Management, Organization, RBAC, Approvals, Reports, Logs & Settings */
export async function getManagementDashboard(params = {}) {
  const response = await api.get('/management/dashboard', { params });
  return response.data;
}

export async function getAdminDashboard() {
  const response = await api.get('/admin/dashboard');
  return response.data;
}

export async function getOwnerDashboard(params = {}) {
  const response = await api.get('/management/owner-dashboard', { params });
  return response.data;
}

export async function getManagerDashboard() {
  const response = await api.get('/management/manager-dashboard');
  return response.data;
}

export async function getEmployees(params = {}) {
  const response = await api.get('/management/employees', { params });
  return response.data;
}

export async function createEmployee(payload) {
  const response = await api.post('/management/employees', payload);
  return response.data;
}

export async function updateEmployee(id, payload) {
  const response = await api.put(`/management/employees/${id}`, payload);
  return response.data;
}

export async function resetEmployeePassword(id, newPassword) {
  const response = await api.post(`/management/employees/${id}/reset-password`, { newPassword });
  return response.data;
}

export async function getRolesAndPermissions() {
  const response = await api.get('/management/roles');
  return response.data;
}

export async function updateRolePermissions(roleId, permissionCodes) {
  const response = await api.put(`/management/roles/${roleId}/permissions`, { permissionCodes });
  return response.data;
}

export async function getApprovals(params = {}) {
  const response = await api.get('/management/approvals', { params });
  return response.data;
}

export async function reviewApproval(id, payload) {
  const response = await api.post(`/management/approvals/${id}/review`, payload);
  return response.data;
}

export async function getBusinessReports(params = {}) {
  const response = await api.get('/management/reports', { params });
  return response.data;
}

export async function getActivityLogs(params = {}) {
  const response = await api.get('/management/activity-logs', { params });
  return response.data;
}

export async function getBusinessSettings() {
  const response = await api.get('/management/settings');
  return response.data;
}

export async function updateBusinessSetting(key, settingValue) {
  const response = await api.put(`/management/settings/${key}`, { settingValue });
  return response.data;
}

/* Website publishing & public content */
export async function getPublishedWebsiteContent() {
  const response = await api.get('/website-content/published');
  return response.data;
}

export async function getWebsiteEditorData() {
  const response = await api.get('/website-content/admin');
  return response.data;
}

export async function getWebsitePreview() {
  const response = await api.get('/website-content/preview');
  return response.data;
}

export async function saveWebsiteDraft(content) {
  const response = await api.put('/website-content/draft', { content });
  return response.data;
}

export async function publishWebsiteContent() {
  const response = await api.post('/website-content/publish');
  return response.data;
}

export async function getWebsiteHistory() {
  const response = await api.get('/website-content/history');
  return response.data;
}

export async function restoreWebsiteVersion(id) {
  const response = await api.post(`/website-content/history/${id}/restore`);
  return response.data;
}

export async function uploadWebsiteImage(file) {
  const formData = new FormData();
  formData.append('imageFile', file);
  const response = await api.post('/website-content/upload', formData);
  return response.data;
}

/* Owner security controls */
export async function getSecurityAccounts(params = {}) {
  const response = await api.get('/security/accounts', { params });
  return response.data;
}

export async function unlockSecurityAccount(id, reason) {
  const response = await api.post(`/security/accounts/${id}/unlock`, { reason });
  return response.data;
}

export default api;
