import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  useCollection,
  useDocument,
  updateDocument,
} from '../hooks/useFirestore';
import type { AppUser, Order, Product } from '../types';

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

export function UserDetailPage() {
  const { id } = useParams();
  const { data: user, loading, refresh } = useDocument<AppUser>('users', id);
  const { data: products } = useCollection<Product>('products');
  const { data: orders } = useCollection<Order>('orders');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const userOrders = useMemo(() => {
    if (!user) return [];
    return orders
      .filter((o) => o.userId === user.id)
      .sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt)),
      );
  }, [orders, user]);

  const cartLines = user?.cartItems ?? [];
  const wishlistIds = user?.wishlistIds ?? [];

  const cartTotal = cartLines.reduce((sum, line) => {
    const product = productById.get(line.productId);
    const unit =
      line.unitPrice ??
      product?.price ??
      0;
    return sum + unit * (Number(line.quantity) || 0);
  }, 0);

  const toggleBlocked = async () => {
    if (!user) return;
    setSaving(true);
    setMessage(null);
    try {
      await updateDocument('users', user.id, {
        isBlocked: !user.isBlocked,
      });
      setMessage(user.isBlocked ? 'User unblocked' : 'User blocked');
      await refresh();
    } catch (err) {
      console.error(err);
      setMessage('Failed to update user');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="spinner-container">
        <div className="spinner" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="empty-state">
        <p className="empty-state__title">User not found</p>
        <Link to="/users" className="btn btn--secondary">
          Back to users
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div className="page-header__left">
          <p className="page-header__subtitle">
            <Link to="/users">Users</Link> / {user.displayName || user.email || user.id}
          </p>
          <h2 className="page-header__title">
            {user.displayName || 'Untitled user'}
          </h2>
        </div>
        <div className="page-header__right" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {user.isBlocked ? (
            <span className="badge badge--cancelled">blocked</span>
          ) : (
            <span className="badge badge--active">active</span>
          )}
          <button
            type="button"
            className={`btn btn--sm ${user.isBlocked ? 'btn--secondary' : 'btn--ghost'}`}
            disabled={saving}
            onClick={() => void toggleBlocked()}
          >
            {user.isBlocked ? 'Unblock' : 'Block user'}
          </button>
        </div>
      </div>

      {message && (
        <p className="text-muted text-sm mb-md" role="status">
          {message}
        </p>
      )}

      <div className="order-detail">
        <div className="order-detail__main">
          <div className="card">
            <div className="card__header">
              <h3 className="card__title">
                Cart ({cartLines.reduce((s, l) => s + (Number(l.quantity) || 0), 0)} items)
              </h3>
              <span className="fw-600">{formatINR(cartTotal)}</span>
            </div>
            <div className="card__body">
              {cartLines.length === 0 ? (
                <p className="text-muted">Cart is empty</p>
              ) : (
                <table className="order-items-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Qty</th>
                      <th className="text-right">Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cartLines.map((line, i) => {
                      const product = productById.get(line.productId);
                      const name = product?.name || line.productId;
                      const image = product?.images?.[0];
                      const unit = line.unitPrice ?? product?.price ?? 0;
                      const qty = Number(line.quantity) || 0;
                      return (
                        <tr key={`${line.productId}-${line.color}-${line.size}-${i}`}>
                          <td>
                            <div className="table-product-cell">
                              <div className="table-thumb">
                                {image ? (
                                  <img src={image} alt="" />
                                ) : (
                                  name.charAt(0)
                                )}
                              </div>
                              <div>
                                <p className="table-product-cell__name">{name}</p>
                                <p className="table-product-cell__sku">
                                  {[line.color, line.size].filter(Boolean).join(' · ') ||
                                    '—'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td>{qty}</td>
                          <td className="text-right">{formatINR(unit * qty)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              {user.couponCode ? (
                <p className="mt-md text-sm">
                  Applied coupon:{' '}
                  <span className="fw-600">{user.couponCode}</span>
                </p>
              ) : null}
            </div>
          </div>

          <div className="card">
            <div className="card__header">
              <h3 className="card__title">
                Wishlist ({wishlistIds.length})
              </h3>
            </div>
            <div className="card__body">
              {wishlistIds.length === 0 ? (
                <p className="text-muted">Wishlist is empty</p>
              ) : (
                <table className="order-items-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th className="text-right">Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wishlistIds.map((pid) => {
                      const product = productById.get(pid);
                      const name = product?.name || pid;
                      const image = product?.images?.[0];
                      return (
                        <tr key={pid}>
                          <td>
                            <div className="table-product-cell">
                              <div className="table-thumb">
                                {image ? (
                                  <img src={image} alt="" />
                                ) : (
                                  name.charAt(0)
                                )}
                              </div>
                              <div>
                                <p className="table-product-cell__name">{name}</p>
                                <p className="table-product-cell__sku">{pid}</p>
                              </div>
                            </div>
                          </td>
                          <td className="text-right">
                            {product ? formatINR(product.price) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card__header">
              <h3 className="card__title">Orders ({userOrders.length})</h3>
            </div>
            <div className="card__body">
              {userOrders.length === 0 ? (
                <p className="text-muted">No orders linked to this account</p>
              ) : (
                <table className="order-items-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Status</th>
                      <th className="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {userOrders.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <Link to={`/orders/${o.id}`} className="fw-600">
                            {o.orderNumber || o.id}
                          </Link>
                          <p className="table-product-cell__sku">
                            {formatDate(o.createdAt)}
                          </p>
                        </td>
                        <td>
                          <span className={`badge badge--${o.status}`}>
                            {o.status}
                          </span>
                        </td>
                        <td className="text-right">
                          {formatINR(o.priceSummary?.total ?? 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>

        <div className="order-detail__side">
          <div className="card">
            <div className="card__header">
              <h3 className="card__title">Profile</h3>
            </div>
            <div className="card__body">
              <div className="table-product-cell mb-md">
                <div className="table-thumb" style={{ width: 56, height: 56 }}>
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="" />
                  ) : (
                    (user.displayName || user.email || '?').charAt(0).toUpperCase()
                  )}
                </div>
                <div>
                  <p className="fw-600">{user.displayName || '—'}</p>
                  <p className="table-product-cell__sku">{user.role || 'customer'}</p>
                </div>
              </div>
              <div className="order-summary-row">
                <span>Email</span>
                <span className="text-right">{user.email || '—'}</span>
              </div>
              <div className="order-summary-row">
                <span>Phone</span>
                <span>{user.phone || '—'}</span>
              </div>
              <div className="order-summary-row">
                <span>User ID</span>
                <span className="table-product-cell__sku" style={{ wordBreak: 'break-all' }}>
                  {user.id}
                </span>
              </div>
              <div className="order-summary-row">
                <span>Orders</span>
                <span>{user.orderCount ?? userOrders.length}</span>
              </div>
              <div className="order-summary-row">
                <span>Total spent</span>
                <span className="fw-600">{formatINR(Number(user.totalSpent) || 0)}</span>
              </div>
              <div className="order-summary-row">
                <span>Joined</span>
                <span className="table-product-cell__sku">{formatDate(user.createdAt)}</span>
              </div>
              <div className="order-summary-row">
                <span>Last login</span>
                <span className="table-product-cell__sku">{formatDate(user.lastLoginAt)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
