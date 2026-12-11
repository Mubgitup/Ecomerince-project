import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import './checkout-header.css';
import './checkout.css';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import {
  createCustomerAddress,
  createOrder,
  getCustomerAddresses,
  getCustomerDeliverySchedule,
  getDeliveryOptions,
  getErrorMessage,
  getPaymentSummary
} from '../api.js';
import { ThemeToggle } from '../component/ThemeToggle.jsx';
import { AddressFormFields, emptyAddressDraft } from '../component/AddressFormFields.jsx';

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

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatAddress(address) {
  return [address.street, address.houseNumber, address.building, address.area, address.city, address.region, address.country]
    .filter(Boolean).join(', ');
}

export function Checkout() {
  const { cartItems, totalQuantity, loading: cartLoading, error: cartError, updateCartItem, deleteCartItem, loadCart } = useCart();
  const { user, isAuthenticated } = useAuth();
  const [deliveryOptions, setDeliveryOptions] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addressDraft, setAddressDraft] = useState(emptyAddressDraft);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressNotice, setAddressNotice] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(localDateString());
  const [deliverySchedule, setDeliverySchedule] = useState(null);
  const [selectedTimeSlotId, setSelectedTimeSlotId] = useState('');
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
    if (!isAuthenticated) {
      setAddresses([]);
      setSelectedAddressId('');
      return undefined;
    }
    getCustomerAddresses().then((data) => {
      if (ignore) return;
      const list = Array.isArray(data) ? data : [];
      setAddresses(list);
      if (list.length === 0) setShowAddressForm(true);
      const preferred = list.find((address) => address.isDefault) || list[0];
      if (preferred) {
        setSelectedAddressId((current) => current || preferred.id);
        setDeliveryName(preferred.recipientName || '');
        setDeliveryPhone(preferred.phone || '');
        setDeliveryAddress(formatAddress(preferred));
      }
    }).catch((err) => {
      if (!ignore) setError(getErrorMessage(err, 'Unable to load saved delivery addresses.'));
    });
    return () => { ignore = true; };
  }, [isAuthenticated]);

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
    let ignore = false;
    if (!isAuthenticated || !deliveryDate) {
      setDeliverySchedule(null);
      setSelectedTimeSlotId('');
      return undefined;
    }
    getCustomerDeliverySchedule(selectedAddressId || undefined, deliveryDate).then((schedule) => {
      if (ignore) return;
      setDeliverySchedule(schedule);
      const available = schedule.slots?.filter((slot) => slot.available) || [];
      setSelectedTimeSlotId((current) => available.some((slot) => slot.id === current) ? current : (available[0]?.id || ''));
    }).catch((err) => {
      if (ignore) return;
      setDeliverySchedule({ supported: true, covered: false, slots: [], error: getErrorMessage(err, 'Unable to calculate delivery times for this address.') });
      setSelectedTimeSlotId('');
    });
    return () => { ignore = true; };
  }, [isAuthenticated, selectedAddressId, deliveryDate, cartItems]);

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

  async function handleQuantityChange(cartItem, quantity) {
    setError('');
    const result = await updateCartItem(cartItem.productId, { quantity: Number(quantity), variantId: cartItem.variantId || null });
    if (!result?.ok && result?.error) {
      setError(result.error);
    }
  }

  async function handleDeliveryOptionChange(cartItem, deliveryOptionId) {
    setError('');
    const result = await updateCartItem(cartItem.productId, { deliveryOptionId, variantId: cartItem.variantId || null });
    if (!result?.ok && result?.error) {
      setError(result.error);
    }
  }

  async function handleDeleteItem(cartItem) {
    setError('');
    await deleteCartItem(cartItem.productId, cartItem.variantId || null);
  }

  async function handleSaveAddress(event) {
    event.preventDefault();
    if (savingAddress) return;
    setSavingAddress(true);
    setError('');
    setAddressNotice('');
    try {
      const created = await createCustomerAddress(addressDraft);
      const list = await getCustomerAddresses();
      setAddresses(Array.isArray(list) ? list : []);
      setSelectedAddressId(created.id);
      setDeliveryName(created.recipientName || '');
      setDeliveryPhone(created.phone || '');
      setDeliveryAddress(formatAddress(created));
      setAddressDraft({ ...emptyAddressDraft });
      setShowAddressForm(false);
      setAddressNotice('Delivery address saved and selected for this order.');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save this delivery address.'));
    } finally {
      setSavingAddress(false);
    }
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
    if (deliverySchedule?.supported && !deliverySchedule.covered) {
      setError(deliverySchedule.error || 'This delivery address is outside the configured delivery zones.');
      return;
    }
    if (deliverySchedule?.supported && !selectedTimeSlotId) {
      setError('Choose an available delivery date and time before placing your order.');
      return;
    }

    setError('');
    setPlacingOrder(true);
    try {
      await createOrder({
        deliveryName: deliveryName.trim(),
        deliveryPhone: deliveryPhone.trim(),
        deliveryAddress: deliveryAddress.trim(),
        ...(deliverySchedule?.supported ? {
          addressId: selectedAddressId,
          deliveryDate,
          timeSlotId: selectedTimeSlotId
        } : {}),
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
  const selectedAddress = addresses.find((address) => address.id === selectedAddressId);
  const selectedScheduleSlot = deliverySchedule?.slots?.find((slot) => slot.id === selectedTimeSlotId && slot.available);
  const scheduleFee = selectedScheduleSlot?.deliveryFeeCents;
  const effectiveShippingCents = deliverySchedule?.supported
    ? (scheduleFee ?? 0)
    : paymentSummary?.shippingCostCents || 0;
  const effectiveBeforeTaxCents = (paymentSummary?.productCostCents || 0) + effectiveShippingCents;
  const effectiveTaxCents = Math.round(effectiveBeforeTaxCents * 0.1);
  const effectiveTotalCents = effectiveBeforeTaxCents + effectiveTaxCents;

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
            <ThemeToggle compact />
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
              const variant = cartItem.variant;
              if (!product) {
                return null;
              }

              const priceSource = variant || product;
              const effectivePrice =
                priceSource.discountPriceCents !== null &&
                priceSource.discountPriceCents !== undefined &&
                priceSource.discountPriceCents < priceSource.priceCents
                  ? priceSource.discountPriceCents
                  : priceSource.priceCents;

              const selectedOption = deliveryOptions.find(
                (option) => option.id === cartItem.deliveryOptionId
              );

              return (
                <div key={cartItem.variantKey || `${cartItem.productId}-legacy`} className="cart-item-container">
                  {!deliverySchedule?.supported && <div className="delivery-date">
                    Delivery date: {selectedOption ? formatDeliveryDate(selectedOption.estimatedDeliveryTimeMs) : ''}
                  </div>}

                  <div className="cart-item-details-grid">
                    <img
                      className="product-image"
                      src={`/${String(variant?.image || product.image || '').replace(/^\//, '')}`}
                      alt={product.name}
                    />

                    <div className="cart-item-details">
                      <div className="product-name">{product.name}</div>
                      {variant?.attributes?.length > 0 && <div className="cart-variant-details">{variant.attributes.map((attribute) => `${attribute.name}: ${typeof attribute.value === 'object' ? `${attribute.value.value} ${attribute.value.unit || ''}` : attribute.value}`).join(' · ')}</div>}
                      {variant?.sku && <div className="cart-variant-details">SKU: {variant.sku}</div>}
                      <div className="product-price">{formatPrice(effectivePrice)}</div>
                      <div className="product-quantity">
                        <span>
                          Quantity:{' '}
                          <select
                            className="quantity-label"
                            value={cartItem.quantity}
                            onChange={(event) => handleQuantityChange(cartItem, event.target.value)}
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
                          onClick={() => handleQuantityChange(cartItem, cartItem.quantity)}
                        >
                          Update
                        </span>
                        <span
                          className="delete-quantity-link link-primary"
                          onClick={() => handleDeleteItem(cartItem)}
                        >
                          Delete
                        </span>
                      </div>
                    </div>

                    {!deliverySchedule?.supported && <div className="delivery-options">
                      <div className="delivery-options-title">Choose a delivery option:</div>
                      {deliveryOptions.map((option) => (
                        <div key={option.id} className="delivery-option">
                          <input
                            type="radio"
                            checked={option.id === cartItem.deliveryOptionId}
                            onChange={() => handleDeliveryOptionChange(cartItem, option.id)}
                            className="delivery-option-input"
                            name={`delivery-option-${cartItem.variantKey || cartItem.productId}`}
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
                    </div>}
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
                      {addresses.length > 0 ? (
                        <>
                          <label htmlFor="chk-address-select">Saved delivery location</label>
                          <select id="chk-address-select" value={selectedAddressId} onChange={(event) => {
                            const address = addresses.find((entry) => entry.id === event.target.value);
                            setSelectedAddressId(event.target.value);
                            if (address) {
                              setDeliveryName(address.recipientName);
                              setDeliveryPhone(address.phone);
                              setDeliveryAddress(formatAddress(address));
                            }
                          }}>
                            {addresses.map((address) => <option key={address.id} value={address.id}>{address.label} — {formatAddress(address)}</option>)}
                          </select>
                          {selectedAddress && <div className="checkout-address-summary">Delivering to {selectedAddress.recipientName}: {formatAddress(selectedAddress)}</div>}
                          <div className="checkout-address-actions">
                            <button type="button" className="button-secondary" onClick={() => { setShowAddressForm(true); setAddressNotice(''); }}>
                              Add a new delivery address
                            </button>
                            <Link to="/account/addresses" className="link-primary">Manage saved addresses</Link>
                          </div>
                        </>
                      ) : (
                        <>
                          {!deliverySchedule?.supported && (
                            <>
                              <label htmlFor="chk-address">Delivery Address</label>
                              <input id="chk-address" type="text" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="Street address, city, postal code" />
                            </>
                          )}
                          {deliverySchedule?.supported && <p className="checkout-field-help">Add a saved delivery address to see available delivery dates and times for that destination.</p>}
                          {!showAddressForm && (
                            <button type="button" className="button-secondary" onClick={() => { setShowAddressForm(true); setAddressNotice(''); }}>
                              Add a new delivery address
                            </button>
                          )}
                        </>
                      )}
                      {addressNotice && <p className="checkout-field-help" role="status">{addressNotice}</p>}
                      {showAddressForm && isAuthenticated && (
                        <form className="checkout-new-address" onSubmit={handleSaveAddress}>
                          <div className="checkout-new-address-title">New delivery address</div>
                          <AddressFormFields
                            draft={addressDraft}
                            setDraft={setAddressDraft}
                            compact
                            disabled={savingAddress}
                          />
                          <div className="checkout-address-actions">
                            <button type="submit" className="button-primary" disabled={savingAddress}>
                              {savingAddress ? 'Saving…' : 'Save address'}
                            </button>
                            <button
                              type="button"
                              className="button-secondary"
                              disabled={savingAddress}
                              onClick={() => { setShowAddressForm(false); setAddressDraft({ ...emptyAddressDraft }); }}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                    {deliverySchedule?.supported && addresses.length > 0 && (
                      <div className="checkout-field checkout-field-full checkout-schedule-fields">
                        <label htmlFor="delivery-date">Delivery date</label>
                        <input id="delivery-date" type="date" min={localDateString()} value={deliveryDate} onChange={(event) => setDeliveryDate(event.target.value)} />
                        <label htmlFor="delivery-slot">Delivery time ({deliverySchedule.timeZone})</label>
                        {deliverySchedule.covered ? (
                          <select id="delivery-slot" value={selectedTimeSlotId} onChange={(event) => setSelectedTimeSlotId(event.target.value)}>
                            <option value="">Choose an available time</option>
                            {(deliverySchedule.slots || []).map((slot) => (
                              <option key={slot.id} value={slot.id} disabled={!slot.available}>
                                {slot.label} — {slot.available ? `${formatPrice(slot.deliveryFeeCents)} delivery` : slot.unavailableReason}
                              </option>
                            ))}
                          </select>
                        ) : <p role="alert">{deliverySchedule.error || 'This address is outside current delivery zones.'}</p>}
                        {selectedScheduleSlot && <p className="checkout-field-help">Delivery to {deliverySchedule.zone?.name}. The backend checked preparation requirements and slot capacity.</p>}
                        {deliverySchedule.schedulingConflicts?.length > 0 && (
                          <div className="checkout-conflict" role="alert">
                            <strong>Delivery restriction for this date</strong>
                            <ul>
                              {deliverySchedule.schedulingConflicts.map((conflict) => <li key={conflict.productId}>{conflict.reason}</li>)}
                            </ul>
                            <p>Choose another date that matches every item in your cart. The store does not split this cart into separate deliveries automatically.</p>
                          </div>
                        )}
                        {deliverySchedule.productRequirements?.some((item) => item.serviceMethod) && <ul className="checkout-field-help">{deliverySchedule.productRequirements.filter((item) => item.serviceMethod).map((item) => <li key={item.productId}>{item.name}: {item.serviceMethod}</li>)}</ul>}
                      </div>
                    )}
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
                <div className="payment-summary-money">{deliverySchedule?.supported && !selectedScheduleSlot ? 'Choose a time' : formatPrice(effectiveShippingCents)}</div>
              </div>

              <div className="payment-summary-row subtotal-row">
                <div>Total before tax:</div>
                <div className="payment-summary-money">{formatPrice(effectiveBeforeTaxCents)}</div>
              </div>

              <div className="payment-summary-row">
                <div>Estimated tax (10%):</div>
                <div className="payment-summary-money">{formatPrice(effectiveTaxCents)}</div>
              </div>

              <div className="payment-summary-row total-row">
                <div>Order total:</div>
                <div className="payment-summary-money">{formatPrice(effectiveTotalCents)}</div>
              </div>

              <button
                className="place-order-button button-primary"
                type="button"
                disabled={placingOrder || cartItems.length === 0 || (deliverySchedule?.supported && (!deliverySchedule.covered || !selectedScheduleSlot || addresses.length === 0))}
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
