import '../component/header.css'
import '../index.css'
import './TrackingPages.css'
import { Link } from 'react-router'

export function TrackingOrders() {
    return (
        <>
            <title>Tracking</title>
            <div className="header">
                <div className="left-section">
                    <Link to="/" className="header-link">
                        <img className="logo" src="/images/logo-white.png" alt="Amazon style logo" />
                        <img className="mobile-logo" src="/images/mobile-logo-white.png" alt="Mobile logo" />
                    </Link>
                </div>

                <div className="middle-section">
                    <input className="search-bar" type="text" placeholder="Search" />

                    <button className="search-button" type="button">
                        <img className="search-icon" src="/images/icons/search-icon.png" alt="Search" />
                    </button>
                </div>
            </div>

            <div className="tracking-page">
                <div className="order-tracking">
                    <Link className="back-to-orders-link link-primary" to="/orders">
                        View all orders
                    </Link>

                    <div className="delivery-date">
                        Arriving on Monday, June 13
                    </div>

                    <div className="product-info">
                        Black and Gray Athletic Cotton Socks - 6 Pairs
                    </div>

                    <div className="product-info">
                        Quantity: 1
                    </div>

                    <img className="product-image" src="/images/products/athletic-cotton-socks-6-pairs.jpg" alt="Athletic cotton socks" />

                    <div className="progress-labels-container">
                        <div className="progress-label">Preparing</div>
                        <div className="progress-label current-status">Shipped</div>
                        <div className="progress-label">Delivered</div>
                    </div>

                    <div className="progress-bar-container">
                        <div className="progress-bar" aria-label="Shipping progress"></div>
                    </div>
                </div>
            </div>

            <div className="right-section">
                <Link className="orders-link header-link" to="/orders">
                    <span className="orders-text">Orders</span>
                </Link>

                <Link className="cart-link header-link" to="/checkout">
                    <img className="cart-icon" src="/images/icons/cart-icon.png" alt="Cart" />
                    <div className="cart-quantity">3</div>
                    <div className="cart-text">Cart</div>
                </Link>
            </div>
        </>
    )
}

export const TrackingOrder = TrackingOrders
export const TrackigOrder = TrackingOrders;