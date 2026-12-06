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

function getProgressPercent(orderStatus) {
  switch (orderStatus) {
    case 'Delivered':
      return 100;
    case 'Shipped':
      return 66;
    case 'Processing':
    case 'Confirmed':
      return 35;
    case 'Cancelled':
      return 0;
    default:
      return 20;
  }
}

export function TrackingOrders() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [trackingState, setTrackingState] = useState(location.state || null);
  const [loading, setLoading] = useState(!location.state && Boolean(searchParams.get('orderId')));

  useEffect(() => {
    const orderId = searchParams.get('orderId');
    const productId = searchParams.get('productId');

    if (location.state) {
      setTrackingState(location.state);
      setLoading(false);
      return;
    }

    if (!orderId) {
      setLoading(false);
      return;
    }

    let ignore = false;
    async function loadFromOrder() {
      try {
        const order = await getOrder(orderId, 'products');
        const matched = (order.products || []).find((p) => String(p.productId) === String(productId))
          || (order.products || [])[0];
        if (!ignore && matched) {
          setTrackingState({
            orderId: order.id,
            orderStatus: order.orderStatus || 'Pending',
            productId: matched.productId,
            quantity: matched.quantity,
            estimatedDeliveryTimeMs: matched.estimatedDeliveryTimeMs,
            product: matched.product
          });
        }
      } catch {
        if (!ignore) setTrackingState(null);
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadFromOrder();
    return () => {
      ignore = true;
    };
  }, [location.state, searchParams]);

  const orderStatus = trackingState?.orderStatus || 'Pending';
  const progress = getProgressPercent(orderStatus);
  const isDelivered = orderStatus === 'Delivered';
  const isShipped = orderStatus === 'Shipped';
  const isPreparing = !isDelivered && !isShipped;

  return (
    <>
      <title>Tracking</title>
      <Header />

      <div className="tracking-page">
        {loading ? (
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
              {orderStatus === 'Cancelled'
                ? 'Order Cancelled'
                : isDelivered
                  ? `Delivered on ${formatDate(trackingState.estimatedDeliveryTimeMs)}`
                  : `Arriving on ${formatDate(trackingState.estimatedDeliveryTimeMs)}`}
            </div>

            <div className="product-info">{trackingState.product.name}</div>

            <div className="product-info">Quantity: {trackingState.quantity}</div>
            <div className="product-info">Status: {orderStatus}</div>

            <img
              className="product-image"
              src={`/${String(trackingState.product.image || '').replace(/^\//, '')}`}
              alt={trackingState.product.name}
            />

            <div className="progress-labels-container">
              <div className={`progress-label ${isPreparing ? 'current-status' : ''}`}>Preparing</div>
              <div className={`progress-label ${isShipped ? 'current-status' : ''}`}>Shipped</div>
              <div className={`progress-label ${isDelivered ? 'current-status' : ''}`}>Delivered</div>
            </div>

            <div className="progress-bar-container">
              <div
                className="progress-bar"
                style={{ width: `${progress}%` }}
                aria-label="Shipping progress"
              ></div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export const TrackingOrder = TrackingOrders;
