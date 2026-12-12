import {relations} from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type {CartItem, OrderRecord, ProductOption} from '../types/store.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const userStates = pgTable('user_states', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, {onDelete: 'cascade'})
    .notNull()
    .unique(),
  wishlistIdsJson: jsonb('wishlist_ids_json').$type<string[]>().notNull().default([]),
  cartJson: jsonb('cart_json').$type<CartItem[]>().notNull().default([]),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const products = pgTable('products', {
  id: text('id').primaryKey(),
  sku: text('sku').notNull(),
  name: text('name').notNull(),
  brand: text('brand').notNull(),
  sellerName: text('seller_name'),
  category: text('category').notNull(),
  categoryLabel: text('category_label').notNull(),
  price: integer('price').notNull(),
  originalPrice: integer('original_price'),
  priceMax: integer('price_max'),
  discountPercent: integer('discount_percent'),
  rating: real('rating').notNull().default(5),
  reviewCount: integer('review_count').notNull().default(0),
  stockCount: integer('stock_count').notNull().default(0),
  imageSrc: text('image_src'),
  visualVariant: text('visual_variant'),
  isFlashSale: boolean('is_flash_sale').notNull().default(false),
  primeEligible: boolean('prime_eligible').notNull().default(true),
  deliveryType: text('delivery_type').notNull().default('paid'),
  stockStatus: text('stock_status').notNull().default('In Stock'),
  description: text('description').notNull().default(''),
  highlightsJson: jsonb('highlights_json').$type<string[]>().notNull().default([]),
  optionsJson: jsonb('options_json').$type<ProductOption[] | null>(),
  frequentlyBoughtWithJson: jsonb('frequently_bought_with_json').$type<string[] | null>(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const promoCodes = pgTable('promo_codes', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  description: text('description').notNull().default(''),
  discountType: text('discount_type').notNull().default('percentage'),
  discountValue: integer('discount_value').notNull(),
  minOrderAmount: integer('min_order_amount').notNull().default(0),
  maxDiscountAmount: integer('max_discount_amount'),
  usageLimit: integer('usage_limit'),
  usedCount: integer('used_count').notNull().default(0),
  expiresAt: text('expires_at'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

export const orders = pgTable('orders', {
  id: text('id').primaryKey(),
  userUid: text('user_uid'),
  createdAtLabel: text('created_at_label').notNull(),
  customerName: text('customer_name').notNull(),
  phone: text('phone').notNull(),
  address: text('address').notNull(),
  city: text('city').notNull(),
  deliveryArea: text('delivery_area').notNull(),
  paymentMethod: text('payment_method').notNull(),
  subtotal: integer('subtotal').notNull(),
  discount: integer('discount').notNull().default(0),
  promoCode: text('promo_code'),
  promoDiscount: integer('promo_discount'),
  deliveryFee: integer('delivery_fee').notNull().default(0),
  total: integer('total').notNull(),
  status: text('status').notNull().default('Confirmed'),
  itemsJson: jsonb('items_json').$type<OrderRecord['items']>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow(),
});

export const reviews = pgTable('reviews', {
  id: text('id').primaryKey(),
  productId: text('product_id').notNull(),
  userUid: text('user_uid'),
  author: text('author').notNull(),
  rating: integer('rating').notNull(),
  title: text('title').notNull(),
  comment: text('comment').notNull(),
  verifiedPurchase: boolean('verified_purchase').notNull().default(true),
  createdAtLabel: text('created_at_label').notNull(),
  adminReply: text('admin_reply'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const storeSettings = pgTable('store_settings', {
  id: integer('id').primaryKey(),
  shopName: text('shop_name').notNull(),
  shopTagline: text('shop_tagline').notNull(),
  insideDhakaFee: integer('inside_dhaka_fee').notNull().default(70),
  outsideDhakaFee: integer('outside_dhaka_fee').notNull().default(120),
  freeDeliveryThreshold: integer('free_delivery_threshold').notNull().default(2000),
  enableFreeDeliveryThreshold: boolean('enable_free_delivery_threshold').notNull().default(false),
  supportPhone: text('support_phone').notNull(),
  whatsappNumber: text('whatsapp_number').notNull(),
  facebookPixelId: text('facebook_pixel_id').notNull().default(''),
  facebookPixelEnabled: boolean('facebook_pixel_enabled').notNull().default(false),
  adminPassword: text('admin_password').notNull().default('admin123'),
});

export const usersRelations = relations(users, ({one}) => ({
  state: one(userStates, {
    fields: [users.id],
    references: [userStates.userId],
  }),
}));

export const userStatesRelations = relations(userStates, ({one}) => ({
  user: one(users, {
    fields: [userStates.userId],
    references: [users.id],
  }),
}));
