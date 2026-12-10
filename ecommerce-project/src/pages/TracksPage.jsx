import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import '../component/header.css';
import '../index.css';
import './TrackingPages.css';
import { Header } from '../component/header';
import { getOrder } from '../api.js';

function formatDate(timeMs) {
  return new Date(Number(timeMs)).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  });
}

const TIMELINE_STEPS = [
  'Order Placed',
  'Order Confirmed',
  'Payment Confirmed',
  'Processing',
  'Packed',
  'Assigned for Delivery',
  'Out for Delivery',
  'Delivered'
];

function computeReachedStepIndex(orderStatus, paymentStatus) {
  switch (orderStatus) {
    case 'Delivered':
      return 7;
    case 'Out for Delivery':
      return 6;
    case 'Assigned for Delivery':
    case 'Ready for Dispatch':
      return 5;
    case 'Packed':
      return 4;
    case 'Processing':
      return 3;
    case 'Confirmed':
      return paymentStatus === 'Paid' ? 2 : 1;
    default:
      return paymentStatus === 'Paid' ? 2 : 0;
  }
}

export function TrackingOrders() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [trackingState, setTrackingState] = useState(location.state || null);
  const [loading, setLoading] = useState(Boolean(searchParams.get('orderId')));

  useEffect(() => {
    const orderId = searchParams.get('orderId');
    const productId = searchParams.get('productId');
    const variantId = searchParams.get('variantId');

    if (!orderId) {
      setLoading(false);
      return;
    }

    let ignore = false;
    async function loadFromOrder() {
      try {
        const order = await getOrder(orderId, 'products');
        const matched =
          (order.products || []).find((p) => String(p.productId) === String(productId) && (!variantId || String(p.variantId || '') === String(variantId))) ||
          (order.products || []).find((p) => String(p.productId) === String(productId)) ||
          (order.products || [])[0];
        if (!ignore && matched) {
          setTrackingState({
            orderId: order.id,
            orderStatus: order.orderStatus || 'Pending',
            paymentStatus: order.paymentStatus || 'Pending',
            statusHistory: order.statusHistory || [],
            productId: matched.productId,
            variantId: matched.variantId,
            sku: matched.sku,
            attributes: matched.attributes,
            quantity: matched.quantity,
            estimatedDeliveryTimeMs: matched.estimatedDeliveryTimeMs,
            product: matched.product,
            deliveryDate: order.deliveryDate,
            deliverySnapshot: order.deliverySnapshot,
            deliveryTimeZone: order.deliveryTimeZone
          });
        }
      } catch {
        // Keep location.state if fetch fails
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadFromOrder();
    return () => {
      ignore = true;
    };
  }, [searchParams]);

  const orderStatus = trackingState?.orderStatus || 'Pending';
  const paymentStatus = trackingState?.paymentStatus || 'Pending';
  const isException = ['Delivery Failed', 'Cancelled', 'Returned'].includes(orderStatus);
  const reachedIndex = computeReachedStepIndex(orderStatus, paymentStatus);
  const progressPercent = isException ? 100 : Math.round(((reachedIndex + 1) / TIMELINE_STEPS.length) * 100);

  return (
    <>
      <title>Tracking</title>
      <Header />

      <div className="tracking-page">
        {loading && !trackingState ? (
          <p>Loading tracking details...</p>
        ) : !trackingState || !trackingState.product ? (
          <div className="order-tracking">
            <Link className="back-to-orders-link link-primary" to="/orders">
              View all orders
            </Link>
            <p className="tracking-missing-message">
              No package is being tracked. Open one of your orders and press &ldquo;Track package&rdquo;.
            </p>
          </div>
        ) : (
          <div className="order-tracking">
            <Link className="back-to-orders-link link-primary" to="/orders">
              View all orders
            </Link>

            <div className="delivery-date">
              {trackingState.deliveryDate
                ? `Scheduled for ${new Date(`${trackingState.deliveryDate}T00:00:00`).toLocaleDateString()} · ${trackingState.deliverySnapshot?.timeLabel || ''} ${trackingState.deliveryTimeZone || ''}`
                : isException
                ? `Status: ${orderStatus}`
                : orderStatus === 'Delivered'
                  ? `Delivered on ${formatDate(trackingState.estimatedDeliveryTimeMs)}`
                  : `Arriving on ${formatDate(trackingState.estimatedDeliveryTimeMs)}`}
            </div>

            <div className="product-info">{trackingState.product.name}</div>
            {trackingState.sku && <div className="product-info">SKU: {trackingState.sku}</div>}
            {trackingState.attributes && <div className="product-info">{Object.values(trackingState.attributes).map((attribute) => `${attribute.name}: ${typeof attribute.value === 'object' ? `${attribute.value.value} ${attribute.value.unit || ''}` : attribute.value}`).join(' · ')}</div>}
            <div className="product-info">Quantity: {trackingState.quantity}</div>
            <div className="product-info">
              Order Status: <strong>{orderStatus}</strong> &middot; Payment: <strong>{paymentStatus}</strong>
            </div>

            <img
              className="product-image"
              src={`/${String(trackingState.product.image || '').replace(/^\//, '')}`}
              alt={trackingState.product.name}
            />

            {isException && (
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '12px 16px', borderRadius: '8px', marginBottom: '20px' }}>
                This order is currently marked <strong>{orderStatus}</strong>. Check the status timeline below or contact Customer Support for assistance.
              </div>
            )}

            <div className="progress-bar-container" style={{ marginBottom: '18px' }}>
              <div
                className="progress-bar"
                style={{
                  width: `${progressPercent}%`,
                  backgroundColor: isException ? '#dc2626' : 'rgb(25, 135, 84)'
                }}
                aria-label="Shipping progress"
              ></div>
            </div>

            <div className="tracking-steps-list">
              {TIMELINE_STEPS.map((label, idx) => {
                const isDone = !isException && idx <= reachedIndex;
                const isCurrent = !isException && idx === reachedIndex;
                const skipPaymentNote = label === 'Payment Confirmed' && paymentStatus !== 'Paid';
                return (
                  <div
                    key={label}
                    className={`tracking-step-item ${isDone ? 'step-done' : ''} ${isCurrent ? 'step-current' : ''}`}
                  >
                    <span className="tracking-step-dot" />
                    <span>
                      {label}
                      {skipPaymentNote ? ' (Pending)' : ''}
                    </span>
                  </div>
                );
              })}
            </div>

            {Array.isArray(trackingState.statusHistory) && trackingState.statusHistory.length > 0 && (
              <div style={{ marginTop: '28px', borderTop: '1px solid #e2e8f0', paddingTop: '18px' }}>
                <h3 style={{ margin: '0 0 12px', fontSize: '16px' }}>Order Activity History</h3>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '14px', color: '#475569', lineHeight: 1.7 }}>
                  {trackingState.statusHistory.map((h) => (
                    <li key={h.id}>
                      <strong>{h.newStatus}</strong> &mdash; {new Date(h.createdAt).toLocaleString()}
                      {h.reason ? ` (${h.reason})` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

export const TrackingOrder = TrackingOrders;
