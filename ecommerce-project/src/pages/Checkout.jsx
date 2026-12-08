import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import './checkout-header.css';
import './checkout.css';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { getDeliveryOptions, getPaymentSummary, createOrder, getErrorMessage } from '../api.js';

function formatPrice(priceCents) {
  return `$${(priceCents / 100).toFixed(2)}`;
}

function formatDeliveryDate(timeMs) {
  return new Date(timeMs).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  });
}

export function Checkout() {
  const { cartItems, totalQuantity, loading: cartLoading, error: cartError, updateCartItem, deleteCartItem, loadCart } = useCart();
  const { user, isAuthenticated } = useAuth();
  const [deliveryOptions, setDeliveryOptions] = useState([]);
  const [paymentSummary, setPaymentSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);

  const [deliveryName, setDeliveryName] = useState('');
  const [deliveryPhone, setDeliveryPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash on Delivery');
  const [paymentReference, setPaymentReference] = useState('');

  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      setDeliveryName((prev) => prev || user.fullName || '');
      setDeliveryPhone((prev) => prev || user.phone || '');
      setDeliveryAddress((prev) => prev || user.shippingAddress || '');
    }
  }, [user]);

  useEffect(() => {
    let ignore = false;

    async function loadCheckoutData() {
      setLoading(true);
      try {
        const [options, summary] = await Promise.all([
          getDeliveryOptions('estimatedDeliveryTime'),
          getPaymentSummary()
        ]);
        if (!ignore) {
          setDeliveryOptions(Array.isArray(options) ? options : []);
          setPaymentSummary(summary);
          setError('');
        }
      } catch (err) {
        console.error('Failed to load checkout data:', err);
        if (!ignore) {
          setError('Unable to load checkout data. Make sure the backend is running, then refresh the page.');
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadCheckoutData();
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    async function refreshSummary() {
      try {
        const summary = await getPaymentSummary();
        setPaymentSummary(summary);
      } catch (err) {
        console.error('Failed to refresh payment summary:', err);
      }
    }
    refreshSummary();
  }, [cartItems]);

  async function handleQuantityChange(productId, quantity) {
    setError('');
    const result = await updateCartItem(productId, { quantity: Number(quantity) });
    if (!result?.ok && result?.error) {
      setError(result.error);
    }
  }

  async function handleDeliveryOptionChange(productId, deliveryOptionId) {
    setError('');
    const result = await updateCartItem(productId, { deliveryOptionId });
    if (!result?.ok && result?.error) {
      setError(result.error);
    }
  }

  async function handleDeleteItem(productId) {
    setError('');
    await deleteCartItem(productId);
  }

  async function handlePlaceOrder() {
    if (placingOrder) {
      return;
    }

    if (!isAuthenticated) {
      navigate('/login', { state: { from: '/checkout' } });
      return;
    }

    if (deliveryName.trim().length < 2) {
      setError('Please enter a delivery recipient name.');
      return;
    }

    if (deliveryAddress.trim().length < 5) {
      setError('Please enter your delivery street address.');
      return;
    }

    setError('');
    setPlacingOrder(true);
    try {
      await createOrder({
        deliveryName: deliveryName.trim(),
        deliveryPhone: deliveryPhone.trim(),
        deliveryAddress: deliveryAddress.trim(),
        deliveryNotes: deliveryNotes.trim(),
        paymentMethod,
        paymentReference: paymentReference.trim()
      });
      await loadCart();
      setPaymentSummary(null);
      navigate('/orders');
    } catch (err) {
      console.error('Failed to place order:', err);
      setError(getErrorMessage(err, 'Failed to place your order. Please try again.'));
    } finally {
      setPlacingOrder(false);
    }
  }

  const count = paymentSummary ? paymentSummary.totalItems : totalQuantity;

  return (
    <>
      <title>Checkout</title>
      <div className="checkout-header">
        <div className="header-content">
          <div className="checkout-header-left-section">
            <Link to="/">
              <img className="logo" src="/images/logo.png" alt="Logo" />
              <img className="mobile-logo" src="/images/mobile-logo.png" alt="Mobile Logo" />
            </Link>
          </div>

          <div className="checkout-header-middle-section">
            Checkout (<Link className="return-to-home-link" to="/">{count} item{count === 1 ? '' : 's'}</Link>)
          </div>

          <div className="checkout-header-right-section">
            <img src="/images/icons/checkout-lock-icon.png" alt="Secure checkout" />
          </div>
        </div>
      </div>

      <div className="checkout-page">
        <div className="page-title">Review your order</div>

        {(error || cartError) && (
          <p className="checkout-status-message checkout-error-banner" role="alert">
            {error || cartError}
          </p>
        )}

        {(loading || cartLoading) && !error && <p className="checkout-status-message">Loading your cart...</p>}

        {!loading && !cartLoading && cartItems.length === 0 && (
          <div className="checkout-status-message">
            <p>Your cart is empty.</p>
            <Link to="/" className="button-primary checkout-empty-cart-button">
              View products
            </Link>
          </div>
        )}

        <div className="checkout-grid">
          <div className="order-summary">
            {cartItems.map((cartItem) => {
              const product = cartItem.product;
              if (!product) {
                return null;
              }

              const effectivePrice =
                product.discountPriceCents !== null &&
                product.discountPriceCents !== undefined &&
                product.discountPriceCents < product.priceCents
                  ? product.discountPriceCents
                  : product.priceCents;

              const selectedOption = deliveryOptions.find(
                (option) => option.id === cartItem.deliveryOptionId
              );

              return (
                <div key={cartItem.productId} className="cart-item-container">
                  <div className="delivery-date">
                    Delivery date: {selectedOption ? formatDeliveryDate(selectedOption.estimatedDeliveryTimeMs) : ''}
                  </div>

                  <div className="cart-item-details-grid">
                    <img
                      className="product-image"
                      src={`/${String(product.image || '').replace(/^\//, '')}`}
                      alt={product.name}
                    />

                    <div className="cart-item-details">
                      <div className="product-name">{product.name}</div>
                      <div className="product-price">{formatPrice(effectivePrice)}</div>
                      <div className="product-quantity">
                        <span>
                          Quantity:{' '}
                          <select
                            className="quantity-label"
                            value={cartItem.quantity}
                            onChange={(event) => handleQuantityChange(cartItem.productId, event.target.value)}
                            aria-label={`Quantity for ${product.name}`}
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((value) => (
                              <option key={value} value={value}>
                                {value}
                              </option>
                            ))}
                          </select>
                        </span>
                        <span
                          className="update-quantity-link link-primary"
                          onClick={() => handleQuantityChange(cartItem.productId, cartItem.quantity)}
                        >
                          Update
                        </span>
                        <span
                          className="delete-quantity-link link-primary"
                          onClick={() => handleDeleteItem(cartItem.productId)}
                        >
                          Delete
                        </span>
                      </div>
                    </div>

                    <div className="delivery-options">
                      <div className="delivery-options-title">Choose a delivery option:</div>
                      {deliveryOptions.map((option) => (
                        <div key={option.id} className="delivery-option">
                          <input
                            type="radio"
                            checked={option.id === cartItem.deliveryOptionId}
                            onChange={() => handleDeliveryOptionChange(cartItem.productId, option.id)}
                            className="delivery-option-input"
                            name={`delivery-option-${cartItem.productId}`}
                          />
                          <div>
                            <div className="delivery-option-date">
                              {formatDeliveryDate(option.estimatedDeliveryTimeMs)}
                            </div>
                            <div className="delivery-option-price">
                              {option.priceCents === 0 ? 'FREE Shipping' : `${formatPrice(option.priceCents)} - Shipping`}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}

            {cartItems.length > 0 && (
              <div className="cart-item-container checkout-delivery-card">
                <div className="checkout-delivery-title">Delivery &amp; Payment Information</div>
                {isAuthenticated ? (
                  <div className="checkout-delivery-fields">
                    <div className="checkout-field">
                      <label htmlFor="chk-name">Recipient Name</label>
                      <input
                        id="chk-name"
                        type="text"
                        value={deliveryName}
                        onChange={(e) => setDeliveryName(e.target.value)}
                        placeholder="Full name"
                      />
                    </div>
                    <div className="checkout-field">
                      <label htmlFor="chk-phone">Phone Number</label>
                      <input
                        id="chk-phone"
                        type="tel"
                        value={deliveryPhone}
                        onChange={(e) => setDeliveryPhone(e.target.value)}
                        placeholder="+1 555 123 4567"
                      />
                    </div>
                    <div className="checkout-field checkout-field-full">
                      <label htmlFor="chk-address">Delivery Address</label>
                      <input
                        id="chk-address"
                        type="text"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="Street address, city, postal code"
                      />
                    </div>
                    <div className="checkout-field">
                      <label htmlFor="chk-paymethod">Payment Method</label>
                      <select
                        id="chk-paymethod"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                      >
                        <option value="Cash on Delivery">Cash on Delivery</option>
                        <option value="Bank Transfer">Bank Transfer (Manual Verification)</option>
                        <option value="Manual Verification">Manual Payment Verification</option>
                      </select>
                    </div>
                    <div className="checkout-field">
                      <label htmlFor="chk-payref">Payment Reference (if bank/manual)</label>
                      <input
                        id="chk-payref"
                        type="text"
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        placeholder="Transfer receipt or reference ID"
                      />
                    </div>
                    <div className="checkout-field checkout-field-full">
                      <label htmlFor="chk-notes">Delivery Notes (optional)</label>
                      <input
                        id="chk-notes"
                        type="text"
                        value={deliveryNotes}
                        onChange={(e) => setDeliveryNotes(e.target.value)}
                        placeholder="Gate code, drop-off instructions"
                      />
                    </div>
                  </div>
                ) : (
                  <p className="checkout-signin-note">
                    Sign in or create an account to save your delivery details and place your order. Your cart items will be preserved automatically.
                  </p>
                )}
              </div>
            )}
          </div>

          {paymentSummary && (
            <div className="payment-summary">
              <div className="payment-summary-title">Payment Summary</div>

              <div className="payment-summary-row">
                <div>Items ({paymentSummary.totalItems}):</div>
                <div className="payment-summary-money">{formatPrice(paymentSummary.productCostCents)}</div>
              </div>

              <div className="payment-summary-row">
                <div>Shipping &amp; handling:</div>
                <div className="payment-summary-money">{formatPrice(paymentSummary.shippingCostCents)}</div>
              </div>

              <div className="payment-summary-row subtotal-row">
                <div>Total before tax:</div>
                <div className="payment-summary-money">{formatPrice(paymentSummary.totalCostBeforeTaxCents)}</div>
              </div>

              <div className="payment-summary-row">
                <div>Estimated tax (10%):</div>
                <div className="payment-summary-money">{formatPrice(paymentSummary.taxCents)}</div>
              </div>

              <div className="payment-summary-row total-row">
                <div>Order total:</div>
                <div className="payment-summary-money">{formatPrice(paymentSummary.totalCostCents)}</div>
              </div>

              <button
                className="place-order-button button-primary"
                type="button"
                disabled={placingOrder || cartItems.length === 0}
                onClick={handlePlaceOrder}
              >
                {!isAuthenticated
                  ? 'Sign in to place your order'
                  : placingOrder
                    ? 'Placing order...'
                    : 'Place your order'}
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
