import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  getCartItems,
  addCartItem as addCartItemApi,
  updateCartItem as updateCartItemApi,
  deleteCartItem as deleteCartItemApi,
  getErrorMessage
} from '../api.js';
import { useAuth } from './AuthContext.jsx';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { user, authLoading } = useAuth();
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadCart = useCallback(async () => {
    try {
      const items = await getCartItems('product');
      setCartItems(Array.isArray(items) ? items : []);
      setError('');
    } catch (err) {
      console.error('Failed to load cart:', err);
      setError('Unable to load cart. Make sure the backend is running, then refresh the page.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading) {
      loadCart();
    }
  }, [authLoading, user?.id, loadCart]);

  async function addToCart(productId, quantity, variantId = null) {
    try {
      await addCartItemApi(productId, quantity, variantId);
      await loadCart();
      setError('');
      return { ok: true };
    } catch (err) {
      const message = getErrorMessage(err, 'Failed to add item to cart. Please try again.');
      setError(message);
      return { ok: false, error: message };
    }
  }

  async function updateCartItem(productId, updates) {
    try {
      await updateCartItemApi(productId, updates);
      await loadCart();
      setError('');
      return { ok: true };
    } catch (err) {
      const message = getErrorMessage(err, 'Failed to update cart item. Please try again.');
      setError(message);
      return { ok: false, error: message };
    }
  }

  async function deleteCartItem(productId, variantId = null) {
    try {
      await deleteCartItemApi(productId, variantId);
      await loadCart();
      setError('');
      return { ok: true };
    } catch (err) {
      const message = getErrorMessage(err, 'Failed to delete cart item. Please try again.');
      setError(message);
      return { ok: false, error: message };
    }
  }

  const totalQuantity = cartItems.reduce((sum, item) => sum + (item.quantity || 0), 0);

  return (
    <CartContext.Provider
      value={{ cartItems, totalQuantity, loading, error, setError, loadCart, addToCart, updateCartItem, deleteCartItem }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
