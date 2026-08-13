import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useDocument, updateDocument } from '../hooks/useFirestore';
import { generatePackingSlipPDF } from '../lib/pdfGenerator';
import { adjustOrderStock } from '../lib/stockManager';
import type { Order, OrderStatus, ReplacementStatus } from '../types';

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

async function bumpCustomerStatsIfNeeded(order: Order) {
  if (!order.userId) return;
  const userRef = doc(db, 'users', order.userId);
  const snap = await getDoc(userRef);
  if (!snap.exists()) return;
  const data = snap.data();
  // Avoid double-counting if admin confirms again.
  if (data.lastConfirmedOrderId === order.id) return;
  const total = Number(order.priceSummary?.total ?? 0);
  await updateDoc(userRef, {
    orderCount: Number(data.orderCount ?? 0) + 1,
    totalSpent: Number(data.totalSpent ?? 0) + total,
    lastConfirmedOrderId: order.id,
    updatedAt: new Date().toISOString(),
  });
}

export function OrderDetailPage() {
  const { id } = useParams();
  const { data: order, loading, refresh } = useDocument<Order>('orders', id);
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [tracking, setTracking] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [replStatus, setReplStatus] = useState<ReplacementStatus | ''>('');
  const [savingRepl, setSavingRepl] = useState(false);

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
  const isPending = order.status === 'pending';
  const isLocked = order.status === 'delivered' || order.status === 'cancelled';

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const patch: Record<string, unknown> = {
        status: currentStatus,
        trackingNumber: currentTracking,
      };
      if (currentStatus === 'confirmed' || currentStatus === 'processing') {
        patch.paymentStatus = 'paid';
      }
      if (currentStatus === 'cancelled') {
        patch.paymentStatus = 'failed';
      }
      if (currentStatus === 'delivered') {
        patch.deliveredAt = new Date().toISOString();
      }
      await updateDocument('orders', order.id, patch);

      // Deduct stock when confirming a pending order
      if (
        (currentStatus === 'confirmed' || currentStatus === 'processing') &&
        order.status === 'pending'
      ) {
        await bumpCustomerStatsIfNeeded(order);
        await adjustOrderStock(order, 'deduct');
      }

      // Restore stock when cancelling a confirmed/processing/shipped order
      if (
        currentStatus === 'cancelled' &&
        ['confirmed', 'processing', 'shipped'].includes(order.status)
      ) {
        await adjustOrderStock(order, 'restore');
      }
      setMessage('Order updated');
      setStatus('');
      await refresh();
    } catch (err) {
      console.error(err);
      setMessage('Failed to update order');
    } finally {
      setSaving(false);
    }
  };

  const onConfirmPayment = async () => {
    setConfirming(true);
    setMessage(null);
    try {
      await updateDocument('orders', order.id, {
        status: 'confirmed',
        paymentStatus: 'paid',
      });
      await bumpCustomerStatsIfNeeded(order);
      await adjustOrderStock(order, 'deduct');
      setMessage('Payment confirmed — order is now confirmed for the customer');
      setStatus('');
      await refresh();
    } catch (err) {
      console.error(err);
      setMessage('Failed to confirm payment');
    } finally {
      setConfirming(false);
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
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn--secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '6px 14px', fontSize: '0.85rem' }}
            onClick={() => generatePackingSlipPDF(order)}
          >
            <span>📄</span> Download Packing Slip
          </button>
          <span className={`badge badge--${order.status}`}>{order.status}</span>
        </div>
      </div>

      {isPending && (
        <div
          className="card mb-md"
          style={{
            borderColor: 'var(--color-warning, #d97706)',
            background: 'color-mix(in srgb, #f59e0b 8%, white)',
          }}
        >
          <div className="card__body" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <p className="fw-600">Awaiting WhatsApp payment confirmation</p>
              <p className="text-muted text-sm mt-sm">
                Customer sees this as pending until you confirm payment here.
              </p>
            </div>
            <button
              type="button"
              className="btn btn--primary"
              disabled={confirming}
              onClick={() => void onConfirmPayment()}
            >
              {confirming ? 'Confirming…' : 'Confirm payment'}
            </button>
          </div>
        </div>
      )}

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
                <span className="text-success">FREE</span>
              </div>
              <div className="order-summary-row">
                <span>GST</span>
                <span className="text-muted">Included in price</span>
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
              {isLocked && (
                <p className="mb-md text-muted text-sm" style={{ background: 'var(--color-bg)', padding: 8, borderRadius: 6 }}>
                  🔒 Order status cannot be changed once delivered or cancelled.
                </p>
              )}
              <div className="form-field">
                <label className="form-field__label">Status</label>
                <select
                  className="form-select"
                  value={currentStatus}
                  disabled={isLocked}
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
                  disabled={isLocked}
                  onChange={(e) => setTracking(e.target.value)}
                  placeholder="Courier AWB / tracking ID"
                />
              </div>
              <p className="form-field__hint mb-md">
                Payment: {order.paymentStatus || 'pending'} · Method: {order.paymentMethod || 'cod'}
              </p>
              <button type="submit" className="btn btn--primary" disabled={saving || isLocked} style={{ width: '100%' }}>
                {saving ? 'Saving…' : 'Update Order'}
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                style={{ width: '100%', marginTop: '0.75rem', display: 'inline-flex', justifyContent: 'center', alignItems: 'center', gap: '0.4rem' }}
                onClick={() => generatePackingSlipPDF(order)}
              >
                <span>📄</span> Download Packing Slip (PDF)
              </button>

              {order.status === 'cancelled' && (
                <button
                  type="button"
                  className="btn btn--ghost text-danger"
                  style={{ width: '100%', marginTop: '0.75rem' }}
                  onClick={async () => {
                    if (!confirm('Are you sure you want to remove this cancelled order from Admin?')) return;
                    setSaving(true);
                    try {
                      await updateDocument('orders', order.id, {
                        isDeleted: true,
                        deletedAt: new Date().toISOString(),
                      });
                      window.location.href = '/orders';
                    } catch (err) {
                      console.error(err);
                      setMessage('Failed to delete order');
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  🗑 Remove Cancelled Order
                </button>
              )}
            </div>
          </form>

          {order.replacementStatus && order.replacementStatus !== 'none' && (
            <div className="card">
              <div className="card__header">
                <h3 className="card__title">🔄 Replacement Request</h3>
              </div>
              <div className="card__body">
                <div className="order-summary-row">
                  <span className="text-muted">Reason</span>
                  <span className="fw-600">{order.replacementReason || '—'}</span>
                </div>
                <div className="order-summary-row">
                  <span className="text-muted">Requested</span>
                  <span>{order.replacementRequestedAt ? new Date(order.replacementRequestedAt).toLocaleString('en-IN') : '—'}</span>
                </div>
                <div className="order-summary-row" style={{ marginBottom: '1rem' }}>
                  <span className="text-muted">Current Status</span>
                  <span className="fw-600" style={{ textTransform: 'capitalize' }}>{order.replacementStatus}</span>
                </div>
                <div className="form-field">
                  <label className="form-field__label">Update Replacement Status</label>
                  <select
                    className="form-select"
                    value={replStatus || order.replacementStatus}
                    onChange={(e) => setReplStatus(e.target.value as ReplacementStatus)}
                  >
                    {(['requested', 'approved', 'picked_up', 'shipped', 'completed', 'rejected'] as ReplacementStatus[]).map((s) => (
                      <option key={s} value={s}>{s.replace('_', ' ')}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={savingRepl}
                  style={{ width: '100%' }}
                  onClick={() => {
                    const newReplStatus = replStatus || order.replacementStatus;
                    if (!newReplStatus || newReplStatus === order.replacementStatus) return;
                    setSavingRepl(true);
                    void (async () => {
                      try {
                        await updateDocument('orders', order.id, {
                          replacementStatus: newReplStatus,
                        });
                        setReplStatus('');
                        setMessage('Replacement status updated');
                        await refresh();
                      } catch (err) {
                        console.error(err);
                        setMessage('Failed to update replacement');
                      } finally {
                        setSavingRepl(false);
                      }
                    })();
                  }}
                >
                  {savingRepl ? 'Saving…' : 'Update Replacement'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
