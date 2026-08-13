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

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** Lowest size price (derived for listings) */
  price: number;
  originalPrice: number;
  categoryId: string;
  categoryName: string;
  images: string[];
  /** Total stock across all size variants (derived) */
  stock: number;
  /** Flat lists derived from colorVariants for filters / legacy */
  sizes: string[];
  colors: string[];
  colorVariants: ColorVariant[];
  tags: string[];
  isFeatured: boolean;
  isActive: boolean;
  rating: number;
  reviewCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  /** Square card image (homepage strip) */
  image: string;
  /** Wide banner for category detail page */
  bannerImage: string;
  productCount: number;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CartItem {
  id?: string;
  productId: string;
  name: string;
  image: string;
  price: number;
  originalPrice?: number;
  quantity: number;
  size: string;
  color: string;
}

export interface PriceSummary {
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  couponCode?: string;
  couponDiscount?: number;
  bundleDiscount?: number;
}

export interface CustomerDetails {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  landmark: string;
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'returned';

export type ReplacementStatus =
  | 'none'
  | 'requested'
  | 'approved'
  | 'picked_up'
  | 'shipped'
  | 'completed'
  | 'rejected';

export interface OrderNote {
  id: string;
  text: string;
  author: string;
  createdAt: Date;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  items: CartItem[];
  priceSummary: PriceSummary;
  customer: CustomerDetails;
  status: OrderStatus;
  paymentMethod: string;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  trackingNumber: string;
  trackingUrl: string;
  notes: OrderNote[];
  deliveredAt?: string;
  replacementStatus?: ReplacementStatus;
  replacementReason?: string;
  replacementRequestedAt?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface StoredCartLine {
  productId: string;
  quantity: number;
  size?: string;
  color?: string;
  unitPrice?: number;
}

export interface AppUser {
  id: string;
  email: string;
  displayName: string;
  name?: string;
  photoURL: string;
  phone: string;
  phoneNumber?: string;
  addresses?: Array<{
    id?: string;
    street?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    landmark?: string;
    isDefault?: boolean;
  }>;
  role: 'customer' | 'admin' | 'superadmin';
  wishlistIds: string[];
  cartItems: StoredCartLine[];
  couponCode?: string;
  orderCount: number;
  totalSpent: number;
  isBlocked: boolean;
  createdAt: Date | string;
  lastLoginAt: Date | string;
  updatedAt?: Date | string;
}

export type BannerPosition = 'hero' | 'promo' | 'announcement';

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  link: string;
  position: BannerPosition;
  bgColor: string;
  textColor: string;
  startDate: Date | null;
  endDate: Date | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type CouponType = 'percentage' | 'percent' | 'fixed';

export interface Coupon {
  id: string;
  code: string;
  label: string;
  type: CouponType;
  value: number;
  minSubtotal: number;
  maxDiscount: number;
  maxUses: number;
  usedCount: number;
  expiresAt: Date | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type ReviewSource = 'manual' | 'customer';

export interface Review {
  id: string;
  productId: string;
  /** Denormalized so the list/table doesn't need a join. */
  productName: string;
  /** Firebase Auth uid of the customer; empty for admin-authored reviews. */
  userId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  images: string[];
  source: ReviewSource;
  isApproved: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface SiteSettings {
  siteName: string;
  tagline: string;
  description: string;
  email: string;
  phone: string;
  whatsappNumber: string;
  address: string;
  socialLinks: {
    instagram: string;
    facebook: string;
    twitter: string;
    youtube: string;
  };
  shippingCharge: number;
  freeShippingAbove: number;
  taxRate: number;
  currency: string;
  maintenanceMode: boolean;
  announcementBar: string;
  /** Bundle offers: Buy N items at a specific price for a discounted total */
  bundleOffers: {
    enabled: boolean;
    eligiblePrice: number;
    count: number;
    price: number;
    image: string;
    eyebrow?: string;
    title?: string;
    subtitle?: string;
  }[];
}

export interface DashboardStats {
  totalOrders: number;
  totalRevenue: number;
  totalProducts: number;
  totalUsers: number;
  ordersToday: number;
  revenueToday: number;
  pendingOrders: number;
  lowStockProducts: number;
}

export interface Column<T> {
  key: string;
  label: string;
  sortable?: boolean;
  render?: (item: T) => unknown;
  width?: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
  duration?: number;
}
