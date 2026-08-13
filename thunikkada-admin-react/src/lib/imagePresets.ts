/** Recommended sizes for storefront display (hints only — no forced crop). */

export type ImagePresetId =
  | 'product'
  | 'category'
  | 'categoryBanner'
  | 'hero'
  | 'promo'
  | 'announcement';

export interface ImagePreset {
  id: ImagePresetId;
  label: string;
  /** Suggested width / height ratio */
  aspect: number;
  width: number;
  height: number;
  hint: string;
}

export const IMAGE_PRESETS: Record<ImagePresetId, ImagePreset> = {
  product: {
    id: 'product',
    label: 'Product (4:5)',
    aspect: 4 / 5,
    width: 1200,
    height: 1500,
    hint: 'Recommended 4:5 (e.g. 1200 × 1500). Uploaded as-is, no crop.',
  },
  category: {
    id: 'category',
    label: 'Category card (1:1)',
    aspect: 1,
    width: 1000,
    height: 1000,
    hint: 'Recommended square (e.g. 1000 × 1000). Uploaded as-is, no crop.',
  },
  categoryBanner: {
    id: 'categoryBanner',
    label: 'Category page banner (16:9)',
    aspect: 16 / 9,
    width: 1920,
    height: 1080,
    hint: 'Recommended 16:9 (e.g. 1920 × 1080). Uploaded as-is, no crop.',
  },
  hero: {
    id: 'hero',
    label: 'Hero banner (16:9)',
    aspect: 16 / 9,
    width: 1920,
    height: 1080,
    hint: 'Recommended 16:9 (e.g. 1920 × 1080). Uploaded as-is, no crop.',
  },
  promo: {
    id: 'promo',
    label: 'Promo banner (2:1)',
    aspect: 2,
    width: 1600,
    height: 800,
    hint: 'Recommended 2:1 (e.g. 1600 × 800). Uploaded as-is, no crop.',
  },
  announcement: {
    id: 'announcement',
    label: 'Announcement (8:1)',
    aspect: 8,
    width: 1600,
    height: 200,
    hint: 'Recommended wide strip (e.g. 1600 × 200). Uploaded as-is, no crop.',
  },
};

export function bannerPreset(position: string): ImagePresetId {
  if (position === 'promo') return 'promo';
  if (position === 'announcement') return 'announcement';
  return 'hero';
}
