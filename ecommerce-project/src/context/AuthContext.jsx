import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getMe,
  loginUser,
  registerUser,
  logoutUser,
  setCsrfToken
} from '../api.js';

const AuthContext = createContext(null);

export const ROLE_LABELS = {
  super_admin: 'Business Owner / Super Admin',
  admin: 'Business Owner / Super Admin',
  store_manager: 'Store & Inventory Manager',
  order_delivery_manager: 'Order & Delivery Manager',
  finance_manager: 'Finance Manager',
  support_manager: 'Customer Relations Manager',
  website_manager: 'Website Manager',
  general_manager: 'General Manager',
  store_staff: 'Store Staff',
  inventory_staff: 'Inventory Staff',
  order_staff: 'Order Staff',
  finance_staff: 'Finance Staff',
  delivery_staff: 'Delivery Staff',
  support_staff: 'Customer Support Staff',
  customer: 'Customer'
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [authLoading, setAuthLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    try {
      const data = await getMe();
      if (data?.csrfToken) {
        setCsrfToken(data.csrfToken);
      }
      setUser(data?.user || null);
      setPermissions(Array.isArray(data?.permissions) ? data.permissions : []);
      return data?.user || null;
    } catch {
      setUser(null);
      setPermissions([]);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  async function login(credentials) {
    const data = await loginUser(credentials);
    if (data?.csrfToken) {
      setCsrfToken(data.csrfToken);
    }
    setUser(data.user);
    setPermissions(Array.isArray(data?.permissions) ? data.permissions : []);
    return data.user;
  }

  async function register(payload) {
    const data = await registerUser(payload);
    if (data?.csrfToken) {
      setCsrfToken(data.csrfToken);
    }
    setUser(data.user);
    setPermissions(Array.isArray(data?.permissions) ? data.permissions : []);
    return data.user;
  }

  async function logout() {
    await logoutUser();
    setUser(null);
    setPermissions([]);
  }

  const normalizedRole = user?.role === 'admin' ? 'super_admin' : (user?.role || null);
  const isAuthenticated = Boolean(user);
  const isSuperAdmin = normalizedRole === 'super_admin';
  const isManager = ['general_manager', 'store_manager', 'order_delivery_manager', 'finance_manager', 'support_manager', 'website_manager'].includes(normalizedRole);
  const isStaff = Boolean(normalizedRole && normalizedRole !== 'customer');
  const mustChangePassword = Boolean(user?.mustChangePassword);

  function hasPermission(code) {
    if (isSuperAdmin) return true;
    return permissions.includes(code);
  }

  function hasAnyPermission(...codes) {
    if (isSuperAdmin) return true;
    return codes.some((c) => permissions.includes(c));
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        permissions,
        authLoading,
        isAuthenticated,
        mustChangePassword,
        role: normalizedRole,
        roleLabel: ROLE_LABELS[normalizedRole] || 'Guest',
        isSuperAdmin,
        isManager,
        isStaff,
        isAdmin: isStaff,
        hasPermission,
        hasAnyPermission,
        refreshAuth,
        login,
        register,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
