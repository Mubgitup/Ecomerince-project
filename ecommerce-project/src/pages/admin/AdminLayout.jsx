import { useState } from 'react';
import { Link } from 'react-router';
import { AdminSidebar } from './AdminSidebar.jsx';
import { AdminHeader } from './AdminHeader.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import './AdminDashboard.css';

export function AdminLayout({ title, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { mustChangePassword } = useAuth();

  return (
    <div className="admin-shell">
      <AdminSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="admin-main">
        <AdminHeader title={title} onMenuClick={() => setSidebarOpen((p) => !p)} />
        <main className="admin-content">
          {mustChangePassword && (
            <div
              className="auth-alert"
              style={{
                background: '#fffbeb',
                border: '1px solid #fcd34d',
                color: '#92400e',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap'
              }}
            >
              <span>
                <strong>Temporary Password Active:</strong> Replace your initial password to secure your account.
              </span>
              <Link to="/admin/settings" className="admin-btn admin-btn-secondary">
                Account &amp; Security Settings
              </Link>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
