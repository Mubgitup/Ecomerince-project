import { Link } from 'react-router';
import { AdminLayout } from './AdminLayout.jsx';

export function AdminAccessDenied() {
  return (
    <AdminLayout title="Access denied">
      <section className="admin-card" role="alert" style={{ maxWidth: 720, margin: '48px auto', textAlign: 'center' }}>
        <h2>Access denied</h2>
        <p>Your account does not have permission to open this management page.</p>
        <Link to="/admin" className="admin-btn admin-btn-secondary">Return to dashboard</Link>
      </section>
    </AdminLayout>
  );
}
