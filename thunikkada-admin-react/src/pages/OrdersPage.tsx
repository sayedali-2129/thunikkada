import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCollection } from '../hooks/useFirestore';
import type { Order, OrderStatus } from '../types';

function formatINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

const STATUSES: Array<OrderStatus | 'all'> = [
  'all',
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
];

export function OrdersPage() {
  const { data: orders, loading } = useCollection<Order>('orders');
  const [status, setStatus] = useState<OrderStatus | 'all'>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    let list = [...orders].sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt)),
    );
    if (status !== 'all') list = list.filter((o) => o.status === status);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (o) =>
          (o.orderNumber || o.id).toLowerCase().includes(q) ||
          o.customer?.name?.toLowerCase().includes(q) ||
          o.customer?.phone?.includes(q) ||
          o.customerName?.toLowerCase().includes(q),
      );
    }
    return list;
  }, [orders, status, search]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: orders.length };
    for (const o of orders) {
      map[o.status] = (map[o.status] ?? 0) + 1;
    }
    return map;
  }, [orders]);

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
          <h2 className="page-header__title">Orders</h2>
          <p className="page-header__subtitle">Live feed from WhatsApp checkout</p>
        </div>
      </div>

      <div className="filter-tabs mb-md">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            className={`filter-tab${status === s ? ' filter-tab--active' : ''}`}
            onClick={() => setStatus(s)}
          >
            {s}
            <span className="filter-tab__count">{counts[s] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="data-table-wrapper">
        <div className="data-table-toolbar">
          <div className="search-input">
            <span className="search-input__icon">⌕</span>
            <input
              className="search-input__field"
              placeholder="Search by order, name, phone…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state__title">No orders</p>
            <p className="empty-state__text">Orders placed via WhatsApp will show up here.</p>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Status</th>
                <th>Payment</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link to={`/orders/${o.id}`} className="fw-600">
                      {o.orderNumber || o.id}
                    </Link>
                    <p className="table-product-cell__sku">
                      {o.createdAt ? new Date(String(o.createdAt)).toLocaleString('en-IN') : '—'}
                    </p>
                  </td>
                  <td>
                    <p className="fw-600">{o.customer?.name || o.customerName || '—'}</p>
                    <p className="table-product-cell__sku">{o.customer?.phone || '—'}</p>
                  </td>
                  <td>{o.items?.length ?? 0}</td>
                  <td>
                    <span className={`badge badge--${o.status}`}>{o.status}</span>
                  </td>
                  <td>
                    <span className="badge badge--pending">{o.paymentMethod || 'cod'}</span>
                  </td>
                  <td className="text-right fw-600">
                    {formatINR(o.priceSummary?.total ?? 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
