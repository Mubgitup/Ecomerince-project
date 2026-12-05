import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import {
  getCartItems,
  addCartItem as addCartItemApi,
  updateCartItem as updateCartItemApi,
  deleteCartItem as deleteCartItemApi
} from '../api.js'

const CartContext = createContext(null)

export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadCart = useCallback(async () => {
    try {
      const items = await getCartItems('product')
      setCartItems(Array.isArray(items) ? items : [])
      setError('')
    } catch (err) {
      console.error('Failed to load cart:', err)
      setError('Unable to load cart. Make sure the backend is running, then refresh the page.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCart()
  }, [loadCart])

  async function addToCart(productId, quantity) {
    try {
      await addCartItemApi(productId, quantity)
      await loadCart()
      setError('')
      return true
    } catch (err) {
      console.error('Failed to add to cart:', err)
      setError('Failed to add item to cart. Please try again.')
      return false
    }
  }

  async function updateCartItem(productId, updates) {
    try {
      await updateCartItemApi(productId, updates)
      await loadCart()
      setError('')
      return true
    } catch (err) {
      console.error('Failed to update cart item:', err)
      setError('Failed to update cart item. Please try again.')
      return false
    }
  }

  async function deleteCartItem(productId) {
    try {
      await deleteCartItemApi(productId)
      await loadCart()
      setError('')
      return true
    } catch (err) {
      console.error('Failed to delete cart item:', err)
      setError('Failed to delete cart item. Please try again.')
      return false
    }
  }

  const totalQuantity = cartItems.reduce((sum, item) => sum + (item.quantity || 0), 0)

  return (
    <CartContext.Provider
      value={{ cartItems, totalQuantity, loading, error, loadCart, addToCart, updateCartItem, deleteCartItem }}
    >
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const context = useContext(CartContext)
  if (!context) {
    throw new Error('useCart must be used within a CartProvider')
  }
  return context
}
