import axios from 'axios'

/**
 * Centralized axios instance for all API calls.
 * Base URL is '/api' which Vite proxies to the Express backend
 * (http://localhost:3000/api → http://localhost:3000).
 */
export const api = axios.create({
  baseURL: '/api',
  timeout: 10000,
})

/**
 * Products API
 */
export async function getProducts(search = '') {
  const params = search ? { search } : {}
  const response = await api.get('/products', { params })
  return response.data
}

/**
 * Cart Items API
 */
export async function getCartItems(expand = '') {
  const params = expand ? { expand } : {}
  const response = await api.get('/cart-items', { params })
  return response.data
}

export async function addCartItem(productId, quantity) {
  const response = await api.post('/cart-items', { productId, quantity })
  return response.data
}

export async function updateCartItem(productId, updates) {
  const response = await api.put(`/cart-items/${productId}`, updates)
  return response.data
}

export async function deleteCartItem(productId) {
  await api.delete(`/cart-items/${productId}`)
}

/**
 * Delivery Options API
 */
export async function getDeliveryOptions(expand = '') {
  const params = expand ? { expand } : {}
  const response = await api.get('/delivery-options', { params })
  return response.data
}

/**
 * Payment Summary API
 */
export async function getPaymentSummary() {
  const response = await api.get('/payment-summary')
  return response.data
}

/**
 * Orders API
 */
export async function getOrders(expand = '') {
  const params = expand ? { expand } : {}
  const response = await api.get('/orders', { params })
  return response.data
}

export async function getOrder(orderId, expand = '') {
  const params = expand ? { expand } : {}
  const response = await api.get(`/orders/${orderId}`, { params })
  return response.data
}

export async function createOrder() {
  const response = await api.post('/orders')
  return response.data
}

export default api