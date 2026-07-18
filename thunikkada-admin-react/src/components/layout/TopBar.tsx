import { useAuth } from '../../hooks/useAuth';

interface TopBarProps {
  title: string;
  onMenuClick?: () => void;
}

export function TopBar({ title, onMenuClick }: TopBarProps) {
  const { user, adminUser } = useAuth();
  const name = adminUser?.displayName || user?.displayName || 'Admin';
  const photo = adminUser?.photoURL || user?.photoURL;

  return (
    <header className="topbar">
      <div className="flex items-center gap-md">
        {onMenuClick && (
          <button type="button" className="btn btn--ghost btn--icon" onClick={onMenuClick} aria-label="Open menu">
            ☰
          </button>
        )}
        <h1 className="topbar__title">{title}</h1>
      </div>
      <div className="topbar__actions">
        <div className="topbar__user">
          <div className="topbar__avatar">
            {photo ? <img src={photo} alt="" referrerPolicy="no-referrer" /> : name.charAt(0).toUpperCase()}
          </div>
          <span className="topbar__user-name">{name}</span>
        </div>
      </div>
    </header>
  );
}
