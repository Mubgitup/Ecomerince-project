import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getMe,
  loginUser,
  adminLoginUser,
  registerUser,
  logoutUser,
  setCsrfToken
} from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    try {
      const data = await getMe();
      if (data?.csrfToken) {
        setCsrfToken(data.csrfToken);
      }
      setUser(data?.user || null);
      return data?.user || null;
    } catch {
      setUser(null);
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
    return data.user;
  }

  async function loginAdmin(credentials) {
    const data = await adminLoginUser(credentials);
    if (data?.csrfToken) {
      setCsrfToken(data.csrfToken);
    }
    setUser(data.user);
    return data.user;
  }

  async function register(payload) {
    const data = await registerUser(payload);
    if (data?.csrfToken) {
      setCsrfToken(data.csrfToken);
    }
    setUser(data.user);
    return data.user;
  }

  async function logout() {
    await logoutUser();
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        authLoading,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        refreshAuth,
        login,
        loginAdmin,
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
