import { Routes, Route, Navigate } from 'react-router';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { WebsiteContentProvider } from './context/WebsiteContentContext.jsx';
import { ProtectedRoute, AdminProtectedRoute } from './component/ProtectedRoute';

import { HomePages } from './pages/HomePages';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { Checkout } from './pages/Checkout';
import { Orders } from './pages/OrdersPages';
import { TrackingOrders } from './pages/TracksPage';
import { ContactSupportPage } from './pages/support/ContactSupportPage';

import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';

import { AccountPage } from './pages/account/AccountPage';
import { ProfilePage } from './pages/account/ProfilePage';
import { ChangePasswordPage } from './pages/account/ChangePasswordPage';
import { NotificationsPage } from './pages/account/NotificationsPage';
import { AccountAddressesPage } from './pages/account/AccountAddressesPage.jsx';
import { AccountStockNotificationsPage } from './pages/account/AccountStockNotificationsPage.jsx';

import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { ProductManagement } from './pages/admin/ProductManagement';
import { ProductForm } from './pages/admin/ProductForm';
import { ProductVariantManagement } from './pages/admin/ProductVariantManagement.jsx';
import { ProductAttributesManagement } from './pages/admin/ProductAttributesManagement.jsx';
import { PricingManagement } from './pages/admin/PricingManagement';
import { CategoryManagement } from './pages/admin/CategoryManagement';
import { OrderManagement } from './pages/admin/OrderManagement';
import { OrderDetails } from './pages/admin/OrderDetails';
import { FinanceManagement } from './pages/admin/FinanceManagement';
import { ExpenseManagement } from './pages/admin/ExpenseManagement.jsx';
import { DeliveryManagement } from './pages/admin/DeliveryManagement';
import { DeliveryConfiguration } from './pages/admin/DeliveryConfiguration.jsx';
import { SupportManagement } from './pages/admin/SupportManagement';
import { CustomerManagement } from './pages/admin/CustomerManagement';
import { InventoryManagement } from './pages/admin/InventoryManagement';
import { StockNotificationManagement } from './pages/admin/StockNotificationManagement.jsx';
import { EmployeeManagement } from './pages/admin/EmployeeManagement';
import { RolesPermissionsPage } from './pages/admin/RolesPermissionsPage';
import { ApprovalsPage } from './pages/admin/ApprovalsPage';
import { ReportsPage } from './pages/admin/ReportsPage';
import { ActivityLogsPage } from './pages/admin/ActivityLogsPage';
import { BusinessSettingsPage } from './pages/admin/BusinessSettingsPage';
import { AdminSettings } from './pages/admin/AdminSettings';
import { WebsiteManagement } from './pages/admin/WebsiteManagement.jsx';
import { AccountSecurityPage } from './pages/admin/AccountSecurityPage.jsx';
import { WebsiteInfoPage } from './pages/WebsiteInfoPage.jsx';
import { AdminAccessDenied } from './pages/admin/AdminAccessDenied.jsx';

function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <WebsiteContentProvider>
        <Routes>
          {/* Public Storefront & Support */}
          <Route path="/" element={<HomePages />} />
          <Route path="/products/:productId" element={<ProductDetailPage />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/support" element={<ContactSupportPage />} />
          <Route path="/pages/:slug" element={<WebsiteInfoPage />} />

          {/* Customer Authentication */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Protected Customer Pages */}
          <Route path="/orders" element={<ProtectedRoute><Orders /></ProtectedRoute>} />
          <Route path="/tracking" element={<ProtectedRoute><TrackingOrders /></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
          <Route path="/account" element={<ProtectedRoute><AccountPage /></ProtectedRoute>} />
          <Route path="/account/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/account/addresses" element={<ProtectedRoute><AccountAddressesPage /></ProtectedRoute>} />
          <Route path="/account/stock-notifications" element={<ProtectedRoute><AccountStockNotificationsPage /></ProtectedRoute>} />
          <Route path="/account/change-password" element={<ProtectedRoute><ChangePasswordPage /></ProtectedRoute>} />

          {/* Multi-Role Operations & Management Portal */}
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<AdminProtectedRoute><AdminDashboard /></AdminProtectedRoute>} />
          <Route path="/admin/products" element={<AdminProtectedRoute requiredPermissions={['products.read', 'products.write']}><ProductManagement /></AdminProtectedRoute>} />
          <Route path="/admin/products/new" element={<AdminProtectedRoute requiredPermissions={['products.write']}><ProductForm /></AdminProtectedRoute>} />
          <Route path="/admin/products/:id/edit" element={<AdminProtectedRoute requiredPermissions={['products.write']}><ProductForm /></AdminProtectedRoute>} />
          <Route path="/admin/products/:id/variants" element={<AdminProtectedRoute requiredPermissions={['products.read', 'products.write']}><ProductVariantManagement /></AdminProtectedRoute>} />
          <Route path="/admin/product-attributes" element={<AdminProtectedRoute requiredPermissions={['products.write']}><ProductAttributesManagement /></AdminProtectedRoute>} />
          <Route path="/admin/pricing" element={<AdminProtectedRoute requiredPermissions={['prices.propose', 'prices.approve', 'prices.override']}><PricingManagement /></AdminProtectedRoute>} />
          <Route path="/admin/categories" element={<AdminProtectedRoute requiredPermissions={['products.write']}><CategoryManagement /></AdminProtectedRoute>} />
          <Route path="/admin/inventory" element={<AdminProtectedRoute requiredPermissions={['inventory.read', 'inventory.adjust']}><InventoryManagement /></AdminProtectedRoute>} />
          <Route path="/admin/inventory/notifications" element={<AdminProtectedRoute requiredPermissions={['inventory.notifications.manage']}><StockNotificationManagement /></AdminProtectedRoute>} />
          <Route path="/admin/orders" element={<AdminProtectedRoute requiredPermissions={['orders.read', 'orders.manage']}><OrderManagement /></AdminProtectedRoute>} />
          <Route path="/admin/orders/:id" element={<AdminProtectedRoute requiredPermissions={['orders.read', 'orders.manage']}><OrderDetails /></AdminProtectedRoute>} />
          <Route path="/admin/finance" element={<AdminProtectedRoute requiredPermissions={['payments.read', 'payments.verify', 'refunds.manage']}><FinanceManagement /></AdminProtectedRoute>} />
          <Route path="/admin/expenses" element={<AdminProtectedRoute requiredPermissions={['expenses.read', 'expenses.create']}><ExpenseManagement /></AdminProtectedRoute>} />
          <Route path="/admin/delivery" element={<AdminProtectedRoute requiredPermissions={['delivery.execute', 'delivery.assign', 'delivery.exception', 'support.read']}><DeliveryManagement /></AdminProtectedRoute>} />
          <Route path="/admin/delivery/configuration" element={<AdminProtectedRoute requiredPermissions={['delivery.configure']}><DeliveryConfiguration /></AdminProtectedRoute>} />
          <Route path="/admin/support" element={<AdminProtectedRoute requiredPermissions={['support.read', 'support.reply', 'support.manage']}><SupportManagement /></AdminProtectedRoute>} />
          <Route path="/admin/customers" element={<AdminProtectedRoute requiredPermissions={['customers.read', 'customers.edit', 'customers.manage']}><CustomerManagement /></AdminProtectedRoute>} />
          <Route path="/admin/employees" element={<AdminProtectedRoute requiredPermissions={['employees.read', 'employees.manage']}><EmployeeManagement /></AdminProtectedRoute>} />
          <Route path="/admin/roles" element={<AdminProtectedRoute requireOwner><RolesPermissionsPage /></AdminProtectedRoute>} />
          <Route path="/admin/approvals" element={<AdminProtectedRoute requiredPermissions={['approvals.review']}><ApprovalsPage /></AdminProtectedRoute>} />
          <Route path="/admin/reports" element={<AdminProtectedRoute requiredPermissions={['reports.view']}><ReportsPage /></AdminProtectedRoute>} />
          <Route path="/admin/activity-logs" element={<AdminProtectedRoute requiredPermissions={['logs.view']}><ActivityLogsPage /></AdminProtectedRoute>} />
          <Route path="/admin/business-settings" element={<AdminProtectedRoute requireOwner><BusinessSettingsPage /></AdminProtectedRoute>} />
          <Route path="/admin/website" element={<AdminProtectedRoute requiredPermissions={['website.view', 'website.content.edit', 'website.publish']}><WebsiteManagement /></AdminProtectedRoute>} />
          <Route path="/admin/security" element={<AdminProtectedRoute requireOwner><AccountSecurityPage /></AdminProtectedRoute>} />
          <Route path="/admin/access-denied" element={<AdminProtectedRoute><AdminAccessDenied /></AdminProtectedRoute>} />
          <Route path="/admin/settings" element={<AdminProtectedRoute><AdminSettings /></AdminProtectedRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </WebsiteContentProvider>
      </CartProvider>
    </AuthProvider>
  );
}

export default App;
