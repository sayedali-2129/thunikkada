/**
 * Stock adjustment utility.
 * Deducts stock on order confirmation, restores on cancellation of confirmed orders.
 */

import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import type { Order } from '../types';
import type { ColorVariant } from '../lib/variants';

/**
 * Adjust stock for every item in an order.
 * direction = 'deduct'  → subtract quantities (on confirm)
 * direction = 'restore' → add quantities back   (on cancel after confirm)
 */
export async function adjustOrderStock(
  order: Order,
  direction: 'deduct' | 'restore',
): Promise<void> {
  const items = order.items ?? [];
  if (items.length === 0) return;

  // Group items by product so we only read/write each product doc once
  const grouped = new Map<string, { color: string; size: string; qty: number }[]>();
  for (const item of items) {
    const pid = (item.productId || '').split('::')[0];
    if (!pid) continue;
    const list = grouped.get(pid) || [];
    list.push({
      color: item.color || '',
      size: item.size || '',
      qty: item.quantity,
    });
    grouped.set(pid, list);
  }

  const sign = direction === 'deduct' ? -1 : 1;

  for (const [productId, lines] of grouped) {
    const ref = doc(db, 'products', productId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      console.warn(`[stock] Product ${productId} not found, skipping`);
      continue;
    }

    const data = snap.data();
    const colorVariants: ColorVariant[] = Array.isArray(data.colorVariants)
      ? data.colorVariants
      : [];

    let changed = false;

    for (const line of lines) {
      // Find the matching color variant
      const cv = colorVariants.find(
        (c) =>
          c.color.toLowerCase().trim() === line.color.toLowerCase().trim(),
      );
      if (!cv) {
        console.warn(
          `[stock] Color "${line.color}" not found in product ${productId}`,
        );
        continue;
      }

      // Find the matching size variant
      const sv = cv.sizes.find(
        (s) => s.size.toLowerCase().trim() === line.size.toLowerCase().trim(),
      );
      if (!sv) {
        console.warn(
          `[stock] Size "${line.size}" not found for color "${line.color}" in product ${productId}`,
        );
        continue;
      }

      sv.stock = Math.max(0, (sv.stock || 0) + sign * line.qty);
      changed = true;
    }

    if (!changed) continue;

    // Recalculate aggregate stock
    const totalStock = colorVariants
      .filter((c) => c.isActive !== false)
      .flatMap((c) => c.sizes)
      .reduce((sum, s) => sum + Math.max(0, Number(s.stock) || 0), 0);

    await updateDoc(ref, {
      colorVariants,
      stock: totalStock,
      updatedAt: new Date().toISOString(),
    });
  }
}
