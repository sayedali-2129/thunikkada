import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useDocument, updateDocument } from '../hooks/useFirestore';
import type { Order, OrderStatus } from '../types';

function formatINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

const STATUS_OPTIONS: OrderStatus[] = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
];

export function OrderDetailPage() {
  const { id } = useParams();
  const { data: order, loading, refresh } = useDocument<Order>('orders', id);
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [tracking, setTracking] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="spinner-container">
        <div className="spinner" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="empty-state">
        <p className="empty-state__title">Order not found</p>
        <Link to="/orders" className="btn btn--secondary">
          Back to orders
        </Link>
      </div>
    );
  }

  const currentStatus = status || order.status;
  const currentTracking = tracking || order.trackingNumber || '';

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await updateDocument('orders', order.id, {
        status: currentStatus,
        trackingNumber: currentTracking,
      });
      setMessage('Order updated');
      await refresh();
    } catch (err) {
      console.error(err);
      setMessage('Failed to update order');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-header__left">
          <p className="page-header__subtitle">
            <Link to="/orders">Orders</Link> / {order.orderNumber || order.id}
          </p>
          <h2 className="page-header__title">{order.orderNumber || order.id}</h2>
        </div>
        <span className={`badge badge--${order.status}`}>{order.status}</span>
      </div>

      <div className="order-detail">
        <div className="order-detail__main">
          <div className="card">
            <div className="card__header">
              <h3 className="card__title">Items</h3>
            </div>
            <div className="card__body">
              <table className="order-items-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Qty</th>
                    <th className="text-right">Price</th>
                  </tr>
                </thead>
                <tbody>
                  {(order.items ?? []).map((item, i) => (
                    <tr key={`${item.productId}-${i}`}>
                      <td>
                        <div className="table-product-cell">
                          <div className="table-thumb">
                            {item.image ? <img src={item.image} alt="" /> : item.name.charAt(0)}
                          </div>
                          <div>
                            <p className="table-product-cell__name">{item.name}</p>
                            <p className="table-product-cell__sku">
                              {[item.size, item.color].filter(Boolean).join(' · ') || '—'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>{item.quantity}</td>
                      <td className="text-right">{formatINR(item.price * item.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card__header">
              <h3 className="card__title">Price Summary</h3>
            </div>
            <div className="card__body">
              <div className="order-summary-row">
                <span>Subtotal</span>
                <span>{formatINR(order.priceSummary?.subtotal ?? 0)}</span>
              </div>
              <div className="order-summary-row">
                <span>Discount</span>
                <span>-{formatINR(order.priceSummary?.discount ?? 0)}</span>
              </div>
              <div className="order-summary-row">
                <span>Shipping</span>
                <span>{formatINR(order.priceSummary?.shipping ?? 0)}</span>
              </div>
              <div className="order-summary-row order-summary-row--total">
                <span>Total</span>
                <span>{formatINR(order.priceSummary?.total ?? 0)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="order-detail__sidebar">
          <div className="card">
            <div className="card__header">
              <h3 className="card__title">Customer</h3>
            </div>
            <div className="card__body">
              <p className="fw-600">{order.customer?.name || order.customerName}</p>
              <p className="text-muted mt-sm">{order.customer?.email || order.customerEmail}</p>
              <p className="text-muted">{order.customer?.phone}</p>
              <p className="mt-md">
                {order.customer?.address}
                <br />
                {order.customer?.city}, {order.customer?.state} {order.customer?.pincode}
              </p>
              {order.customer?.landmark && (
                <p className="text-muted mt-sm">Landmark: {order.customer.landmark}</p>
              )}
            </div>
          </div>

          <form className="card" onSubmit={(e) => void onSave(e)}>
            <div className="card__header">
              <h3 className="card__title">Fulfillment</h3>
            </div>
            <div className="card__body">
              {message && <p className="mb-md text-success">{message}</p>}
              <div className="form-field">
                <label className="form-field__label">Status</label>
                <select
                  className="form-select"
                  value={currentStatus}
                  onChange={(e) => setStatus(e.target.value as OrderStatus)}
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label className="form-field__label">Tracking Number</label>
                <input
                  className="form-input"
                  value={currentTracking}
                  onChange={(e) => setTracking(e.target.value)}
                  placeholder="Courier AWB / tracking ID"
                />
              </div>
              <p className="form-field__hint mb-md">
                Payment method: {order.paymentMethod || 'cod'}
              </p>
              <button type="submit" className="btn btn--primary" disabled={saving} style={{ width: '100%' }}>
                {saving ? 'Saving…' : 'Update Order'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
