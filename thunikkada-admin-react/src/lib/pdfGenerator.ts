import jsPDF from 'jspdf';
import type { Order } from '../types';

function formatAmount(num: number): string {
  return `Rs. ${num.toLocaleString('en-IN')}`;
}

export function generatePackingSlipPDF(order: Order): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const margin = 15;
  let y = 15;

  // --- BRAND HEADER ---
  doc.setFillColor(26, 26, 46); // Dark brand color (#1a1a2e)
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('THUNIKKADA', margin, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('PREMIUM CLOTHING & APPAREL', margin, 23);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('PACKING SLIP', pageWidth - margin, 18, { align: 'right' });

  y = 36;

  // --- ORDER METADATA & SHIPPING ADDRESS GRID ---
  doc.setTextColor(30, 30, 30);

  // Left Column: Customer / Ship To
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('SHIP TO:', margin, y);
  y += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  const custName = order.customer?.name || order.customerName || 'Customer';
  doc.text(custName, margin, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(60, 60, 60);

  if (order.customer?.phone) {
    doc.text(`Phone: ${order.customer.phone}`, margin, y);
    y += 4.5;
  }
  if (order.customerEmail || order.customer?.email) {
    doc.text(`Email: ${order.customer?.email || order.customerEmail}`, margin, y);
    y += 4.5;
  }

  const addressLines: string[] = [];
  if (order.customer?.address) addressLines.push(order.customer.address);
  const cityStateZip = [order.customer?.city, order.customer?.state, order.customer?.pincode]
    .filter(Boolean)
    .join(', ');
  if (cityStateZip) addressLines.push(cityStateZip);
  if (order.customer?.landmark) addressLines.push(`Landmark: ${order.customer.landmark}`);

  for (const line of addressLines) {
    const wrapped = doc.splitTextToSize(line, 90);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4.5;
  }

  const leftColumnEndY = y;

  // Right Column: Order Details Box
  let rightY = 36;
  const rightColX = 120;
  const rightColWidth = pageWidth - margin - rightColX;

  doc.setFillColor(245, 245, 248);
  doc.roundedRect(rightColX, rightY, rightColWidth, 28, 2, 2, 'F');

  rightY += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(30, 30, 30);
  doc.text('ORDER DETAILS', rightColX + 5, rightY);

  rightY += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);

  const orderNum = order.orderNumber || order.id;
  doc.text(`Order ID: ${orderNum}`, rightColX + 5, rightY);
  rightY += 5;

  const dateStr = order.createdAt
    ? new Date(String(order.createdAt)).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-IN');
  doc.text(`Order Date: ${dateStr}`, rightColX + 5, rightY);
  rightY += 5;

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(16, 185, 129); // Green text for PREPAID
  doc.text('Payment: PREPAID', rightColX + 5, rightY);

  y = Math.max(leftColumnEndY, rightY + 8) + 5;

  // --- ITEMS TABLE ---
  const colX = {
    num: margin + 3,
    item: margin + 12,
    variant: 110,
    qty: 148,
    total: pageWidth - margin - 3,
  };

  // Table Header Background
  doc.setFillColor(230, 230, 235);
  doc.rect(margin, y, pageWidth - margin * 2, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(40, 40, 40);
  doc.text('#', colX.num, y + 5.5);
  doc.text('ITEM DESCRIPTION', colX.item, y + 5.5);
  doc.text('VARIANT', colX.variant, y + 5.5);
  doc.text('QTY', colX.qty, y + 5.5);
  doc.text('AMOUNT', colX.total, y + 5.5, { align: 'right' });

  y += 8;

  // Table Rows
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 30, 30);

  const items = order.items ?? [];
  items.forEach((item, idx) => {
    const rowHeight = 9;

    if (idx % 2 === 1) {
      doc.setFillColor(250, 250, 252);
      doc.rect(margin, y, pageWidth - margin * 2, rowHeight, 'F');
    }

    doc.text(String(idx + 1), colX.num, y + 6);

    const itemName = item.name.length > 42 ? item.name.slice(0, 40) + '…' : item.name;
    doc.text(itemName, colX.item, y + 6);

    const variantStr = [item.size ? `Size: ${item.size}` : '', item.color ? `Color: ${item.color}` : '']
      .filter(Boolean)
      .join(' | ') || 'Default';
    doc.text(variantStr, colX.variant, y + 6);

    doc.text(String(item.quantity), colX.qty, y + 6);

    const lineTotal = formatAmount((item.price ?? 0) * item.quantity);
    doc.text(lineTotal, colX.total, y + 6, { align: 'right' });

    // Subtle row divider line
    doc.setDrawColor(230, 230, 230);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

    y += rowHeight;
  });

  y += 5;

  // --- PRICE SUMMARY BOX ---
  const summaryWidth = 75;
  const summaryX = pageWidth - margin - summaryWidth;

  const subtotal = order.priceSummary?.subtotal ?? 0;
  const discount = order.priceSummary?.discount ?? 0;
  const total = order.priceSummary?.total ?? 0;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  if (discount > 0) {
    doc.text('Subtotal:', summaryX + 5, y);
    doc.text(formatAmount(subtotal), pageWidth - margin, y, { align: 'right' });
    y += 5;

    doc.text('Discount:', summaryX + 5, y);
    doc.text(`- ${formatAmount(discount)}`, pageWidth - margin, y, { align: 'right' });
    y += 5;
  }

  doc.text('Shipping:', summaryX + 5, y);
  doc.text('FREE', pageWidth - margin, y, { align: 'right' });
  y += 6;

  // Total Row
  doc.setFillColor(26, 26, 46);
  doc.roundedRect(summaryX, y - 1, summaryWidth, 9, 1.5, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TOTAL AMOUNT:', summaryX + 5, y + 5);
  doc.text(formatAmount(total), pageWidth - margin - 3, y + 5, { align: 'right' });

  y += 18;

  // --- FOOTER & POLICIES ---
  doc.setDrawColor(220, 220, 220);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  doc.setTextColor(100, 100, 100);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.text(
    'Thank you for shopping with Thunikkada! Please inspect your package upon delivery.',
    margin,
    y
  );
  y += 4.5;
  doc.text(
    '7-day replacement guarantee is valid for eligible items from the date of delivery.',
    margin,
    y
  );

  // Save the PDF file
  const fileName = `PackingSlip_${orderNum}.pdf`;
  doc.save(fileName);
}
