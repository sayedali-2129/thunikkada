/** Nested product variants: color → sizes (price + stock per size). */

export interface SizeVariant {
  size: string;
  price: number;
  originalPrice: number;
  purchasePrice: number;
  stock: number;
}

export interface ColorVariant {
  id: string;
  color: string;
  hex: string;
  /** When false, colour is hidden on the storefront but kept in Firebase */
  isActive: boolean;
  /** Colour-specific gallery (falls back to product images on storefront) */
  images: string[];
  sizes: SizeVariant[];
}

export function newSizeVariant(partial?: Partial<SizeVariant>): SizeVariant {
  return {
    size: partial?.size ?? '',
    price: Number(partial?.price ?? 0),
    originalPrice: Number(partial?.originalPrice ?? partial?.price ?? 0),
    purchasePrice: Number(partial?.purchasePrice ?? 0),
    stock: Number(partial?.stock ?? 0),
  };
}

export function newColorVariant(partial?: Partial<ColorVariant>): ColorVariant {
  return {
    id: partial?.id ?? `cv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    color: partial?.color ?? '',
    hex: partial?.hex ?? '#000000',
    isActive: partial?.isActive !== false,
    images: Array.isArray(partial?.images) ? [...partial.images] : [],
    sizes: partial?.sizes?.length
      ? partial.sizes.map((s) => newSizeVariant(s))
      : [newSizeVariant({ size: 'M' })],
  };
}

function activeVariants(colorVariants: ColorVariant[]): ColorVariant[] {
  return colorVariants.filter((c) => c.isActive !== false);
}

/** Aggregate listing fields from active color variants only. */
export function deriveFromVariants(colorVariants: ColorVariant[]) {
  const active = activeVariants(colorVariants);
  const colors = active.map((c) => c.color.trim()).filter(Boolean);
  const sizes = Array.from(
    new Set(
      active.flatMap((c) =>
        c.sizes.map((s) => s.size.trim()).filter(Boolean),
      ),
    ),
  );
  const priced = active.flatMap((c) => c.sizes).filter((s) => s.size.trim());
  const stock = priced.reduce((sum, s) => sum + Math.max(0, Number(s.stock) || 0), 0);
  const prices = priced.map((s) => Number(s.price) || 0).filter((p) => p > 0);
  const price = prices.length ? Math.min(...prices) : 0;
  const originals = priced
    .map((s) => Number(s.originalPrice) || Number(s.price) || 0)
    .filter((p) => p > 0);
  const originalPrice = originals.length ? Math.max(...originals) : price;

  return { colors, sizes, stock, price, originalPrice };
}

export function sanitizeColorVariants(raw: ColorVariant[]): ColorVariant[] {
  return raw
    .map((c) => ({
      id: c.id || newColorVariant().id,
      color: String(c.color || '').trim(),
      hex: String(c.hex || '#000000'),
      isActive: c.isActive !== false,
      images: Array.isArray(c.images)
        ? c.images.filter((u) => typeof u === 'string' && u.trim())
        : [],
      sizes: (c.sizes || [])
        .map((s) => ({
          size: String(s.size || '').trim(),
          price: Number(s.price) || 0,
          originalPrice: Number(s.originalPrice) || Number(s.price) || 0,
          purchasePrice: Number(s.purchasePrice) || 0,
          stock: Math.max(0, Number(s.stock) || 0),
        }))
        .filter((s) => s.size),
    }))
    .filter((c) => c.color && c.sizes.length > 0);
}
