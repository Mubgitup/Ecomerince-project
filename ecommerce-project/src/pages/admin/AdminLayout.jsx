import { useState } from 'react';
import { AdminSidebar } from './AdminSidebar.jsx';
import { AdminHeader } from './AdminHeader.jsx';
import './AdminDashboard.css';

export function AdminLayout({ title, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="admin-shell">
      <AdminSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="admin-main">
        <AdminHeader title={title} onMenuClick={() => setSidebarOpen((p) => !p)} />
        <main className="admin-content">{children}</main>
      </div>
    </div>
  );
}
