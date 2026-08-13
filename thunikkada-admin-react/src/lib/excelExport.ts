import * as XLSX from 'xlsx';

interface ProductProfit {
  productId: string;
  name: string;
  image: string;
  unitsSold: number;
  revenue: number;
  discount?: number;
  cost: number;
  profit: number;
  margin: number;
  orderCount: number;
}

interface ReportTotals {
  revenue: number;
  discounts?: number;
  cost: number;
  profit: number;
  units: number;
  margin: number;
  orders: number;
}

/**
 * Export Profit Report to an Excel file (.xlsx)
 */
export function exportProfitReportToExcel(
  report: ProductProfit[],
  totals: ReportTotals,
  periodLabel: string,
) {
  const wb = XLSX.utils.book_new();

  // --- Sheet 1: Product Breakdown ---
  const breakdownData = report.map((r) => ({
    'Product Name': r.name,
    'Product ID': r.productId,
    'Units Sold': r.unitsSold,
    'Revenue (₹)': r.revenue,
    'Discount (₹)': r.discount ?? 0,
    'Cost (₹)': r.cost,
    'Profit (₹)': r.profit,
    'Margin (%)': Number(r.margin.toFixed(1)),
    'Orders Count': r.orderCount,
  }));

  // Add summary row at the end
  breakdownData.push({
    'Product Name': `TOTAL (${report.length} products)`,
    'Product ID': '',
    'Units Sold': totals.units,
    'Revenue (₹)': totals.revenue,
    'Discount (₹)': totals.discounts ?? 0,
    'Cost (₹)': totals.cost,
    'Profit (₹)': totals.profit,
    'Margin (%)': Number(totals.margin.toFixed(1)),
    'Orders Count': totals.orders,
  });

  const breakdownSheet = XLSX.utils.json_to_sheet(breakdownData);
  // Auto-fit column widths
  breakdownSheet['!cols'] = [
    { wch: 30 }, // Product Name
    { wch: 20 }, // Product ID
    { wch: 12 }, // Units Sold
    { wch: 15 }, // Revenue
    { wch: 15 }, // Cost
    { wch: 15 }, // Profit
    { wch: 12 }, // Margin
    { wch: 14 }, // Orders Count
  ];

  XLSX.utils.book_append_sheet(wb, breakdownSheet, 'Profit Breakdown');

  // --- Sheet 2: Executive Summary ---
  const summaryData = [
    { Metric: 'Report Period', Value: periodLabel },
    { Metric: 'Generated At', Value: new Date().toLocaleString('en-IN') },
    { Metric: 'Total Orders Delivered', Value: totals.orders },
    { Metric: 'Total Units Sold', Value: totals.units },
    { Metric: 'Total Revenue (₹)', Value: totals.revenue },
    { Metric: 'Total Cost (₹)', Value: totals.cost },
    { Metric: 'Total Net Profit (₹)', Value: totals.profit },
    { Metric: 'Average Profit Margin (%)', Value: `${totals.margin.toFixed(1)}%` },
  ];

  const summarySheet = XLSX.utils.json_to_sheet(summaryData);
  summarySheet['!cols'] = [{ wch: 28 }, { wch: 30 }];

  XLSX.utils.book_append_sheet(wb, summarySheet, 'Executive Summary');

  // Generate file name
  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = `Thunikkada_Profit_Report_${periodLabel.replace(/\s+/g, '_')}_${dateStr}.xlsx`;

  XLSX.writeFile(wb, fileName);
}

/**
 * Export Orders List to an Excel file (.xlsx)
 */
export function exportOrdersToExcel(orders: any[], filterLabel: string = 'All') {
  const wb = XLSX.utils.book_new();

  const rows = orders.map((o) => {
    const itemsSummary = o.items
      ? o.items.map((i: any) => `${i.name || 'Item'} (x${i.quantity})`).join(', ')
      : '';
    const address = o.shippingAddress
      ? `${o.shippingAddress.addressLine || ''}, ${o.shippingAddress.city || ''}, ${o.shippingAddress.state || ''} - ${o.shippingAddress.pincode || ''}`
      : '';

    return {
      'Order ID': o.id,
      Date: o.createdAt ? new Date(o.createdAt).toLocaleString('en-IN') : '',
      Status: (o.status || '').toUpperCase(),
      'Customer Name': o.shippingAddress?.name || o.customerName || 'N/A',
      Phone: o.shippingAddress?.phone || o.customerPhone || 'N/A',
      Email: o.shippingAddress?.email || o.customerEmail || 'N/A',
      Address: address,
      Items: itemsSummary,
      'Total Items': o.items?.reduce((s: number, i: any) => s + (i.quantity || 1), 0) || 0,
      'Payment Method': o.paymentMethod || 'COD',
      'Payment Status': (o.paymentStatus || 'pending').toUpperCase(),
      'Total Amount (₹)': o.total || o.summary?.total || 0,
    };
  });

  const sheet = XLSX.utils.json_to_sheet(rows);
  sheet['!cols'] = [
    { wch: 18 }, // Order ID
    { wch: 20 }, // Date
    { wch: 14 }, // Status
    { wch: 22 }, // Customer Name
    { wch: 16 }, // Phone
    { wch: 24 }, // Email
    { wch: 35 }, // Address
    { wch: 35 }, // Items
    { wch: 12 }, // Total Items
    { wch: 16 }, // Payment Method
    { wch: 16 }, // Payment Status
    { wch: 16 }, // Total Amount
  ];

  XLSX.utils.book_append_sheet(wb, sheet, 'Orders');

  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = `Thunikkada_Orders_${filterLabel.replace(/\s+/g, '_')}_${dateStr}.xlsx`;

  XLSX.writeFile(wb, fileName);
}

/**
 * Export Products Catalogue to an Excel file (.xlsx)
 */
export function exportProductsToExcel(products: any[], categoryLabel: string = 'All') {
  const wb = XLSX.utils.book_new();

  const rows = products.map((p) => ({
    'Product ID': p.id,
    Name: p.name,
    Slug: p.slug || '',
    Category: p.categoryName || 'Uncategorized',
    'Price (₹)': p.price,
    'MRP (₹)': p.originalPrice || p.price,
    'Total Stock': p.stock || 0,
    Status: p.isActive ? 'Active' : 'Inactive',
    Featured: p.isFeatured ? 'Yes' : 'No',
    'Created At': p.createdAt ? new Date(p.createdAt).toLocaleString('en-IN') : '',
  }));

  const sheet = XLSX.utils.json_to_sheet(rows);
  sheet['!cols'] = [
    { wch: 22 }, // Product ID
    { wch: 30 }, // Name
    { wch: 25 }, // Slug
    { wch: 18 }, // Category
    { wch: 12 }, // Price
    { wch: 12 }, // MRP
    { wch: 12 }, // Total Stock
    { wch: 10 }, // Status
    { wch: 10 }, // Featured
    { wch: 20 }, // Created At
  ];

  XLSX.utils.book_append_sheet(wb, sheet, 'Products');

  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = `Thunikkada_Products_${categoryLabel.replace(/\s+/g, '_')}_${dateStr}.xlsx`;

  XLSX.writeFile(wb, fileName);
}
