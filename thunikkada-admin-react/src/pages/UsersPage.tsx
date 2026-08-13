import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCollection } from '../hooks/useFirestore';
import type { AppUser } from '../types';

function formatINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

function formatDate(value: Date | string | undefined) {
  if (!value) return '—';
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN');
}

type RoleFilter = 'all' | 'customer' | 'admin' | 'superadmin';

export function UsersPage() {
  const { data: users, loading } = useCollection<AppUser>('users');
  const [role, setRole] = useState<RoleFilter>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    let list = [...users].sort((a, b) =>
      String(b.lastLoginAt || b.createdAt || '').localeCompare(
        String(a.lastLoginAt || a.createdAt || ''),
      ),
    );
    if (role !== 'all') list = list.filter((u) => (u.role || 'customer') === role);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (u) =>
          u.displayName?.toLowerCase().includes(q) ||
          u.email?.toLowerCase().includes(q) ||
          u.phone?.includes(q) ||
          u.id.toLowerCase().includes(q),
      );
    }
    return list;
  }, [users, role, search]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: users.length };
    for (const u of users) {
      const r = u.role || 'customer';
      map[r] = (map[r] ?? 0) + 1;
    }
    return map;
  }, [users]);

  if (loading) {
    return (
      <div className="spinner-container">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div className="page-header__left">
          <h2 className="page-header__title">Users</h2>
          <p className="page-header__subtitle">
            Customers signed in via Google — carts, wishlists, and orders
          </p>
        </div>
      </div>

      <div className="filter-tabs mb-md">
        {(['all', 'customer', 'admin', 'superadmin'] as RoleFilter[]).map((r) => (
          <button
            key={r}
            type="button"
            className={`filter-tab${role === r ? ' filter-tab--active' : ''}`}
            onClick={() => setRole(r)}
          >
            {r}
            <span className="filter-tab__count">{counts[r] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="data-table-wrapper">
        <div className="data-table-toolbar">
          <div className="search-input">
            <span className="search-input__icon">⌕</span>
            <input
              className="search-input__field"
              placeholder="Search by name, email, phone…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state__title">No users</p>
            <p className="empty-state__text">
              Users appear here after they sign in on the storefront.
            </p>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Cart</th>
                <th>Wishlist</th>
                <th>Orders</th>
                <th className="text-right">Spent</th>
                <th>Last login</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => {
                const cartQty = (u.cartItems ?? []).reduce(
                  (sum, line) => sum + (Number(line.quantity) || 0),
                  0,
                );
                return (
                  <tr key={u.id}>
                    <td>
                      <Link to={`/users/${u.id}`} className="table-product-cell">
                        <div className="table-thumb">
                          {u.photoURL ? (
                            <img src={u.photoURL} alt="" />
                          ) : (
                            (u.displayName || u.email || '?').charAt(0).toUpperCase()
                          )}
                        </div>
                        <div>
                          <p className="table-product-cell__name">
                            {u.displayName || '—'}
                            {u.isBlocked ? (
                              <span className="badge badge--cancelled" style={{ marginLeft: 8 }}>
                                blocked
                              </span>
                            ) : null}
                          </p>
                          <p className="table-product-cell__sku">{u.email || u.id}</p>
                        </div>
                      </Link>
                    </td>
                    <td>
                      <span className="badge badge--pending">{u.role || 'customer'}</span>
                    </td>
                    <td>{cartQty}</td>
                    <td>{(u.wishlistIds ?? []).length}</td>
                    <td>{u.orderCount ?? 0}</td>
                    <td className="text-right fw-600">
                      {formatINR(Number(u.totalSpent) || 0)}
                    </td>
                    <td>
                      <span className="table-product-cell__sku">
                        {formatDate(u.lastLoginAt)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
