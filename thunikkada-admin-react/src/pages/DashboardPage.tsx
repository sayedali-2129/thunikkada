import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useCollection } from '../hooks/useFirestore';
import type { Order, Product } from '../types';

function formatINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

function orderTotal(o: Order) {
  return o.priceSummary?.total ?? 0;
}

export function DashboardPage() {
  const { data: orders, loading: ordersLoading } = useCollection<Order>('orders');
  const { data: products, loading: productsLoading } = useCollection<Product>('products');

  const activeOrders = useMemo(() => orders.filter((o) => !o.isDeleted), [orders]);

  const stats = useMemo(() => {
    const revenue = activeOrders.reduce((sum, o) => sum + orderTotal(o), 0);
    const avg = activeOrders.length > 0 ? revenue / activeOrders.length : 0;
    const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 5);
    const pending = activeOrders.filter((o) => o.status === 'pending').length;
    return { revenue, avg, lowStock, pending, orderCount: activeOrders.length };
  }, [activeOrders, products]);

  const recentOrders = useMemo(
    () =>
      [...activeOrders]
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, 8),
    [activeOrders],
  );

  const trending = useMemo(
    () =>
      [...products]
        .filter((p) => p.isActive)
        .sort((a, b) => (b.reviewCount ?? 0) - (a.reviewCount ?? 0))
        .slice(0, 5),
    [products],
  );

  if (ordersLoading || productsLoading) {
    return (
      <div className="spinner-container">
        <div className="spinner" />
        <p className="spinner-label">Loading dashboard…</p>
      </div>
    );
  }

  return (
    <div>
      <div className="stats-grid">
        <div className="stats-card">
          <div className="stats-card__icon stats-card__icon--revenue">₹</div>
          <div className="stats-card__content">
            <p className="stats-card__label">Total Revenue</p>
            <p className="stats-card__value">{formatINR(stats.revenue)}</p>
          </div>
        </div>
        <div className="stats-card">
          <div className="stats-card__icon stats-card__icon--orders">◎</div>
          <div className="stats-card__content">
            <p className="stats-card__label">Orders</p>
            <p className="stats-card__value">{stats.orderCount}</p>
            <span className="stats-card__trend">{stats.pending} pending</span>
          </div>
        </div>
        <div className="stats-card">
          <div className="stats-card__icon stats-card__icon--products">▤</div>
          <div className="stats-card__content">
            <p className="stats-card__label">Avg Order Value</p>
            <p className="stats-card__value">{formatINR(stats.avg)}</p>
          </div>
        </div>
        <div className="stats-card">
          <div className="stats-card__icon stats-card__icon--users">!</div>
          <div className="stats-card__content">
            <p className="stats-card__label">Low Stock</p>
            <p className="stats-card__value">{stats.lowStock.length}</p>
          </div>
        </div>
      </div>

      <div className="form-row" style={{ alignItems: 'start' }}>
        <div className="card" style={{ flex: 2 }}>
          <div className="card__header">
            <h2 className="card__title">Recent Orders</h2>
            <Link to="/orders" className="btn btn--ghost btn--sm">
              View all
            </Link>
          </div>
          <div className="card__body" style={{ padding: 0 }}>
            {recentOrders.length === 0 ? (
              <div className="empty-state">
                <p className="empty-state__title">No orders yet</p>
                <p className="empty-state__text">
                  WhatsApp checkout orders will appear here.
                </p>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Status</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <Link to={`/orders/${o.id}`} className="fw-600">
                          {o.orderNumber || o.id}
                        </Link>
                      </td>
                      <td>{o.customer?.name || o.customerName || '—'}</td>
                      <td>
                        <span className={`badge badge--${o.status}`}>{o.status}</span>
                      </td>
                      <td className="text-right">{formatINR(orderTotal(o))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card" style={{ flex: 1 }}>
          <div className="card__header">
            <h2 className="card__title">Trending Products</h2>
          </div>
          <div className="card__body">
            {trending.length === 0 ? (
              <p className="text-muted">No products yet.</p>
            ) : (
              <div className="flex flex-col gap-md">
                {trending.map((p) => (
                  <div key={p.id} className="table-product-cell">
                    <div className="table-thumb">
                      {p.images?.[0] ? (
                        <img src={p.images[0]} alt="" />
                      ) : (
                        p.name.charAt(0)
                      )}
                    </div>
                    <div>
                      <p className="table-product-cell__name">{p.name}</p>
                      <p className="table-product-cell__sku">
                        {formatINR(p.price)} · stock {p.stock}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {stats.lowStock.length > 0 && (
              <div className="mt-lg">
                <p className="fw-600 mb-sm">Low stock warnings</p>
                {stats.lowStock.slice(0, 5).map((p) => (
                  <p key={p.id} className="text-danger" style={{ fontSize: '0.8125rem' }}>
                    {p.name} — {p.stock} left
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
