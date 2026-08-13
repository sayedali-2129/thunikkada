import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

const TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/products': 'Products',
  '/products/new': 'New Product',
  '/categories': 'Categories',
  '/orders': 'Orders',
  '/users': 'Users',
  '/banners': 'Banners',
  '/coupons': 'Coupons',
  '/settings': 'Settings',
};

function resolveTitle(pathname: string): string {
  if (TITLES[pathname]) return TITLES[pathname];
  if (pathname.startsWith('/orders/')) return 'Order Detail';
  if (pathname.startsWith('/users/')) return 'User Detail';
  if (pathname.startsWith('/products/')) return 'Edit Product';
  return 'Admin';
}

export function AdminLayout() {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="admin-layout">
      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="admin-layout__content">
        <TopBar
          title={resolveTitle(location.pathname)}
          onMenuClick={() => setSidebarOpen((o) => !o)}
        />
        <main className="admin-layout__main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
