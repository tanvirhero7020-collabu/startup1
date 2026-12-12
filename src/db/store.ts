import {desc, eq, sql} from 'drizzle-orm';
import {
  DEFAULT_SETTINGS,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_PROMO_CODES,
  INITIAL_REVIEWS,
} from '../data/catalog.ts';
import type {
  CartItem,
  CategoryId,
  DeliveryArea,
  DiscountType,
  OrderRecord,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductReview,
  PromoCode,
  StoreSettings,
  VisualVariant,
} from '../types/store.ts';
import {db, isDatabaseAvailable, pool} from './index.ts';
import {
  orders,
  products,
  promoCodes,
  reviews,
  storeSettings,
  users,
  userStates,
} from './schema.ts';

function toProduct(row: typeof products.$inferSelect): Product {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    brand: row.brand,
    sellerName: row.sellerName ?? undefined,
    category: row.category as Exclude<CategoryId, 'all'>,
    categoryLabel: row.categoryLabel,
    price: row.price,
    originalPrice: row.originalPrice ?? undefined,
    priceMax: row.priceMax ?? undefined,
    discountPercent: row.discountPercent ?? undefined,
    rating: row.rating,
    reviewCount: row.reviewCount,
    stockCount: row.stockCount,
    imageSrc: row.imageSrc ?? undefined,
    visualVariant: (row.visualVariant as VisualVariant | null) ?? undefined,
    isFlashSale: row.isFlashSale,
    primeEligible: row.primeEligible,
    deliveryType: row.deliveryType === 'free' ? 'free' : 'paid',
    stockStatus: row.stockStatus,
    description: row.description,
    highlights: Array.isArray(row.highlightsJson) ? row.highlightsJson : [],
    options: Array.isArray(row.optionsJson) ? row.optionsJson : undefined,
    frequentlyBoughtWith: Array.isArray(row.frequentlyBoughtWithJson)
      ? row.frequentlyBoughtWithJson
      : undefined,
  };
}

function toPromoCode(row: typeof promoCodes.$inferSelect): PromoCode {
  return {
    id: row.id,
    code: row.code,
    description: row.description,
    discountType: row.discountType === 'fixed' ? 'fixed' : 'percentage',
    discountValue: row.discountValue,
    minOrderAmount: row.minOrderAmount,
    maxDiscountAmount: row.maxDiscountAmount ?? undefined,
    usageLimit: row.usageLimit ?? undefined,
    usedCount: row.usedCount,
    expiresAt: row.expiresAt ?? undefined,
    isActive: row.isActive,
  };
}

function toOrder(row: typeof orders.$inferSelect): OrderRecord {
  return {
    id: row.id,
    createdAt: row.createdAtLabel,
    customerName: row.customerName,
    phone: row.phone,
    address: row.address,
    city: row.city,
    deliveryArea: (row.deliveryArea === 'outside_dhaka'
      ? 'outside_dhaka'
      : 'inside_dhaka') as DeliveryArea,
    paymentMethod: (row.paymentMethod === 'prepay' ? 'prepay' : 'cod') as PaymentMethod,
    subtotal: row.subtotal,
    discount: row.discount,
    promoCode: row.promoCode ?? undefined,
    promoDiscount: row.promoDiscount ?? undefined,
    deliveryFee: row.deliveryFee,
    total: row.total,
    status: row.status as OrderStatus,
    items: Array.isArray(row.itemsJson) ? row.itemsJson : [],
  };
}

function toReview(row: typeof reviews.$inferSelect): ProductReview {
  return {
    id: row.id,
    productId: row.productId,
    author: row.author,
    rating: row.rating,
    title: row.title,
    comment: row.comment,
    verifiedPurchase: row.verifiedPurchase,
    createdAt: row.createdAtLabel,
    adminReply: row.adminReply ?? undefined,
  };
}

function toSettings(row: typeof storeSettings.$inferSelect): StoreSettings {
  return {
    shopName: row.shopName,
    shopTagline: row.shopTagline,
    insideDhakaFee: row.insideDhakaFee,
    outsideDhakaFee: row.outsideDhakaFee,
    freeDeliveryThreshold: row.freeDeliveryThreshold,
    enableFreeDeliveryThreshold: row.enableFreeDeliveryThreshold,
    supportPhone: row.supportPhone,
    whatsappNumber: row.whatsappNumber,
    facebookPixelId: row.facebookPixelId,
    facebookPixelEnabled: row.facebookPixelEnabled,
    adminPassword: row.adminPassword,
  };
}

let seedPromise: Promise<void> | null = null;

// MOCKED in-memory store used when PostgreSQL is not configured or unreachable
let memNextUserId = 1;
const memUsers = new Map<
  string,
  {id: number; uid: string; email: string; displayName: string | null; createdAt: Date}
>();
const memUserStates = new Map<number, {wishlistIds: string[]; cart: CartItem[]}>();
const memProducts: Product[] = INITIAL_PRODUCTS.map((p) => ({...p}));
const memPromoCodes: PromoCode[] = INITIAL_PROMO_CODES.map((c) => ({...c}));
const memReviews: ProductReview[] = INITIAL_REVIEWS.map((r) => ({...r}));
const memOrders: Array<OrderRecord & {userUid?: string | null}> = INITIAL_ORDERS.map((o) => ({
  ...o,
}));
let memSettings: StoreSettings = {...DEFAULT_SETTINGS};

async function ensureSchemaExists() {
  try {
    const check = await pool.query(`
      SELECT
        to_regclass('public.users') AS u,
        to_regclass('public.user_states') AS us,
        to_regclass('public.products') AS p,
        to_regclass('public.promo_codes') AS pc,
        to_regclass('public.orders') AS o,
        to_regclass('public.reviews') AS r,
        to_regclass('public.store_settings') AS s
    `);
    const row = check.rows[0] as Record<string, string | null> | undefined;
    if (row && row.u && row.us && row.p && row.pc && row.o && row.r && row.s) {
      return;
    }
  } catch {
    // Fall through to DDL attempt
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        uid TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL,
        display_name TEXT,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS user_states (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        wishlist_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        cart_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        sku TEXT NOT NULL,
        name TEXT NOT NULL,
        brand TEXT NOT NULL,
        seller_name TEXT,
        category TEXT NOT NULL,
        category_label TEXT NOT NULL,
        price INTEGER NOT NULL,
        original_price INTEGER,
        price_max INTEGER,
        discount_percent INTEGER,
        rating REAL NOT NULL DEFAULT 5,
        review_count INTEGER NOT NULL DEFAULT 0,
        stock_count INTEGER NOT NULL DEFAULT 0,
        image_src TEXT,
        visual_variant TEXT,
        is_flash_sale BOOLEAN NOT NULL DEFAULT FALSE,
        prime_eligible BOOLEAN NOT NULL DEFAULT TRUE,
        delivery_type TEXT NOT NULL DEFAULT 'paid',
        stock_status TEXT NOT NULL DEFAULT 'In Stock',
        description TEXT NOT NULL DEFAULT '',
        highlights_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        options_json JSONB,
        frequently_bought_with_json JSONB,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS promo_codes (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL DEFAULT '',
        discount_type TEXT NOT NULL DEFAULT 'percentage',
        discount_value INTEGER NOT NULL,
        min_order_amount INTEGER NOT NULL DEFAULT 0,
        max_discount_amount INTEGER,
        usage_limit INTEGER,
        used_count INTEGER NOT NULL DEFAULT 0,
        expires_at TEXT,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        user_uid TEXT,
        created_at_label TEXT NOT NULL,
        customer_name TEXT NOT NULL,
        phone TEXT NOT NULL,
        address TEXT NOT NULL,
        city TEXT NOT NULL,
        delivery_area TEXT NOT NULL,
        payment_method TEXT NOT NULL,
        subtotal INTEGER NOT NULL,
        discount INTEGER NOT NULL DEFAULT 0,
        promo_code TEXT,
        promo_discount INTEGER,
        delivery_fee INTEGER NOT NULL DEFAULT 0,
        total INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'Confirmed',
        items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS reviews (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        user_uid TEXT,
        author TEXT NOT NULL,
        rating INTEGER NOT NULL,
        title TEXT NOT NULL,
        comment TEXT NOT NULL,
        verified_purchase BOOLEAN NOT NULL DEFAULT TRUE,
        created_at_label TEXT NOT NULL,
        admin_reply TEXT,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS store_settings (
        id INTEGER PRIMARY KEY,
        shop_name TEXT NOT NULL,
        shop_tagline TEXT NOT NULL,
        inside_dhaka_fee INTEGER NOT NULL DEFAULT 70,
        outside_dhaka_fee INTEGER NOT NULL DEFAULT 120,
        free_delivery_threshold INTEGER NOT NULL DEFAULT 2000,
        enable_free_delivery_threshold BOOLEAN NOT NULL DEFAULT FALSE,
        support_phone TEXT NOT NULL,
        whatsapp_number TEXT NOT NULL,
        facebook_pixel_id TEXT NOT NULL DEFAULT '',
        facebook_pixel_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        admin_password TEXT NOT NULL DEFAULT 'admin123'
      );
    `);
  } catch (err) {
    const pgCode = (err as {code?: string})?.code;
    if (pgCode === '42501') {
      console.warn('Skipping auto-DDL (permission denied on schema public); assuming tables exist.');
      return;
    }
    throw err;
  }
}

async function ensureSeededInternal() {
  await ensureSchemaExists();
  const existingSettings = await db.select().from(storeSettings).where(eq(storeSettings.id, 1));
  if (existingSettings.length === 0) {
    await db
      .insert(storeSettings)
      .values({
        id: 1,
        shopName: DEFAULT_SETTINGS.shopName,
        shopTagline: DEFAULT_SETTINGS.shopTagline,
        insideDhakaFee: DEFAULT_SETTINGS.insideDhakaFee,
        outsideDhakaFee: DEFAULT_SETTINGS.outsideDhakaFee,
        freeDeliveryThreshold: DEFAULT_SETTINGS.freeDeliveryThreshold,
        enableFreeDeliveryThreshold: DEFAULT_SETTINGS.enableFreeDeliveryThreshold,
        supportPhone: DEFAULT_SETTINGS.supportPhone,
        whatsappNumber: DEFAULT_SETTINGS.whatsappNumber,
        facebookPixelId: DEFAULT_SETTINGS.facebookPixelId,
        facebookPixelEnabled: DEFAULT_SETTINGS.facebookPixelEnabled,
        adminPassword: DEFAULT_SETTINGS.adminPassword,
      })
      .onConflictDoNothing();
  }

  const existingProducts = await db.select({id: products.id}).from(products).limit(1);
  if (existingProducts.length === 0) {
    await db
      .insert(products)
      .values(
        INITIAL_PRODUCTS.map((p) => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          brand: p.brand,
          sellerName: p.sellerName ?? null,
          category: p.category,
          categoryLabel: p.categoryLabel,
          price: p.price,
          originalPrice: p.originalPrice ?? null,
          priceMax: p.priceMax ?? null,
          discountPercent: p.discountPercent ?? null,
          rating: p.rating,
          reviewCount: p.reviewCount,
          stockCount: p.stockCount,
          imageSrc: p.imageSrc ?? null,
          visualVariant: p.visualVariant ?? null,
          isFlashSale: Boolean(p.isFlashSale),
          primeEligible: p.primeEligible ?? true,
          deliveryType: p.deliveryType ?? 'paid',
          stockStatus: p.stockStatus,
          description: p.description,
          highlightsJson: p.highlights,
          optionsJson: p.options ?? null,
          frequentlyBoughtWithJson: p.frequentlyBoughtWith ?? null,
        })),
      )
      .onConflictDoNothing();
  }

  const existingPromos = await db.select({id: promoCodes.id}).from(promoCodes).limit(1);
  if (existingPromos.length === 0) {
    await db
      .insert(promoCodes)
      .values(
        INITIAL_PROMO_CODES.map((c) => ({
          id: c.id,
          code: c.code,
          description: c.description,
          discountType: c.discountType,
          discountValue: c.discountValue,
          minOrderAmount: c.minOrderAmount,
          maxDiscountAmount: c.maxDiscountAmount ?? null,
          usageLimit: c.usageLimit ?? null,
          usedCount: c.usedCount,
          expiresAt: c.expiresAt ?? null,
          isActive: c.isActive,
        })),
      )
      .onConflictDoNothing();
  }

  const existingReviews = await db.select({id: reviews.id}).from(reviews).limit(1);
  if (existingReviews.length === 0) {
    await db
      .insert(reviews)
      .values(
        INITIAL_REVIEWS.map((r) => ({
          id: r.id,
          productId: r.productId,
          author: r.author,
          rating: r.rating,
          title: r.title,
          comment: r.comment,
          verifiedPurchase: r.verifiedPurchase,
          createdAtLabel: r.createdAt,
          adminReply: r.adminReply ?? null,
        })),
      )
      .onConflictDoNothing();
  }

  const existingOrders = await db.select({id: orders.id}).from(orders).limit(1);
  if (existingOrders.length === 0) {
    await db
      .insert(orders)
      .values(
        INITIAL_ORDERS.map((o) => ({
          id: o.id,
          createdAtLabel: o.createdAt,
          customerName: o.customerName,
          phone: o.phone,
          address: o.address,
          city: o.city,
          deliveryArea: o.deliveryArea,
          paymentMethod: o.paymentMethod,
          subtotal: o.subtotal,
          discount: o.discount,
          promoCode: o.promoCode ?? null,
          promoDiscount: o.promoDiscount ?? null,
          deliveryFee: o.deliveryFee,
          total: o.total,
          status: o.status,
          itemsJson: o.items,
        })),
      )
      .onConflictDoNothing();
  }
}

export async function ensureSeeded() {
  if (!(await isDatabaseAvailable())) {
    return;
  }
  if (!seedPromise) {
    seedPromise = ensureSeededInternal().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  if (!(await isDatabaseAvailable())) {
    const existing = memUsers.get(uid);
    if (existing) {
      existing.email = email;
      existing.displayName = displayName ?? null;
      return existing;
    }
    const created = {
      id: memNextUserId++,
      uid,
      email,
      displayName: displayName ?? null,
      createdAt: new Date(),
    };
    memUsers.set(uid, created);
    return created;
  }
  try {
    const result = await db
      .insert(users)
      .values({uid, email, displayName: displayName ?? null})
      .onConflictDoUpdate({
        target: users.uid,
        set: {email, displayName: displayName ?? null},
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function getUserState(uid: string): Promise<{wishlistIds: string[]; cart: CartItem[]}> {
  if (!(await isDatabaseAvailable())) {
    const user = memUsers.get(uid);
    if (!user) return {wishlistIds: [], cart: []};
    return memUserStates.get(user.id) ?? {wishlistIds: [], cart: []};
  }
  try {
    const rows = await db
      .select({
        wishlistIdsJson: userStates.wishlistIdsJson,
        cartJson: userStates.cartJson,
      })
      .from(userStates)
      .innerJoin(users, eq(userStates.userId, users.id))
      .where(eq(users.uid, uid));

    if (rows.length === 0) {
      return {wishlistIds: [], cart: []};
    }
    return {
      wishlistIds: Array.isArray(rows[0].wishlistIdsJson) ? rows[0].wishlistIdsJson : [],
      cart: Array.isArray(rows[0].cartJson) ? rows[0].cartJson : [],
    };
  } catch (error) {
    console.error('Database user state read failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function upsertUserState(
  userId: number,
  wishlistIds: string[],
  cart: CartItem[],
) {
  if (!(await isDatabaseAvailable())) {
    memUserStates.set(userId, {wishlistIds, cart});
    return;
  }
  try {
    await db
      .insert(userStates)
      .values({
        userId,
        wishlistIdsJson: wishlistIds,
        cartJson: cart,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: userStates.userId,
        set: {
          wishlistIdsJson: wishlistIds,
          cartJson: cart,
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    console.error('Database user state upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function getStorefrontBundle() {
  if (!(await isDatabaseAvailable())) {
    const {adminPassword: _hidden, ...publicSettings} = memSettings;
    return {
      products: [...memProducts],
      reviews: [...memReviews],
      settings: publicSettings,
    };
  }
  try {
    await ensureSeeded();
    const [productRows, reviewRows, settingsRows] = await Promise.all([
      db.select().from(products).orderBy(desc(products.createdAt)),
      db.select().from(reviews).orderBy(desc(reviews.createdAt)),
      db.select().from(storeSettings).where(eq(storeSettings.id, 1)),
    ]);

    const fullSettings = settingsRows[0] ? toSettings(settingsRows[0]) : DEFAULT_SETTINGS;
    const {adminPassword: _hidden, ...publicSettings} = fullSettings;

    return {
      products: productRows.map(toProduct),
      reviews: reviewRows.map(toReview),
      settings: publicSettings,
    };
  } catch (error) {
    console.error('Database storefront fetch failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function getAdminPromoCodes(): Promise<PromoCode[]> {
  if (!(await isDatabaseAvailable())) {
    return [...memPromoCodes];
  }
  try {
    await ensureSeeded();
    const promoRows = await db.select().from(promoCodes).orderBy(desc(promoCodes.createdAt));
    return promoRows.map(toPromoCode);
  } catch (error) {
    console.error('Database admin promo fetch failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function findPromoCodeByCode(code: string): Promise<PromoCode | null> {
  if (!(await isDatabaseAvailable())) {
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) return null;
    return memPromoCodes.find((p) => p.code.toUpperCase() === cleaned) ?? null;
  }
  try {
    await ensureSeeded();
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) return null;
    const rows = await db
      .select()
      .from(promoCodes)
      .where(sql`UPPER(${promoCodes.code}) = UPPER(${cleaned})`)
      .limit(1);
    return rows[0] ? toPromoCode(rows[0]) : null;
  } catch (error) {
    console.error('Database promo lookup failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function getPublicSettings(): Promise<Omit<StoreSettings, 'adminPassword'>> {
  if (!(await isDatabaseAvailable())) {
    const {adminPassword: _hidden, ...publicSettings} = memSettings;
    return publicSettings;
  }
  try {
    await ensureSeeded();
    const rows = await db.select().from(storeSettings).where(eq(storeSettings.id, 1));
    const full = rows[0] ? toSettings(rows[0]) : DEFAULT_SETTINGS;
    const {adminPassword: _hidden, ...publicSettings} = full;
    return publicSettings;
  } catch {
    const {adminPassword: _hidden, ...publicSettings} = DEFAULT_SETTINGS;
    return publicSettings;
  }
}

export async function verifyAdminPassword(candidate: string): Promise<boolean> {
  if (!(await isDatabaseAvailable())) {
    return candidate === memSettings.adminPassword;
  }
  try {
    await ensureSeeded();
    const rows = await db.select().from(storeSettings).where(eq(storeSettings.id, 1));
    const currentPw = rows[0]?.adminPassword ?? DEFAULT_SETTINGS.adminPassword;
    return candidate === currentPw;
  } catch (error) {
    console.error('Database admin verification failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function getAdminOrders() {
  if (!(await isDatabaseAvailable())) {
    return memOrders.map(({userUid: _uid, ...order}) => order);
  }
  try {
    await ensureSeeded();
    const rows = await db.select().from(orders).orderBy(desc(orders.createdAt));
    return rows.map(toOrder);
  } catch (error) {
    console.error('Database admin orders fetch failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function getOrdersForUser(uid: string) {
  if (!(await isDatabaseAvailable())) {
    return memOrders.filter((o) => o.userUid === uid).map(({userUid: _uid, ...order}) => order);
  }
  try {
    const rows = await db
      .select()
      .from(orders)
      .where(eq(orders.userUid, uid))
      .orderBy(desc(orders.createdAt));
    return rows.map(toOrder);
  } catch (error) {
    console.error('Database user orders fetch failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function getOrderById(orderId: string): Promise<OrderRecord | null> {
  if (!(await isDatabaseAvailable())) {
    const cleaned = orderId.trim().toUpperCase();
    const match = memOrders.find((o) => o.id.toUpperCase() === cleaned);
    if (!match) return null;
    const {userUid: _uid, ...order} = match;
    return order;
  }
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(orders)
      .where(sql`UPPER(${orders.id}) = UPPER(${orderId.trim()})`);
    return rows[0] ? toOrder(rows[0]) : null;
  } catch (error) {
    console.error('Database order lookup failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function createOrderInDb(order: OrderRecord, userUid?: string): Promise<OrderRecord> {
  if (!(await isDatabaseAvailable())) {
    const safeId =
      typeof order.id === 'string' && order.id.trim()
        ? order.id.trim()
        : `ST-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 90)}`;
    const existing = memOrders.find((o) => o.id === safeId);
    if (existing) {
      const {userUid: _uid, ...rest} = existing;
      return rest;
    }
    const safeItems = Array.isArray(order.items) ? order.items : [];
    const created: OrderRecord = {
      id: safeId,
      createdAt: order.createdAt || new Date().toLocaleString(),
      customerName: String(order.customerName || 'Customer').trim(),
      phone: String(order.phone || '').trim(),
      address: String(order.address || '').trim(),
      city: String(order.city || 'Dhaka').trim(),
      deliveryArea: order.deliveryArea === 'outside_dhaka' ? 'outside_dhaka' : 'inside_dhaka',
      paymentMethod: order.paymentMethod === 'prepay' ? 'prepay' : 'cod',
      subtotal: Math.round(Number(order.subtotal) || 0),
      discount: Math.round(Number(order.discount) || 0),
      promoCode: order.promoCode ? String(order.promoCode).trim() : undefined,
      promoDiscount:
        order.promoDiscount !== undefined && order.promoDiscount !== null
          ? Math.round(Number(order.promoDiscount) || 0)
          : undefined,
      deliveryFee: Math.round(Number(order.deliveryFee) || 0),
      total: Math.round(Number(order.total) || 0),
      status: order.status || 'Confirmed',
      items: safeItems,
    };
    memOrders.unshift({...created, userUid: userUid ?? null});
    for (const item of safeItems) {
      const prod = memProducts.find((p) => p.id === item.productId);
      if (prod) {
        const nextStock = Math.max(0, prod.stockCount - item.quantity);
        prod.stockCount = nextStock;
        prod.stockStatus = nextStock > 10 ? 'In Stock' : nextStock > 0 ? 'Low Stock' : 'Out of Stock';
      }
    }
    if (order.promoCode) {
      const promo = memPromoCodes.find(
        (c) => c.code.toUpperCase() === order.promoCode!.toUpperCase(),
      );
      if (promo) promo.usedCount += 1;
    }
    return created;
  }
  try {
    await ensureSeeded();
    const safeId =
      typeof order.id === 'string' && order.id.trim()
        ? order.id.trim()
        : `ST-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 90)}`;
    const safeItems = Array.isArray(order.items) ? order.items : [];
    const values = {
      id: safeId,
      userUid: userUid ?? null,
      createdAtLabel: order.createdAt || new Date().toLocaleString(),
      customerName: String(order.customerName || 'Customer').trim(),
      phone: String(order.phone || '').trim(),
      address: String(order.address || '').trim(),
      city: String(order.city || 'Dhaka').trim(),
      deliveryArea: order.deliveryArea === 'outside_dhaka' ? 'outside_dhaka' : 'inside_dhaka',
      paymentMethod: order.paymentMethod === 'prepay' ? 'prepay' : 'cod',
      subtotal: Math.round(Number(order.subtotal) || 0),
      discount: Math.round(Number(order.discount) || 0),
      promoCode: order.promoCode ? String(order.promoCode).trim() : null,
      promoDiscount:
        order.promoDiscount !== undefined && order.promoDiscount !== null
          ? Math.round(Number(order.promoDiscount) || 0)
          : null,
      deliveryFee: Math.round(Number(order.deliveryFee) || 0),
      total: Math.round(Number(order.total) || 0),
      status: order.status || 'Confirmed',
      itemsJson: safeItems,
    };

    const existingSameId = await db.select().from(orders).where(eq(orders.id, safeId)).limit(1);
    if (existingSameId[0]) {
      return toOrder(existingSameId[0]);
    }

    const [inserted] = await db
      .insert(orders)
      .values(values)
      .onConflictDoNothing()
      .returning();

    if (!inserted) {
      const retry = await db.select().from(orders).where(eq(orders.id, safeId)).limit(1);
      if (retry[0]) return toOrder(retry[0]);
      const fallbackId = `${safeId}-${Math.floor(10 + Math.random() * 90)}`;
      const [retried] = await db
        .insert(orders)
        .values({...values, id: fallbackId})
        .returning();
      return toOrder(retried);
    }

    for (const item of safeItems) {
      const existing = await db.select().from(products).where(eq(products.id, item.productId));
      if (existing[0]) {
        const nextStock = Math.max(0, existing[0].stockCount - item.quantity);
        await db
          .update(products)
          .set({
            stockCount: nextStock,
            stockStatus:
              nextStock > 10 ? 'In Stock' : nextStock > 0 ? 'Low Stock' : 'Out of Stock',
          })
          .where(eq(products.id, item.productId));
      }
    }

    if (order.promoCode) {
      await db
        .update(promoCodes)
        .set({usedCount: sql`${promoCodes.usedCount} + 1`})
        .where(sql`UPPER(${promoCodes.code}) = UPPER(${order.promoCode})`);
    }

    return toOrder(inserted);
  } catch (error) {
    console.error('Database order creation failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function createProductInDb(product: Product): Promise<Product> {
  if (!(await isDatabaseAvailable())) {
    const created = {...product};
    memProducts.unshift(created);
    return created;
  }
  try {
    const [inserted] = await db
      .insert(products)
      .values({
        id: product.id,
        sku: product.sku,
        name: product.name,
        brand: product.brand,
        sellerName: product.sellerName ?? null,
        category: product.category,
        categoryLabel: product.categoryLabel,
        price: product.price,
        originalPrice: product.originalPrice ?? null,
        priceMax: product.priceMax ?? null,
        discountPercent: product.discountPercent ?? null,
        rating: product.rating,
        reviewCount: product.reviewCount,
        stockCount: product.stockCount,
        imageSrc: product.imageSrc ?? null,
        visualVariant: product.visualVariant ?? null,
        isFlashSale: Boolean(product.isFlashSale),
        primeEligible: product.primeEligible ?? true,
        deliveryType: product.deliveryType ?? 'paid',
        stockStatus: product.stockStatus,
        description: product.description,
        highlightsJson: product.highlights,
        optionsJson: product.options ?? null,
        frequentlyBoughtWithJson: product.frequentlyBoughtWith ?? null,
      })
      .returning();
    return toProduct(inserted);
  } catch (error) {
    console.error('Database product insert failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function updateProductInDb(product: Product): Promise<Product | null> {
  if (!(await isDatabaseAvailable())) {
    const idx = memProducts.findIndex((p) => p.id === product.id);
    if (idx < 0) return null;
    memProducts[idx] = {...memProducts[idx], ...product};
    return memProducts[idx];
  }
  try {
    const [updated] = await db
      .update(products)
      .set({
        price: product.price,
        originalPrice: product.originalPrice ?? null,
        discountPercent: product.discountPercent ?? null,
        stockCount: product.stockCount,
        stockStatus: product.stockStatus,
        isFlashSale: Boolean(product.isFlashSale),
        deliveryType: product.deliveryType ?? 'paid',
      })
      .where(eq(products.id, product.id))
      .returning();
    return updated ? toProduct(updated) : null;
  } catch (error) {
    console.error('Database product update failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function deleteProductInDb(productId: string) {
  if (!(await isDatabaseAvailable())) {
    const idx = memProducts.findIndex((p) => p.id === productId);
    if (idx >= 0) memProducts.splice(idx, 1);
    return;
  }
  try {
    await db.delete(products).where(eq(products.id, productId));
  } catch (error) {
    console.error('Database product delete failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function updateOrderStatusInDb(orderId: string, status: OrderStatus) {
  if (!(await isDatabaseAvailable())) {
    const target = memOrders.find((o) => o.id === orderId);
    if (!target) return null;
    target.status = status;
    const {userUid: _uid, ...order} = target;
    return order;
  }
  try {
    const [updated] = await db
      .update(orders)
      .set({status})
      .where(eq(orders.id, orderId))
      .returning();
    return updated ? toOrder(updated) : null;
  } catch (error) {
    console.error('Database order status update failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function createReviewInDb(
  review: ProductReview,
  userUid?: string,
): Promise<ProductReview> {
  if (!(await isDatabaseAvailable())) {
    const created = {...review};
    memReviews.unshift(created);
    return created;
  }
  try {
    const [inserted] = await db
      .insert(reviews)
      .values({
        id: review.id,
        productId: review.productId,
        userUid: userUid ?? null,
        author: review.author,
        rating: review.rating,
        title: review.title,
        comment: review.comment,
        verifiedPurchase: review.verifiedPurchase,
        createdAtLabel: review.createdAt,
        adminReply: review.adminReply ?? null,
      })
      .returning();
    return toReview(inserted);
  } catch (error) {
    console.error('Database review insert failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function replyToReviewInDb(reviewId: string, reply: string) {
  if (!(await isDatabaseAvailable())) {
    const target = memReviews.find((r) => r.id === reviewId);
    if (!target) return null;
    target.adminReply = reply;
    return target;
  }
  try {
    const [updated] = await db
      .update(reviews)
      .set({adminReply: reply})
      .where(eq(reviews.id, reviewId))
      .returning();
    return updated ? toReview(updated) : null;
  } catch (error) {
    console.error('Database review reply failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function createPromoCodeInDb(promo: PromoCode): Promise<PromoCode> {
  if (!(await isDatabaseAvailable())) {
    const created = {...promo, code: promo.code.toUpperCase()};
    memPromoCodes.unshift(created);
    return created;
  }
  try {
    const [inserted] = await db
      .insert(promoCodes)
      .values({
        id: promo.id,
        code: promo.code.toUpperCase(),
        description: promo.description,
        discountType: promo.discountType as DiscountType,
        discountValue: promo.discountValue,
        minOrderAmount: promo.minOrderAmount,
        maxDiscountAmount: promo.maxDiscountAmount ?? null,
        usageLimit: promo.usageLimit ?? null,
        usedCount: promo.usedCount,
        expiresAt: promo.expiresAt ?? null,
        isActive: promo.isActive,
      })
      .returning();
    return toPromoCode(inserted);
  } catch (error) {
    console.error('Database promo code create failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function togglePromoCodeInDb(promoId: string): Promise<PromoCode | null> {
  if (!(await isDatabaseAvailable())) {
    const target = memPromoCodes.find((p) => p.id === promoId);
    if (!target) return null;
    target.isActive = !target.isActive;
    return target;
  }
  try {
    const rows = await db.select().from(promoCodes).where(eq(promoCodes.id, promoId));
    if (!rows[0]) return null;
    const [updated] = await db
      .update(promoCodes)
      .set({isActive: !rows[0].isActive})
      .where(eq(promoCodes.id, promoId))
      .returning();
    return updated ? toPromoCode(updated) : null;
  } catch (error) {
    console.error('Database promo code toggle failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function deletePromoCodeInDb(promoId: string) {
  if (!(await isDatabaseAvailable())) {
    const idx = memPromoCodes.findIndex((p) => p.id === promoId);
    if (idx >= 0) memPromoCodes.splice(idx, 1);
    return;
  }
  try {
    await db.delete(promoCodes).where(eq(promoCodes.id, promoId));
  } catch (error) {
    console.error('Database promo code delete failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}

export async function updateStoreSettingsInDb(
  patch: Partial<StoreSettings>,
): Promise<Omit<StoreSettings, 'adminPassword'>> {
  if (!(await isDatabaseAvailable())) {
    memSettings = {
      ...memSettings,
      ...patch,
      shopName: patch.shopName?.trim() || memSettings.shopName,
    };
    const {adminPassword: _hidden, ...publicSettings} = memSettings;
    return publicSettings;
  }
  try {
    await ensureSeeded();
    const existing = await db.select().from(storeSettings).where(eq(storeSettings.id, 1));
    const current = existing[0] ? toSettings(existing[0]) : DEFAULT_SETTINGS;
    const next: StoreSettings = {
      ...current,
      ...patch,
      shopName: patch.shopName?.trim() || current.shopName,
    };

    const [updated] = await db
      .update(storeSettings)
      .set({
        shopName: next.shopName,
        shopTagline: next.shopTagline,
        insideDhakaFee: next.insideDhakaFee,
        outsideDhakaFee: next.outsideDhakaFee,
        freeDeliveryThreshold: next.freeDeliveryThreshold,
        enableFreeDeliveryThreshold: next.enableFreeDeliveryThreshold,
        supportPhone: next.supportPhone,
        whatsappNumber: next.whatsappNumber,
        facebookPixelId: next.facebookPixelId,
        facebookPixelEnabled: next.facebookPixelEnabled,
        adminPassword: next.adminPassword,
      })
      .where(eq(storeSettings.id, 1))
      .returning();

    const {adminPassword: _hidden, ...publicSettings} = toSettings(updated);
    return publicSettings;
  } catch (error) {
    console.error('Database settings update failed:', error);
    throw new Error('Database query failed. Please try again later.', {cause: error});
  }
}
