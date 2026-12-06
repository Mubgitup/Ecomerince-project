import { Fragment, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import './OrdersPages.css';
import '../component/header.css';
import '../index.css';
import { Header } from '../component/header';
import { getOrders, getErrorMessage } from '../api.js';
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
  const [buyingIds, setBuyingIds] = useState(new Set());
  const navigate = useNavigate();
  const { addToCart } = useCart();

  useEffect(() => {
    let ignore = false;

    async function loadOrders() {
      setLoading(true);
      try {
        const data = await getOrders('products');
        if (!ignore) {
          setOrders(Array.isArray(data) ? data : []);
          setError('');
        }
      } catch (err) {
        console.error('Failed to load orders:', err);
        if (!ignore) {
          setError(getErrorMessage(err, 'Unable to load your orders. Make sure the backend is running, then refresh the page.'));
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadOrders();
    return () => {
      ignore = true;
    };
  }, []);

  async function handleBuyAgain(productId) {
    if (!productId || buyingIds.has(productId)) {
      return;
    }
    setBuyingIds((prev) => new Set(prev).add(productId));
    const result = await addToCart(productId, 1);
    setBuyingIds((prev) => {
      const next = new Set(prev);
      next.delete(productId);
      return next;
    });
    if (result?.ok) {
      navigate('/checkout');
    } else if (result?.error) {
      setError(result.error);
    }
  }

  return (
    <>
      <title>Orders</title>
      <Header />
      <div className="orders-page">
        <div className="page-title">Your Orders</div>

        {error && (
          <p className="orders-status-message" role="alert">
            {error}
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
          {orders.map((order) => (
            <div key={order.id} className="order-container">
              <div className="order-header">
                <div className="order-header-left-section">
                  <div className="order-date">
                    <div className="order-header-label">Order Placed:</div>
                    <div>{formatOrderDate(order.orderTimeMs)}</div>
                  </div>
                  <div className="order-total">
                    <div className="order-header-label">Total:</div>
                    <div>{formatPrice(order.totalCostCents)}</div>
                  </div>
                  <div className="order-status-wrap">
                    <div className="order-header-label">Status:</div>
                    <span className={`order-status-badge status-${String(order.orderStatus || 'Pending').toLowerCase()}`}>
                      {order.orderStatus || 'Pending'}
                    </span>
                  </div>
                </div>

                <div className="order-header-right-section">
                  <div className="order-header-label">Order ID:</div>
                  <div>{order.id}</div>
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
                        <div className="product-delivery-date">
                          Arriving on: {formatDeliveryDate(orderProduct.estimatedDeliveryTimeMs)}
                        </div>
                        <div className="product-quantity">Quantity: {orderProduct.quantity}</div>
                        <button
                          className="buy-again-button button-primary"
                          type="button"
                          disabled={!orderProduct.productId || buyingIds.has(orderProduct.productId)}
                          onClick={() => handleBuyAgain(orderProduct.productId)}
                        >
                          <img className="buy-again-icon" src="/images/icons/buy-again.png" alt="" />
                          <span className="buy-again-message">
                            {buyingIds.has(orderProduct.productId) ? 'Adding...' : 'Add to Cart'}
                          </span>
                        </button>
                      </div>

                      <div className="product-actions">
                        <Link
                          to={`/tracking?orderId=${encodeURIComponent(order.id)}&productId=${encodeURIComponent(orderProduct.productId || '')}`}
                          state={{
                            orderId: order.id,
                            orderStatus: order.orderStatus || 'Pending',
                            productId: orderProduct.productId,
                            quantity: orderProduct.quantity,
                            estimatedDeliveryTimeMs: orderProduct.estimatedDeliveryTimeMs,
                            product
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
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
