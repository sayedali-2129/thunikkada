import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCollection } from '../hooks/useFirestore';
import { exportProfitReportToExcel } from '../lib/excelExport';
import type { Order, Product, ColorVariant } from '../types';

function formatINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

/** Find the purchase price for a specific item from its product variant data. */
function lookupPurchasePrice(
  product: Product | undefined,
  color: string | undefined,
  size: string | undefined,
): number {
  if (!product?.colorVariants?.length) return 0;

  // Find matching colour variant
  const cv =
    product.colorVariants.find(
      (c: ColorVariant) => c.color?.toLowerCase() === color?.toLowerCase(),
    ) ?? product.colorVariants[0];

  if (!cv?.sizes?.length) return 0;

  // Find matching size
  const sv =
    cv.sizes.find((s) => s.size?.toLowerCase() === size?.toLowerCase()) ??
    cv.sizes[0];

  return Number(sv?.purchasePrice ?? 0);
}

type Period = '7d' | '30d' | '90d' | 'all';

function periodStart(period: Period): Date {
  if (period === 'all') return new Date(0);
  const d = new Date();
  const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
  d.setDate(d.getDate() - days);
  return d;
}

interface ProductProfit {
  productId: string;
  name: string;
  image: string;
  unitsSold: number;
  revenue: number;
  discount: number;
  cost: number;
  profit: number;
  margin: number;
  orderCount: number;
}

export function ReportsPage() {
  const { data: orders, loading: ordersLoading } = useCollection<Order>('orders');
  const { data: products, loading: productsLoading } = useCollection<Product>('products');
  const [period, setPeriod] = useState<Period>('all');

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  // Filter orders by period and only count active delivered orders
  const filteredOrders = useMemo(() => {
    const start = periodStart(period);
    return orders.filter((o) => {
      if (o.isDeleted) return false;
      const created = new Date(String(o.createdAt));
      if (created < start) return false;
      // Only count delivered orders for profit reporting
      return o.status === 'delivered';
    });
  }, [orders, period]);

  // Compute product-wise profit (accounting for coupon/bundle discounts)
  const report = useMemo(() => {
    const map = new Map<string, ProductProfit>();
    const orderIdsByProduct = new Map<string, Set<string>>();

    for (const order of filteredOrders) {
      const orderSubtotal = Math.max(0, Number(order.priceSummary?.subtotal ?? 0));
      const orderTotal = Math.max(0, Number(order.priceSummary?.total ?? 0));
      // Pro-rata discount factor for line revenue
      const discountRatio = orderSubtotal > 0 ? orderTotal / orderSubtotal : 0;

      for (const item of order.items ?? []) {
        const existing = map.get(item.productId);
        const product = productMap.get(item.productId);
        const purchasePrice = lookupPurchasePrice(product, item.color, item.size);

        const rawLineSubtotal = (Number(item.price) || 0) * (Number(item.quantity) || 0);
        // Net revenue after applying pro-rata coupon & bundle discounts
        const lineRevenue = Math.round(rawLineSubtotal * discountRatio);
        const lineDiscount = Math.max(0, rawLineSubtotal - lineRevenue);
        const lineCost = purchasePrice * (Number(item.quantity) || 0);

        if (!orderIdsByProduct.has(item.productId)) {
          orderIdsByProduct.set(item.productId, new Set());
        }
        orderIdsByProduct.get(item.productId)!.add(order.id);

        if (existing) {
          existing.unitsSold += item.quantity;
          existing.revenue += lineRevenue;
          existing.discount += lineDiscount;
          existing.cost += lineCost;
          existing.profit = existing.revenue - existing.cost;
          existing.margin =
            existing.revenue > 0
              ? (existing.profit / existing.revenue) * 100
              : 0;
          existing.orderCount = orderIdsByProduct.get(item.productId)!.size;
        } else {
          const profit = lineRevenue - lineCost;
          map.set(item.productId, {
            productId: item.productId,
            name: item.name || product?.name || 'Unknown',
            image: item.image || product?.images?.[0] || '',
            unitsSold: item.quantity,
            revenue: lineRevenue,
            discount: lineDiscount,
            cost: lineCost,
            profit,
            margin: lineRevenue > 0 ? (profit / lineRevenue) * 100 : 0,
            orderCount: 1,
          });
        }
      }
    }

    return [...map.values()].sort((a, b) => b.revenue - a.revenue);
  }, [filteredOrders, productMap]);

  // Totals
  const totals = useMemo(() => {
    // Total Revenue is exact sum of order.priceSummary.total across delivered orders
    const totalRevenue = filteredOrders.reduce(
      (s, o) => s + Math.max(0, Number(o.priceSummary?.total ?? 0)),
      0,
    );
    // Total Discounts given across delivered orders
    const totalDiscounts = filteredOrders.reduce(
      (s, o) =>
        s +
        Math.max(
          0,
          Number(o.priceSummary?.discount ?? 0) ||
            Number(o.priceSummary?.couponDiscount ?? 0),
        ) +
        Math.max(0, Number(o.priceSummary?.bundleDiscount ?? 0)),
      0,
    );
    const totalCost = report.reduce((s, r) => s + r.cost, 0);
    const totalProfit = totalRevenue - totalCost;
    const totalUnits = report.reduce((s, r) => s + r.unitsSold, 0);
    const avgMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;
    return {
      revenue: totalRevenue,
      discounts: totalDiscounts,
      cost: totalCost,
      profit: totalProfit,
      units: totalUnits,
      margin: avgMargin,
      orders: filteredOrders.length,
    };
  }, [report, filteredOrders]);

  if (ordersLoading || productsLoading) {
    return (
      <div className="spinner-container">
        <div className="spinner" />
        <p className="spinner-label">Loading reports…</p>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div className="page-header__left">
          <h2 className="page-header__title">Profit Reports</h2>
          <p className="page-header__subtitle">
            Revenue, cost &amp; profit breakdown by product
          </p>
        </div>
        <div className="page-header__actions">
          <button
            type="button"
            className="btn btn--primary"
            disabled={report.length === 0}
            onClick={() => {
              const label =
                period === 'all'
                  ? 'All Time'
                  : period === '7d'
                    ? 'Last 7 Days'
                    : period === '30d'
                      ? 'Last 30 Days'
                      : 'Last 90 Days';
              exportProfitReportToExcel(report, totals, label);
            }}
          >
            📊 Export Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Period filter */}
      <div className="filter-tabs mb-md">
        {(['all', '7d', '30d', '90d'] as Period[]).map((p) => (
          <button
            key={p}
            type="button"
            className={`filter-tab${period === p ? ' filter-tab--active' : ''}`}
            onClick={() => setPeriod(p)}
          >
            {p === 'all' ? 'All Time' : p === '7d' ? 'Last 7 Days' : p === '30d' ? 'Last 30 Days' : 'Last 90 Days'}
          </button>
        ))}
      </div>

      {/* Summary cards */}
      <div className="stats-grid" style={{ marginBottom: '1.5rem', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        <div className="stats-card">
          <div className="stats-card__icon stats-card__icon--revenue">₹</div>
          <div className="stats-card__content">
            <p className="stats-card__label">Total Revenue</p>
            <p className="stats-card__value">{formatINR(totals.revenue)}</p>
            <span className="stats-card__trend">{totals.orders} orders</span>
          </div>
        </div>
        <div className="stats-card">
          <div className="stats-card__icon" style={{ background: '#fef3c7', color: '#b45309' }}>🏷</div>
          <div className="stats-card__content">
            <p className="stats-card__label">Discounts Given</p>
            <p className="stats-card__value" style={{ color: '#b45309' }}>{formatINR(totals.discounts)}</p>
            <span className="stats-card__trend">Coupons & Offers</span>
          </div>
        </div>
        <div className="stats-card">
          <div className="stats-card__icon stats-card__icon--orders">📦</div>
          <div className="stats-card__content">
            <p className="stats-card__label">Total Cost</p>
            <p className="stats-card__value">{formatINR(totals.cost)}</p>
            <span className="stats-card__trend">{totals.units} units sold</span>
          </div>
        </div>
        <div className="stats-card">
          <div className="stats-card__icon stats-card__icon--products">📈</div>
          <div className="stats-card__content">
            <p className="stats-card__label">Total Profit</p>
            <p className="stats-card__value" style={{ color: totals.profit >= 0 ? '#047857' : '#b91c1c' }}>
              {formatINR(totals.profit)}
            </p>
            <span className="stats-card__trend">Net after discounts</span>
          </div>
        </div>
        <div className="stats-card">
          <div className="stats-card__icon stats-card__icon--users">%</div>
          <div className="stats-card__content">
            <p className="stats-card__label">Avg Margin</p>
            <p className="stats-card__value">{totals.margin.toFixed(1)}%</p>
          </div>
        </div>
      </div>

      {/* Product-wise table */}
      <div className="data-table-wrapper">
        <div className="card__header">
          <h3 className="card__title">Product-wise Breakdown</h3>
        </div>

        {report.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state__title">No sales data yet</p>
            <p className="empty-state__text">
              Profit data will appear here once orders come in and purchase prices are set.
            </p>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th className="text-right">Units Sold</th>
                <th className="text-right">Revenue</th>
                <th className="text-right">Discount</th>
                <th className="text-right">Cost</th>
                <th className="text-right">Profit</th>
                <th className="text-right">Margin</th>
                <th className="text-right">Orders</th>
              </tr>
            </thead>
            <tbody>
              {report.map((r) => (
                <tr key={r.productId}>
                  <td>
                    <div className="table-product-cell">
                      <div className="table-thumb">
                        {r.image ? <img src={r.image} alt="" /> : r.name.charAt(0)}
                      </div>
                      <div>
                        <Link
                          to={`/products/${r.productId}`}
                          className="table-product-cell__name"
                          style={{ textDecoration: 'none' }}
                        >
                          {r.name}
                        </Link>
                      </div>
                    </div>
                  </td>
                  <td className="text-right">{r.unitsSold}</td>
                  <td className="text-right">{formatINR(r.revenue)}</td>
                  <td className="text-right" style={{ color: r.discount > 0 ? '#b45309' : 'inherit' }}>
                    {r.discount > 0 ? formatINR(r.discount) : '—'}
                  </td>
                  <td className="text-right">{formatINR(r.cost)}</td>
                  <td
                    className="text-right fw-600"
                    style={{ color: r.profit >= 0 ? '#047857' : '#b91c1c' }}
                  >
                    {formatINR(r.profit)}
                  </td>
                  <td className="text-right">
                    <span
                      className="badge"
                      style={{
                        background:
                          r.margin >= 30
                            ? 'var(--color-success-bg)'
                            : r.margin >= 15
                              ? 'var(--color-warning-bg)'
                              : 'var(--color-danger-bg)',
                        color:
                          r.margin >= 30
                            ? '#047857'
                            : r.margin >= 15
                              ? '#b45309'
                              : '#b91c1c',
                      }}
                    >
                      {r.margin.toFixed(1)}%
                    </span>
                  </td>
                  <td className="text-right">{r.orderCount}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ fontWeight: 700, borderTop: '2px solid var(--color-border)' }}>
                <td>Total ({report.length} products)</td>
                <td className="text-right">{totals.units}</td>
                <td className="text-right">{formatINR(totals.revenue)}</td>
                <td className="text-right" style={{ color: '#b45309' }}>{formatINR(totals.discounts)}</td>
                <td className="text-right">{formatINR(totals.cost)}</td>
                <td
                  className="text-right"
                  style={{ color: totals.profit >= 0 ? '#047857' : '#b91c1c' }}
                >
                  {formatINR(totals.profit)}
                </td>
                <td className="text-right">{totals.margin.toFixed(1)}%</td>
                <td className="text-right">{totals.orders}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {/* Cost missing warning */}
      {report.some((r) => r.cost === 0 && r.revenue > 0) && (
        <div
          className="card mt-md"
          style={{
            borderColor: 'var(--color-warning, #d97706)',
            background: 'color-mix(in srgb, #f59e0b 6%, white)',
          }}
        >
          <div className="card__body">
            <p className="fw-600">⚠ Missing purchase prices</p>
            <p className="text-muted text-sm mt-sm">
              Some products show ₹0 cost because no purchase price was set. Edit
              those products and fill in the "Purchase (₹)" field per size variant
              for accurate profit data.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
