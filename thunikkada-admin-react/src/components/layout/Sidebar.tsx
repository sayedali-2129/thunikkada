import { NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

interface NavItem {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
}

const NAV: { section: string; items: NavItem[] }[] = [
  { section: 'Overview', items: [{ to: '/', label: 'Dashboard', icon: '◈', end: true }] },
  {
    section: 'Catalog',
    items: [
      { to: '/products', label: 'Products', icon: '▤' },
      { to: '/categories', label: 'Categories', icon: '▦' },
      { to: '/reviews', label: 'Reviews', icon: '★' },
    ],
  },
  {
    section: 'Sales',
    items: [
      { to: '/orders', label: 'Orders', icon: '◎' },
      { to: '/reports', label: 'Reports', icon: '▧' },
      { to: '/users', label: 'Users', icon: '☺' },
    ],
  },
  {
    section: 'Marketing',
    items: [
      { to: '/banners', label: 'Banners', icon: '▣' },
      { to: '/coupons', label: 'Coupons', icon: '◉' },
      { to: '/shorts', label: 'Shorts', icon: '▶' },
    ],
  },
  {
    section: 'System',
    items: [{ to: '/settings', label: 'Settings', icon: '⚙' }],
  },
];

interface SidebarProps {
  open?: boolean;
  onClose?: () => void;
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const { signOut } = useAuth();

  return (
    <aside className={`sidebar${open ? ' sidebar--open' : ''}`}>
      <div className="sidebar__header">
        <img
          src="/logo.png"
          alt="Thunikada"
          className="sidebar__logo"
        />
        <span className="sidebar__brand-label">Admin</span>
        {onClose && (
          <button
            type="button"
            className="sidebar__close-btn"
            onClick={onClose}
            aria-label="Close menu"
          >
            ✕
          </button>
        )}
      </div>

      <nav className="sidebar__nav">
        {NAV.map((group) => (
          <div key={group.section}>
            <p className="sidebar__section-title">{group.section}</p>
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `sidebar__nav-item${isActive ? ' sidebar__nav-item--active' : ''}`
                }
                onClick={onClose}
                style={{ position: 'relative' }}
              >
                <span className="sidebar__nav-icon">{item.icon}</span>
                {item.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar__footer">
        <button type="button" className="btn btn--ghost" style={{ width: '100%', color: '#a0a0b8' }} onClick={() => void signOut()}>
          Sign Out
        </button>
      </div>
    </aside>
  );
}
