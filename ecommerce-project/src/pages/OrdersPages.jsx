import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import './OrdersPages.css';
import '../component/header.css';
import '../index.css';
import { Header } from '../component/header';
import {
  getOrders,
  cancelCustomerOrder,
  createRefundRequest,
  customerConfirmDeliveryOtp,
  createDeliveryDispute,
  getErrorMessage
} from '../api.js';
import { useCart } from '../context/CartContext';

function formatPrice(priceCents) {
  return `$${(priceCents / 100).toFixed(2)}`;
}

function formatOrderDate(timeMs) {
  return new Date(Number(timeMs)).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric'
  });
}

function formatDeliveryDate(timeMs) {
  return new Date(Number(timeMs)).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric'
  });
}

export function Orders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [buyingIds, setBuyingIds] = useState(new Set());

  const [otpModalOrder, setOtpModalOrder] = useState(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpSubmitting, setOtpSubmitting] = useState(false);

  const [refundOrder, setRefundOrder] = useState(null);
  const [refundType, setRefundType] = useState('Refund');
  const [refundReason, setRefundReason] = useState('');

  const [disputeOrder, setDisputeOrder] = useState(null);
  const [disputeType, setDisputeType] = useState('Not Received');
  const [disputeDesc, setDisputeDesc] = useState('');

  const navigate = useNavigate();
  const { addToCart } = useCart();

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getOrders('products');
      setOrders(Array.isArray(data) ? data : []);
      setError('');
    } catch (err) {
      console.error('Failed to load orders:', err);
      setError(getErrorMessage(err, 'Unable to load your orders. Make sure the backend is running, then refresh the page.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  async function handleBuyAgain(productId, variantId = null) {
    const buyingKey = `${productId}:${variantId || 'legacy'}`;
    if (!productId || buyingIds.has(buyingKey)) {
      return;
    }
    setBuyingIds((prev) => new Set(prev).add(buyingKey));
    const result = await addToCart(productId, 1, variantId);
    setBuyingIds((prev) => {
      const next = new Set(prev);
      next.delete(buyingKey);
      return next;
    });
    if (result?.ok) {
      navigate('/checkout');
    } else if (result?.error) {
      setError(result.error);
    }
  }

  async function handleCancelOrder(orderId) {
    if (!window.confirm('Are you sure you want to cancel this order?')) return;
    setError('');
    setNotice('');
    try {
      await cancelCustomerOrder(orderId, 'Cancelled by customer');
      setNotice('Order cancelled and stock restored.');
      await loadOrders();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to cancel order.'));
    }
  }

  async function handleConfirmOtpSubmit(event) {
    event.preventDefault();
    if (!otpModalOrder || otpSubmitting) return;
    setOtpSubmitting(true);
    setError('');
    setNotice('');
    try {
      const res = await customerConfirmDeliveryOtp(otpModalOrder.id, { otp: otpInput.trim() });
      setNotice(res.message || 'Delivery confirmed!');
      setOtpModalOrder(null);
      setOtpInput('');
      await loadOrders();
    } catch (err) {
      setError(getErrorMessage(err, 'OTP verification failed.'));
    } finally {
      setOtpSubmitting(false);
    }
  }

  async function handleRefundSubmit(event) {
    event.preventDefault();
    if (!refundOrder) return;
    setError('');
    setNotice('');
    try {
      await createRefundRequest(refundOrder.id, {
        requestType: refundType,
        reason: refundReason.trim()
      });
      setNotice(`${refundType} request submitted successfully.`);
      setRefundOrder(null);
      setRefundReason('');
      await loadOrders();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to submit request.'));
    }
  }

  async function handleDisputeSubmit(event) {
    event.preventDefault();
    if (!disputeOrder) return;
    setError('');
    setNotice('');
    try {
      await createDeliveryDispute(disputeOrder.id, {
        disputeType,
        description: disputeDesc.trim()
      });
      setNotice('Delivery dispute submitted. Management will investigate shortly.');
      setDisputeOrder(null);
      setDisputeDesc('');
      await loadOrders();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to submit delivery dispute.'));
    }
  }

  return (
    <>
      <title>Orders</title>
      <Header />
      <div className="orders-page">
        <div className="page-title">Your Orders</div>

        {error && (
          <p className="orders-status-message" style={{ color: '#b91c1c' }} role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="orders-status-message" style={{ color: '#065f46' }} role="status">
            {notice}
          </p>
        )}

        {loading && !error && <p className="orders-status-message">Loading your orders...</p>}

        {!loading && !error && orders.length === 0 && (
          <div className="orders-status-message">
            <p>You have not placed any orders yet.</p>
            <Link to="/" className="button-primary orders-empty-cart-button">
              Start shopping
            </Link>
          </div>
        )}

        <div className="orders-grid">
          {orders.map((order) => {
            const canCancel = ['Pending', 'Confirmed', 'Processing'].includes(order.orderStatus);
            const canConfirmOtp = order.orderStatus === 'Out for Delivery' || order.orderStatus === 'Delivery Failed';
            const statusSlug = String(order.orderStatus || 'Pending').toLowerCase().replace(/\s+/g, '-');

            return (
              <div key={order.id} className="order-container">
                <div className="order-header">
                  <div className="order-header-left-section" style={{ flexWrap: 'wrap', gap: '16px' }}>
                    <div className="order-date" style={{ marginRight: 0 }}>
                      <div className="order-header-label">Order Placed:</div>
                      <div>{formatOrderDate(order.orderTimeMs)}</div>
                    </div>
                    <div className="order-total" style={{ marginRight: 0 }}>
                      <div className="order-header-label">Total:</div>
                      <div>{formatPrice(order.totalCostCents)}</div>
                    </div>
                    {order.deliveryDate && <div className="order-schedule-snapshot"><div className="order-header-label">Scheduled delivery:</div><div>{new Date(`${order.deliveryDate}T00:00:00`).toLocaleDateString()} · {order.deliverySnapshot?.timeLabel || `${order.deliveryStartMinute}–${order.deliveryEndMinute}`} {order.deliveryTimeZone || ''}</div></div>}
                    <div>
                      <div className="order-header-label">Order Status:</div>
                      <span className={`order-status-badge status-${statusSlug}`}>
                        {order.orderStatus || 'Pending'}
                      </span>
                    </div>
                    <div>
                      <div className="order-header-label">Payment:</div>
                      <span className="order-status-badge" style={{ background: '#f1f5f9', color: '#334155' }}>
                        {order.paymentStatus || 'Pending'} ({order.paymentMethod || 'COD'})
                      </span>
                    </div>
                  </div>

                  <div className="order-header-right-section">
                    <div className="order-header-label">Order ID:</div>
                    <div style={{ fontSize: '13px' }}>{order.id}</div>
                  </div>
                </div>

                <div className="order-details-grid">
                  {(order.products || []).map((orderProduct, index) => {
                    const product = orderProduct.product;
                    if (!product) {
                      return null;
                    }
                    return (
                      <Fragment key={`${order.id}-${orderProduct.productId || index}-${index}`}>
                        <div className="product-image-container">
                          <img
                            src={`/${String(product.image || '').replace(/^\//, '')}`}
                            alt={product.name}
                          />
                        </div>

                        <div className="product-details">
                          <div className="product-name">{product.name}</div>
                          {orderProduct.sku && <div className="order-variant-snapshot">SKU: {orderProduct.sku}</div>}
                          {orderProduct.attributes && <div className="order-variant-snapshot">{Object.values(orderProduct.attributes).map((attribute) => `${attribute.name}: ${typeof attribute.value === 'object' ? `${attribute.value.value} ${attribute.value.unit || ''}` : attribute.value}`).join(' · ')}</div>}
                          <div className="product-delivery-date">
                            Arriving on: {formatDeliveryDate(orderProduct.estimatedDeliveryTimeMs)}
                          </div>
                          <div className="product-quantity">Quantity: {orderProduct.quantity}</div>
                          <button
                            className="buy-again-button button-primary"
                            type="button"
                            disabled={!orderProduct.productId || buyingIds.has(`${orderProduct.productId}:${orderProduct.variantId || 'legacy'}`)}
                            onClick={() => handleBuyAgain(orderProduct.productId, orderProduct.variantId || null)}
                          >
                            <img className="buy-again-icon" src="/images/icons/buy-again.png" alt="" />
                            <span className="buy-again-message">
                              {buyingIds.has(`${orderProduct.productId}:${orderProduct.variantId || 'legacy'}`) ? 'Adding...' : 'Add to Cart'}
                            </span>
                          </button>
                        </div>

                        <div className="product-actions">
                          <Link
                            to={`/tracking?orderId=${encodeURIComponent(order.id)}&productId=${encodeURIComponent(orderProduct.productId || '')}&variantId=${encodeURIComponent(orderProduct.variantId || '')}`}
                            state={{
                              orderId: order.id,
                              orderStatus: order.orderStatus || 'Pending',
                              paymentStatus: order.paymentStatus || 'Pending',
                              statusHistory: order.statusHistory || [],
                              productId: orderProduct.productId,
                              variantId: orderProduct.variantId,
                              sku: orderProduct.sku,
                              attributes: orderProduct.attributes,
                              quantity: orderProduct.quantity,
                              estimatedDeliveryTimeMs: orderProduct.estimatedDeliveryTimeMs,
                              product,
                              deliveryDate: order.deliveryDate,
                              deliverySnapshot: order.deliverySnapshot,
                              deliveryTimeZone: order.deliveryTimeZone
                            }}
                          >
                            <button className="track-package-button button-secondary" type="button">
                              Track package
                            </button>
                          </Link>
                        </div>
                      </Fragment>
                    );
                  })}
                </div>

                <div style={{ padding: '12px 25px', borderTop: '1px solid rgb(235, 235, 235)', display: 'flex', gap: '10px', flexWrap: 'wrap', background: '#fafafa' }}>
                  {canConfirmOtp && (
                    <button
                      type="button"
                      className="button-primary"
                      style={{ padding: '7px 14px', fontSize: '13px' }}
                      onClick={() => { setOtpModalOrder(order); setOtpInput(''); }}
                    >
                      Confirm Receipt with OTP
                    </button>
                  )}
                  {canCancel && (
                    <button
                      type="button"
                      className="button-secondary"
                      style={{ padding: '7px 14px', fontSize: '13px', color: '#b91c1c' }}
                      onClick={() => handleCancelOrder(order.id)}
                    >
                      Cancel Order
                    </button>
                  )}
                  {order.orderStatus !== 'Cancelled' && (
                    <button
                      type="button"
                      className="button-secondary"
                      style={{ padding: '7px 14px', fontSize: '13px' }}
                      onClick={() => setRefundOrder(order)}
                    >
                      Return / Refund
                    </button>
                  )}
                  <button
                    type="button"
                    className="button-secondary"
                    style={{ padding: '7px 14px', fontSize: '13px' }}
                    onClick={() => setDisputeOrder(order)}
                  >
                    Report Delivery Issue
                  </button>
                  <Link
                    to={`/support?category=Order&orderId=${encodeURIComponent(order.id)}`}
                    className="button-secondary"
                    style={{ padding: '7px 14px', fontSize: '13px', textDecoration: 'none' }}
                  >
                    Order Support
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {otpModalOrder && (
        <div className="admin-modal-backdrop" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000 }}>
          <div style={{ background: '#fff', padding: '24px', borderRadius: '10px', width: '100%', maxWidth: '400px' }}>
            <h3 style={{ margin: '0 0 8px' }}>Confirm Delivery Receipt</h3>
            <p style={{ fontSize: '14px', color: '#555', margin: '0 0 14px' }}>
              Enter the 6-digit delivery OTP for order <strong>#{otpModalOrder.id.slice(0, 8)}</strong>.
            </p>
            <form onSubmit={handleConfirmOtpSubmit}>
              <input
                type="text"
                maxLength={6}
                placeholder="6-digit OTP"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value)}
                style={{ width: '100%', padding: '10px', fontSize: '16px', boxSizing: 'border-box', marginBottom: '14px', borderRadius: '6px', border: '1px solid #ccc' }}
                required
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="button-secondary" style={{ padding: '8px 14px' }} onClick={() => setOtpModalOrder(null)}>
                  Cancel
                </button>
                <button type="submit" className="button-primary" style={{ padding: '8px 14px' }} disabled={otpSubmitting}>
                  {otpSubmitting ? 'Verifying...' : 'Confirm Delivery'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {refundOrder && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000 }}>
          <div style={{ background: '#fff', padding: '24px', borderRadius: '10px', width: '100%', maxWidth: '440px' }}>
            <h3 style={{ margin: '0 0 8px' }}>Return / Refund / Exchange</h3>
            <form onSubmit={handleRefundSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <select value={refundType} onChange={(e) => setRefundType(e.target.value)}>
                <option value="Refund">Refund</option>
                <option value="Return">Return</option>
                <option value="Exchange">Exchange</option>
              </select>
              <textarea
                rows={4}
                placeholder="Explain why you are requesting a return or refund..."
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                style={{ padding: '10px', borderRadius: '6px', border: '1px solid #ccc', fontFamily: 'inherit' }}
                required
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="button-secondary" style={{ padding: '8px 14px' }} onClick={() => setRefundOrder(null)}>
                  Cancel
                </button>
                <button type="submit" className="button-primary" style={{ padding: '8px 14px' }}>
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {disputeOrder && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000 }}>
          <div style={{ background: '#fff', padding: '24px', borderRadius: '10px', width: '100%', maxWidth: '440px' }}>
            <h3 style={{ margin: '0 0 8px' }}>Report Delivery Issue</h3>
            <form onSubmit={handleDisputeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <select value={disputeType} onChange={(e) => setDisputeType(e.target.value)}>
                <option value="Not Received">Product not received</option>
                <option value="Wrong Product">Wrong product delivered</option>
                <option value="Damaged Product">Damaged product</option>
                <option value="Marked Complete Incorrectly">Delivery marked complete incorrectly</option>
              </select>
              <textarea
                rows={4}
                placeholder="Describe the delivery problem in detail..."
                value={disputeDesc}
                onChange={(e) => setDisputeDesc(e.target.value)}
                style={{ padding: '10px', borderRadius: '6px', border: '1px solid #ccc', fontFamily: 'inherit' }}
                required
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="button-secondary" style={{ padding: '8px 14px' }} onClick={() => setDisputeOrder(null)}>
                  Cancel
                </button>
                <button type="submit" className="button-primary" style={{ padding: '8px 14px' }}>
                  Submit Dispute
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
