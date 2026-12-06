import { Routes, Route, Navigate } from 'react-router';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ProtectedRoute, AdminProtectedRoute } from './component/ProtectedRoute';

import { HomePages } from './pages/HomePages';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { Checkout } from './pages/Checkout';
import { Orders } from './pages/OrdersPages';
import { TrackingOrders } from './pages/TracksPage';

import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';

import { AccountPage } from './pages/account/AccountPage';
import { ProfilePage } from './pages/account/ProfilePage';
import { ChangePasswordPage } from './pages/account/ChangePasswordPage';

import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { ProductManagement } from './pages/admin/ProductManagement';
import { ProductForm } from './pages/admin/ProductForm';
import { CategoryManagement } from './pages/admin/CategoryManagement';
import { OrderManagement } from './pages/admin/OrderManagement';
import { OrderDetails } from './pages/admin/OrderDetails';
import { CustomerManagement } from './pages/admin/CustomerManagement';
import { InventoryManagement } from './pages/admin/InventoryManagement';
import { AdminSettings } from './pages/admin/AdminSettings';

function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <Routes>
          {/* Public Storefront */}
          <Route path="/" element={<HomePages />} />
          <Route path="/products/:productId" element={<ProductDetailPage />} />
          <Route path="/checkout" element={<Checkout />} />

          {/* Customer Authentication */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Protected Customer Pages */}
          <Route path="/orders" element={<ProtectedRoute><Orders /></ProtectedRoute>} />
          <Route path="/tracking" element={<ProtectedRoute><TrackingOrders /></ProtectedRoute>} />
          <Route path="/account" element={<ProtectedRoute><AccountPage /></ProtectedRoute>} />
          <Route path="/account/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/account/change-password" element={<ProtectedRoute><ChangePasswordPage /></ProtectedRoute>} />

          {/* Admin Portal */}
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<AdminProtectedRoute><AdminDashboard /></AdminProtectedRoute>} />
          <Route path="/admin/products" element={<AdminProtectedRoute><ProductManagement /></AdminProtectedRoute>} />
          <Route path="/admin/products/new" element={<AdminProtectedRoute><ProductForm /></AdminProtectedRoute>} />
          <Route path="/admin/products/:id/edit" element={<AdminProtectedRoute><ProductForm /></AdminProtectedRoute>} />
          <Route path="/admin/categories" element={<AdminProtectedRoute><CategoryManagement /></AdminProtectedRoute>} />
          <Route path="/admin/orders" element={<AdminProtectedRoute><OrderManagement /></AdminProtectedRoute>} />
          <Route path="/admin/orders/:id" element={<AdminProtectedRoute><OrderDetails /></AdminProtectedRoute>} />
          <Route path="/admin/customers" element={<AdminProtectedRoute><CustomerManagement /></AdminProtectedRoute>} />
          <Route path="/admin/inventory" element={<AdminProtectedRoute><InventoryManagement /></AdminProtectedRoute>} />
          <Route path="/admin/settings" element={<AdminProtectedRoute><AdminSettings /></AdminProtectedRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </CartProvider>
    </AuthProvider>
  );
}

export default App;
