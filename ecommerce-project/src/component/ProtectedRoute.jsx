import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';

export function ProtectedRoute({ children }) {
  const { isAuthenticated, authLoading } = useAuth();
  const location = useLocation();

  if (authLoading) {
    return (
      <div style={{ marginTop: '100px', textAlign: 'center', color: '#555' }}>
        Checking your session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  return children;
}

export function AdminProtectedRoute({
  children,
  requiredPermissions = [],
  requireOwner = false,
  allowPasswordChange = false
}) {
  const {
    isAuthenticated,
    isStaff,
    isSuperAdmin,
    mustChangePassword,
    hasAnyPermission,
    authLoading
  } = useAuth();
  const location = useLocation();

  if (authLoading) {
    return (
      <div style={{ padding: '48px', textAlign: 'center', color: '#555' }}>
        Verifying staff authorization...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  if (!isStaff) {
    return <Navigate to="/" replace />;
  }

  if (mustChangePassword && !allowPasswordChange) {
    return <Navigate to="/admin/settings" replace />;
  }

  if (requireOwner && !isSuperAdmin) {
    return <Navigate to="/admin" replace />;
  }

  if (requiredPermissions.length > 0 && !hasAnyPermission(...requiredPermissions)) {
    return <Navigate to="/admin" replace />;
  }

  return children;
}
