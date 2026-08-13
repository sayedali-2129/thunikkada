import React, { useLayoutEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCollection, updateDocument } from '../hooks/useFirestore';
import { generatePackingSlipPDF } from '../lib/pdfGenerator';
import { adjustOrderStock } from '../lib/stockManager';
import { exportOrdersToExcel } from '../lib/excelExport';
import type { Order, OrderStatus, Product, ReplacementStatus } from '../types';

function formatINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

type FilterTab = OrderStatus | 'all' | 'replacements';

const STATUSES: FilterTab[] = [
  'all',
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'replacements',
];

const STATUS_OPTIONS: OrderStatus[] = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
];

const REPLACEMENT_STATUS_OPTIONS: ReplacementStatus[] = [
  'requested',
  'approved',
  'picked_up',
  'shipped',
  'completed',
  'rejected',
];

export function OrdersPage() {
  const navigate = useNavigate();
  const { data: orders, loading, refresh } = useCollection<Order>('orders');
  const { data: products } = useCollection<Product>('products');
  const [status, setStatus] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'orders' | 'products'>('orders');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Restore scroll position after orders data finishes loading
  useLayoutEffect(() => {
    if (!loading) {
      const savedPos = sessionStorage.getItem('orders_scroll_pos');
      if (savedPos) {
        window.scrollTo({ top: Number(savedPos), behavior: 'instant' });
      }
    }
  }, [loading]);

  const openOrderDetail = (id: string) => {
    sessionStorage.setItem('orders_scroll_pos', String(window.scrollY));
    navigate(`/orders/${id}`);
  };

  const activeOrders = useMemo(() => {
    return orders.filter((o) => !o.isDeleted);
  }, [orders]);

  const filtered = useMemo(() => {
    let list = [...activeOrders].sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt)),
    );
    if (status === 'replacements') {
      list = list.filter(
        (o) => o.replacementStatus && o.replacementStatus !== 'none',
      );
    } else if (status !== 'all') {
      list = list.filter((o) => o.status === status);
    }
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
  }, [activeOrders, status, search]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: activeOrders.length };
    for (const o of activeOrders) {
      map[o.status] = (map[o.status] ?? 0) + 1;
      if (o.replacementStatus && o.replacementStatus !== 'none') {
        map['replacements'] = (map['replacements'] ?? 0) + 1;
      }
    }
    return map;
  }, [activeOrders]);

  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);

  const productBreakdown = useMemo(() => {
    interface ProductAgg {
      productId: string;
      name: string;
      image: string;
      categoryName: string;
      price: number;
      ordersCount: number;
      unitsCount: number;
      totalRevenue: number;
      statusCounts: Record<string, number>;
      matchingOrders: Order[];
    }

    const map = new Map<string, ProductAgg>();

    // Build status breakdown across all active orders
    for (const o of activeOrders) {
      for (const item of o.items ?? []) {
        if (!item.productId) continue;
        let agg = map.get(item.productId);
        if (!agg) {
          agg = {
            productId: item.productId,
            name: item.name || 'Product',
            image: item.image || '',
            categoryName: '',
            price: item.price || 0,
            ordersCount: 0,
            unitsCount: 0,
            totalRevenue: 0,
            statusCounts: {},
            matchingOrders: [],
          };
          map.set(item.productId, agg);
        }

        const qty = Number(item.quantity) || 1;
        agg.statusCounts[o.status] = (agg.statusCounts[o.status] ?? 0) + qty;
        if (o.replacementStatus && o.replacementStatus !== 'none') {
          agg.statusCounts['replacements'] = (agg.statusCounts['replacements'] ?? 0) + qty;
        }
      }
    }

    // Attach product images & categories from catalog if available
    for (const p of products) {
      const agg = map.get(p.id);
      if (agg) {
        agg.name = p.name || agg.name;
        agg.categoryName = p.categoryName || '';
        agg.price = p.price || agg.price;
        const thumb = p.colorVariants?.find((c) => c.isActive !== false)?.images?.[0] || p.images?.[0];
        if (thumb) agg.image = thumb;
      }
    }

    // Calculate tab-filtered stats and collect matchingOrders
    for (const o of filtered) {
      for (const item of o.items ?? []) {
        if (!item.productId) continue;
        const agg = map.get(item.productId);
        if (agg) {
          const qty = Number(item.quantity) || 1;
          agg.ordersCount += 1;
          agg.unitsCount += qty;
          agg.totalRevenue += (Number(item.price) || 0) * qty;
          if (!agg.matchingOrders.some((ex) => ex.id === o.id)) {
            agg.matchingOrders.push(o);
          }
        }
      }
    }

    let list = Array.from(map.values());

    // Filter by active status tab
    if (status !== 'all') {
      list = list.filter((p) => p.unitsCount > 0);
    }

    // Filter by search query
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          p.productId.toLowerCase().includes(q),
      );
    }

    // Sort by units sold descending
    list.sort((a, b) => b.unitsCount - a.unitsCount || b.totalRevenue - a.totalRevenue);

    return list;
  }, [activeOrders, filtered, products, status, search]);

  const onStatusChange = async (orderId: string, newStatus: OrderStatus) => {
    const order = activeOrders.find((o) => o.id === orderId);
    if (!order) return;
    // Lock status if already delivered or cancelled
    if (order.status === 'delivered' || order.status === 'cancelled') return;

    setUpdatingId(orderId);
    try {
      const oldStatus = order.status;

      const patch: Record<string, unknown> = { status: newStatus };
      if (newStatus === 'confirmed' || newStatus === 'processing') {
        patch.paymentStatus = 'paid';
      }
      if (newStatus === 'cancelled') {
        patch.paymentStatus = 'failed';
      }
      if (newStatus === 'delivered') {
        patch.deliveredAt = new Date().toISOString();
      }
      await updateDocument('orders', orderId, patch);

      // Deduct stock when confirming a pending order
      if (
        (newStatus === 'confirmed' || newStatus === 'processing') &&
        oldStatus === 'pending'
      ) {
        await adjustOrderStock(order, 'deduct');
      }

      // Restore stock when cancelling a confirmed/processing/shipped order
      if (
        newStatus === 'cancelled' &&
        oldStatus &&
        ['confirmed', 'processing', 'shipped'].includes(oldStatus)
      ) {
        await adjustOrderStock(order, 'restore');
      }

      await refresh();
    } catch (err) {
      console.error('Failed to update status:', err);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSoftDeleteOrder = async (orderId: string) => {
    if (!confirm('Are you sure you want to remove this cancelled order from Admin?')) return;
    setUpdatingId(orderId);
    try {
      await updateDocument('orders', orderId, {
        isDeleted: true,
        deletedAt: new Date().toISOString(),
      });
      await refresh();
    } catch (err) {
      console.error('Failed to delete order:', err);
    } finally {
      setUpdatingId(null);
    }
  };

  const onReplacementStatusChange = async (
    orderId: string,
    newStatus: ReplacementStatus,
  ) => {
    setUpdatingId(orderId);
    try {
      await updateDocument('orders', orderId, {
        replacementStatus: newStatus,
      });
      await refresh();
    } catch (err) {
      console.error('Failed to update replacement status:', err);
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading) {
    return (
      <div className="spinner-container">
        <div className="spinner" />
      </div>
    );
  }

  const isReplacementsTab = status === 'replacements';

  return (
    <div>
      <div className="page-header">
        <div className="page-header__left">
          <h2 className="page-header__title">Orders</h2>
          <p className="page-header__subtitle">Live feed from WhatsApp checkout</p>
        </div>
        <div className="page-header__actions" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 4, background: 'var(--color-bg)', padding: 4, borderRadius: 8, border: '1px solid var(--color-border)' }}>
            <button
              type="button"
              className={`btn btn--sm ${viewMode === 'orders' ? 'btn--primary' : 'btn--ghost'}`}
              onClick={() => setViewMode('orders')}
            >
              📋 Customer Orders ({filtered.length})
            </button>
            <button
              type="button"
              className={`btn btn--sm ${viewMode === 'products' ? 'btn--primary' : 'btn--ghost'}`}
              onClick={() => setViewMode('products')}
            >
              📦 Product Breakdown ({productBreakdown.length})
            </button>
          </div>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => navigate('/orders/new')}
          >
            + Create Order
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={filtered.length === 0}
            onClick={() => exportOrdersToExcel(filtered, status)}
          >
            📊 Export Excel (.xlsx)
          </button>
        </div>
      </div>

      <div className="filter-tabs mb-md">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            className={`filter-tab${status === s ? ' filter-tab--active' : ''}${s === 'replacements' ? ' filter-tab--replacements' : ''}`}
            onClick={() => setStatus(s)}
            style={
              s === 'replacements'
                ? {
                    borderColor:
                      status === 'replacements'
                        ? '#d97706'
                        : undefined,
                    color:
                      status === 'replacements' ? '#b45309' : undefined,
                    background:
                      status === 'replacements'
                        ? '#fef3c7'
                        : undefined,
                  }
                : undefined
            }
          >
            {s === 'replacements' ? '🔄 replacements' : s}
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
              placeholder={
                viewMode === 'orders'
                  ? 'Search by order, name, phone…'
                  : 'Search product name or category…'
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {viewMode === 'products' ? (
          productBreakdown.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state__title">No product breakdown found</p>
              <p className="empty-state__text">No products match the selected status filter or search query.</p>
            </div>
          ) : (
            <div className="data-table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Orders (in {status})</th>
                    <th>Units Sold (in {status})</th>
                    <th>Status Breakdown (All Orders)</th>
                    <th className="text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {productBreakdown.map((p) => {
                    const isExpanded = expandedProductId === p.productId;
                    return (
                      <React.Fragment key={p.productId}>
                        <tr
                          className="clickable-row"
                          onClick={() => setExpandedProductId(isExpanded ? null : p.productId)}
                          style={{
                            cursor: 'pointer',
                            background: isExpanded ? 'rgba(59, 130, 246, 0.08)' : undefined,
                          }}
                        >
                          <td>
                            <div className="table-product-cell">
                              <span style={{ fontSize: '0.75rem', opacity: 0.6, width: 14 }}>
                                {isExpanded ? '▼' : '►'}
                              </span>
                              <div className="table-thumb">
                                {p.image ? <img src={p.image} alt="" /> : p.name.charAt(0)}
                              </div>
                              <div>
                                <p className="table-product-cell__name">{p.name}</p>
                                <p className="table-product-cell__sku">{p.productId}</p>
                              </div>
                            </div>
                          </td>
                          <td>{p.categoryName || '—'}</td>
                          <td>{formatINR(p.price)}</td>
                          <td>
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              style={{ fontWeight: 600 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedProductId(isExpanded ? null : p.productId);
                              }}
                            >
                              {p.ordersCount} orders {isExpanded ? '▲' : '▼'}
                            </button>
                          </td>
                          <td>
                            <span className="badge badge--active" style={{ fontSize: '0.8rem', padding: '4px 10px' }}>
                              {p.unitsCount} units
                            </span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', maxWidth: 280 }}>
                              {Object.entries(p.statusCounts).map(([st, cnt]) => {
                                if (!cnt) return null;
                                const isPending = st === 'pending';
                                const isDelivered = st === 'delivered';
                                const isCancelled = st === 'cancelled';
                                const isConfirmed = st === 'confirmed' || st === 'processing';
                                const bg = isPending
                                  ? '#fef3c7'
                                  : isConfirmed
                                    ? '#dbeafe'
                                    : isDelivered
                                      ? '#d1fae5'
                                      : isCancelled
                                        ? '#fee2e2'
                                        : '#e0e7ff';
                                const color = isPending
                                  ? '#b45309'
                                  : isConfirmed
                                    ? '#1d4ed8'
                                    : isDelivered
                                      ? '#047857'
                                      : isCancelled
                                        ? '#b91c1c'
                                        : '#4338ca';
                                return (
                                  <span
                                    key={st}
                                    style={{
                                      fontSize: '0.7rem',
                                      fontWeight: 600,
                                      padding: '2px 8px',
                                      borderRadius: 12,
                                      background: bg,
                                      color: color,
                                      textTransform: 'capitalize',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {cnt} {st}
                                  </span>
                                );
                              })}
                            </div>
                          </td>
                          <td className="text-right fw-600">
                            {formatINR(p.totalRevenue)}
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr style={{ background: 'var(--color-bg, #f8fafc)' }}>
                            <td colSpan={7} style={{ padding: '16px 20px' }}>
                              <div
                                style={{
                                  background: '#ffffff',
                                  border: '1px solid var(--color-border)',
                                  borderRadius: 10,
                                  padding: 16,
                                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    marginBottom: 12,
                                    paddingBottom: 8,
                                    borderBottom: '1px solid var(--color-border-light)',
                                  }}
                                >
                                  <div>
                                    <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
                                      📦 Orders for {p.name} ({p.matchingOrders.length} orders in {status})
                                    </h4>
                                    <p className="table-product-cell__sku" style={{ marginTop: 2 }}>
                                      Click any order to view full details or change status
                                    </p>
                                  </div>
                                  <Link
                                    to={`/products/${p.productId}`}
                                    className="btn btn--secondary btn--sm"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    Edit Product & Inventory →
                                  </Link>
                                </div>

                                <div className="data-table-scroll">
                                  <table className="data-table" style={{ background: '#fff' }}>
                                    <thead>
                                      <tr>
                                        <th>Order ID</th>
                                        <th>Customer</th>
                                        <th>Variant</th>
                                        <th>Qty</th>
                                        <th>Date</th>
                                        <th>Status</th>
                                        <th className="text-right">Subtotal</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {p.matchingOrders.map((o) => {
                                        const item = o.items?.find((i) => i.productId === p.productId);
                                        const qty = item?.quantity ?? 1;
                                        const itemPrice = item?.price ?? 0;
                                        const isLocked = o.status === 'delivered' || o.status === 'cancelled';
                                        return (
                                          <tr key={o.id}>
                                            <td>
                                              <Link
                                                to={`/orders/${o.id}`}
                                                className="fw-600"
                                                onClick={(e) => e.stopPropagation()}
                                              >
                                                {o.orderNumber || o.id}
                                              </Link>
                                            </td>
                                            <td>
                                              {o.userId ? (
                                                <Link
                                                  to={`/users/${o.userId}`}
                                                  className="fw-600"
                                                  onClick={(e) => e.stopPropagation()}
                                                >
                                                  {o.customer?.name || o.customerName || '—'}
                                                </Link>
                                              ) : (
                                                <p className="fw-600">
                                                  {o.customer?.name || o.customerName || '—'}
                                                </p>
                                              )}
                                              <p className="table-product-cell__sku">
                                                {o.customer?.phone || '—'}
                                              </p>
                                            </td>
                                            <td>
                                              <span
                                                className="badge"
                                                style={{
                                                  background: '#f1f5f9',
                                                  border: '1px solid #cbd5e1',
                                                  textTransform: 'capitalize',
                                                }}
                                              >
                                                {[item?.color, item?.size].filter(Boolean).join(' · ') ||
                                                  'Default'}
                                              </span>
                                            </td>
                                            <td>{qty}</td>
                                            <td className="table-product-cell__sku">
                                              {o.createdAt
                                                ? new Date(String(o.createdAt)).toLocaleString('en-IN')
                                                : '—'}
                                            </td>
                                            <td>
                                              <select
                                                className="form-select"
                                                value={o.status}
                                                disabled={updatingId === o.id || isLocked}
                                                onClick={(e) => e.stopPropagation()}
                                                onChange={(e) =>
                                                  void onStatusChange(
                                                    o.id,
                                                    e.target.value as OrderStatus,
                                                  )
                                                }
                                                style={{
                                                  fontSize: '0.75rem',
                                                  fontWeight: 600,
                                                  padding: '4px 28px 4px 8px',
                                                  minWidth: 110,
                                                  borderRadius: 20,
                                                  textTransform: 'capitalize',
                                                  opacity: updatingId === o.id || isLocked ? 0.7 : 1,
                                                  cursor: isLocked ? 'not-allowed' : 'pointer',
                                                }}
                                              >
                                                {STATUS_OPTIONS.map((s) => (
                                                  <option key={s} value={s}>
                                                    {s}
                                                  </option>
                                                ))}
                                              </select>
                                            </td>
                                            <td className="text-right fw-600">
                                              {formatINR(itemPrice * qty)}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state__title">
              {isReplacementsTab ? 'No replacement requests' : 'No orders'}
            </p>
            <p className="empty-state__text">
              {isReplacementsTab
                ? 'Replacement requests from customers will show up here.'
                : 'Orders placed via WhatsApp will show up here.'}
            </p>
          </div>
        ) : isReplacementsTab ? (
          /* ─── Replacements Table ─── */
          <div className="data-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Reason</th>
                  <th>Requested</th>
                  <th>Replacement Status</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((o) => (
                  <tr
                    key={o.id}
                    className="clickable-row"
                    onClick={() => openOrderDetail(o.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>
                      <Link to={`/orders/${o.id}`} className="fw-600">
                        {o.orderNumber || o.id}
                      </Link>
                      <p className="table-product-cell__sku">
                        {o.createdAt
                          ? new Date(String(o.createdAt)).toLocaleString('en-IN')
                          : '—'}
                      </p>
                    </td>
                    <td>
                      <p className="fw-600">
                        {o.customer?.name || o.customerName || '—'}
                      </p>
                      <p className="table-product-cell__sku">
                        {o.customer?.phone || '—'}
                      </p>
                    </td>
                    <td>
                      <p className="fw-600" style={{ fontSize: '0.8rem' }}>
                        {o.replacementReason || '—'}
                      </p>
                    </td>
                    <td>
                      <p style={{ fontSize: '0.8rem' }}>
                        {o.replacementRequestedAt
                          ? new Date(o.replacementRequestedAt).toLocaleDateString(
                              'en-IN',
                            )
                          : '—'}
                      </p>
                    </td>
                    <td>
                      <select
                        className="form-select"
                        value={o.replacementStatus || 'requested'}
                        disabled={updatingId === o.id}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          void onReplacementStatusChange(
                            o.id,
                            e.target.value as ReplacementStatus,
                          )
                        }
                        style={{
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          padding: '4px 28px 4px 8px',
                          minWidth: 120,
                          borderRadius: 20,
                          textTransform: 'capitalize',
                          opacity: updatingId === o.id ? 0.5 : 1,
                          background:
                            o.replacementStatus === 'requested'
                              ? '#fef3c7'
                              : o.replacementStatus === 'completed'
                                ? '#d1fae5'
                                : o.replacementStatus === 'rejected'
                                  ? '#fee2e2'
                                  : '#e0f2fe',
                        }}
                      >
                        {REPLACEMENT_STATUS_OPTIONS.map((s) => (
                          <option key={s} value={s}>
                            {s.replace('_', ' ')}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="text-right fw-600">
                      {formatINR(o.priceSummary?.total ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          /* ─── Regular Orders Table ─── */
          <div className="data-table-scroll">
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
                  <tr
                    key={o.id}
                    className="clickable-row"
                    onClick={() => openOrderDetail(o.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <Link to={`/orders/${o.id}`} className="fw-600">
                          {o.orderNumber || o.id}
                        </Link>
                        <button
                          type="button"
                          title="Download Packing Slip (PDF)"
                          onClick={(e) => {
                            e.stopPropagation();
                            void generatePackingSlipPDF(o);
                          }}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            padding: '2px 4px',
                            fontSize: '0.9rem',
                            opacity: 0.8,
                          }}
                        >
                          📄
                        </button>
                      </div>
                      <p className="table-product-cell__sku">
                        {o.createdAt
                          ? new Date(String(o.createdAt)).toLocaleString('en-IN')
                          : '—'}
                      </p>
                    </td>
                    <td>
                      <p className="fw-600">
                        {o.customer?.name || o.customerName || '—'}
                      </p>
                      <p className="table-product-cell__sku">
                        {o.customer?.phone || '—'}
                      </p>
                    </td>
                    <td>{o.items?.length ?? 0}</td>
                    <td>
                      <select
                        className="form-select"
                        value={o.status}
                        disabled={updatingId === o.id || o.status === 'delivered' || o.status === 'cancelled'}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          void onStatusChange(
                            o.id,
                            e.target.value as OrderStatus,
                          )
                        }
                        style={{
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          padding: '4px 28px 4px 8px',
                          minWidth: 110,
                          borderRadius: 20,
                          textTransform: 'capitalize',
                          opacity: (updatingId === o.id || o.status === 'delivered' || o.status === 'cancelled') ? 0.7 : 1,
                          cursor: (o.status === 'delivered' || o.status === 'cancelled') ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {STATUS_OPTIONS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      {o.replacementStatus &&
                        o.replacementStatus !== 'none' && (
                          <span
                            className="badge"
                            style={{
                              marginTop: 4,
                              fontSize: '0.65rem',
                              background:
                                o.replacementStatus === 'requested'
                                  ? '#fef3c7'
                                  : o.replacementStatus === 'completed'
                                    ? '#d1fae5'
                                    : o.replacementStatus === 'rejected'
                                      ? '#fee2e2'
                                      : '#e0f2fe',
                              color:
                                o.replacementStatus === 'requested'
                                  ? '#b45309'
                                  : o.replacementStatus === 'completed'
                                    ? '#047857'
                                    : o.replacementStatus === 'rejected'
                                      ? '#b91c1c'
                                      : '#1d4ed8',
                            }}
                          >
                            🔄 {o.replacementStatus}
                          </span>
                        )}
                    </td>
                    <td>
                      <span className="badge badge--pending">
                        {o.paymentMethod || 'cod'}
                      </span>
                    </td>
                    <td className="text-right fw-600">
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.5rem' }}>
                          <span>{formatINR(o.priceSummary?.total ?? 0)}</span>
                          {o.status === 'cancelled' && (
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm text-danger"
                              title="Delete Cancelled Order"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleSoftDeleteOrder(o.id);
                              }}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                        {((o.priceSummary?.discount ?? 0) > 0 || (o.priceSummary?.couponDiscount ?? 0) > 0 || (o.priceSummary?.bundleDiscount ?? 0) > 0) && (
                          <span style={{ fontSize: '0.7rem', color: '#b45309', fontWeight: 500 }}>
                            -{formatINR(Number(o.priceSummary?.discount || o.priceSummary?.couponDiscount || 0) + Number(o.priceSummary?.bundleDiscount || 0))} discount {o.priceSummary?.couponCode ? `(${o.priceSummary.couponCode})` : ''}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
