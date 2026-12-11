import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Header } from '../../component/header.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCart } from '../../context/CartContext.jsx';
import { getOrders } from '../../api.js';
import '../auth/AuthPages.css';

export function AccountPage() {
  const { user, isAdmin, logout } = useAuth();
  const { totalQuantity } = useCart();
  const [recentOrders, setRecentOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const data = await getOrders('products');
        if (!ignore && Array.isArray(data)) {
          setRecentOrders(data.slice(0, 3));
        }
      } catch {
        // handled silently on overview
      } finally {
        if (!ignore) setLoadingOrders(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, []);

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <>
      <title>My Account | Ecommerce Project</title>
      <Header />
      <div className="account-page">
        <div className="account-header-card">
          <div>
            <h1 className="account-user-title">{user?.fullName}</h1>
            <div className="account-user-meta">
              {user?.email} &middot; Role: {user?.role === 'admin' ? 'Administrator' : 'Customer'}
            </div>
          </div>

          <div className="account-actions-row">
            {isAdmin && (
              <Link to="/admin" className="button-primary account-btn-link">
                Open Admin Dashboard
              </Link>
            )}
            <button
              type="button"
              className="button-secondary account-btn-link"
              onClick={handleLogout}
            >
              Sign Out
            </button>
          </div>
        </div>

        <div className="account-grid">
          <div className="account-card">
            <div>
              <h3>Profile &amp; Delivery Info</h3>
              <p>
                Update your name, email address, phone number, and default shipping address.
              </p>
            </div>
            <Link to="/account/profile" className="button-primary account-btn-link">
              Manage Profile
            </Link>
          </div>

          <div className="account-card">
            <div>
              <h3>Saved Delivery Addresses</h3>
              <p>Save more than one delivery location and choose a destination at checkout.</p>
            </div>
            <Link to="/account/addresses" className="button-primary account-btn-link">
              Manage Addresses
            </Link>
          </div>

          <div className="account-card">
            <div>
              <h3>Back-in-Stock Notifications</h3>
              <p>Review your restock requests and the in-app and email notification history.</p>
            </div>
            <Link to="/account/stock-notifications" className="button-secondary account-btn-link">
              View Restock Requests
            </Link>
          </div>

          <div className="account-card">
            <div>
              <h3>Password &amp; Security</h3>
              <p>
                Keep your account safe by updating your password regularly.
              </p>
            </div>
            <Link to="/account/change-password" className="button-primary account-btn-link">
              Change Password
            </Link>
          </div>

          <div className="account-card">
            <div>
              <h3>Orders &amp; Tracking</h3>
              <p>
                {loadingOrders
                  ? 'Checking your recent orders...'
                  : `You have ${recentOrders.length === 3 ? '3+' : recentOrders.length} placed order(s) in your history.`}
              </p>
            </div>
            <Link to="/orders" className="button-secondary account-btn-link">
              View All Orders
            </Link>
          </div>

          <div className="account-card">
            <div>
              <h3>Shopping Cart</h3>
              <p>
                Currently holding {totalQuantity} item{totalQuantity === 1 ? '' : 's'} ready for checkout.
              </p>
            </div>
            <Link to="/checkout" className="button-secondary account-btn-link">
              Go to Checkout
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
