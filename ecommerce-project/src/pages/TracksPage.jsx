import { Link, useLocation } from 'react-router'
import '../component/header.css'
import '../index.css'
import './TrackingPages.css'
import { Header } from '../component/header'

function formatDate(timeMs) {
  return new Date(timeMs).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  })
}

export function TrackingOrders() {
  const location = useLocation()
  const state = location.state || null

  return (
    <>
      <title>Tracking</title>
      <Header />

      <div className="tracking-page">
        {!state ? (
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

            <div className="delivery-date">Arriving on {formatDate(state.estimatedDeliveryTimeMs)}</div>

            <div className="product-info">{state.product.name}</div>

            <div className="product-info">Quantity: {state.quantity}</div>

            <img className="product-image" src={state.product.image} alt={state.product.name} />

            <div className="progress-labels-container">
              <div className="progress-label">Preparing</div>
              <div className="progress-label current-status">Shipped</div>
              <div className="progress-label">Delivered</div>
            </div>

            <div className="progress-bar-container">
              <div className="progress-bar" aria-label="Shipping progress"></div>
            </div>
          </div>
        )}
      </div>
    </>
  )
}

export const TrackingOrder = TrackingOrders
