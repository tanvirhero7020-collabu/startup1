export type CategoryId =
  | 'all'
  | 'accessories'
  | 'beauty'
  | 'electronics'
  | 'fitness'
  | 'groceries'
  | 'health-care'
  | 'home-living'
  | 'kitchen-items'
  | 'mens-fashion'
  | 'mother-baby'
  | 'sports-item'
  | 'toys-products'
  | 'watches'
  | 'womens-fashion';

export type VisualVariant =
  | 'badminton'
  | 'dates'
  | 'loafers'
  | 'handbag'
  | 'dumbbells'
  | 'grocery'
  | 'supplement'
  | 'cabinet'
  | 'wall-connector'
  | 'cream-jar'
  | 'linen-shirt'
  | 'almonds'
  | 'kitchen'
  | 'mens-fashion'
  | 'mother-baby'
  | 'sports'
  | 'toys'
  | 'watch-gold'
  | 'womens-fashion';

export interface ProductOption {
  label: string;
  priceDelta: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  brand: string;
  sellerName?: string;
  category: Exclude<CategoryId, 'all'>;
  categoryLabel: string;
  price: number;
  originalPrice?: number;
  priceMax?: number;
  discountPercent?: number;
  rating: number;
  reviewCount: number;
  stockCount: number;
  imageSrc?: string;
  visualVariant?: VisualVariant;
  isFlashSale?: boolean;
  primeEligible?: boolean;
  deliveryType?: 'paid' | 'free';
  stockStatus: string;
  description: string;
  highlights: string[];
  options?: ProductOption[];
  frequentlyBoughtWith?: string[];
}

export interface CategoryInfo {
  id: Exclude<CategoryId, 'all'>;
  label: string;
  visualVariant: VisualVariant;
  imageSrc?: string;
  itemCount: number;
}

export interface CartItem {
  productId: string;
  optionLabel?: string;
  quantity: number;
}

export type PaymentMethod = 'cod' | 'prepay';
export type DeliveryArea = 'inside_dhaka' | 'outside_dhaka';
export type DiscountType = 'percentage' | 'fixed';

export interface PromoCode {
  id: string;
  code: string;
  description: string;
  discountType: DiscountType;
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount?: number;
  usageLimit?: number;
  usedCount: number;
  expiresAt?: string;
  isActive: boolean;
}

export type OrderStatus =
  | 'Confirmed'
  | 'Packing'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled';

export interface OrderRecord {
  id: string;
  createdAt: string;
  customerName: string;
  phone: string;
  address: string;
  city: string;
  deliveryArea: DeliveryArea;
  paymentMethod: PaymentMethod;
  subtotal: number;
  discount: number;
  promoCode?: string;
  promoDiscount?: number;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  items: {
    productId: string;
    name: string;
    optionLabel?: string;
    quantity: number;
    unitPrice: number;
  }[];
}

export interface ProductReview {
  id: string;
  productId: string;
  author: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
  adminReply?: string;
}

export interface SavedAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  address: string;
  city: string;
  deliveryArea: DeliveryArea;
  isDefault?: boolean;
}

export interface StoreSettings {
  shopName: string;
  shopTagline: string;
  insideDhakaFee: number;
  outsideDhakaFee: number;
  freeDeliveryThreshold: number;
  enableFreeDeliveryThreshold: boolean;
  supportPhone: string;
  whatsappNumber: string;
  facebookPixelId: string;
  facebookPixelEnabled: boolean;
  adminPassword?: string;
}

export interface UserSession {
  uid?: string;
  name: string;
  email: string;
  photoURL?: string;
}

