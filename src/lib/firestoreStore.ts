import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  CartItem,
  OrderRecord,
  OrderStatus,
  Product,
  ProductReview,
  PromoCode,
  StoreSettings,
} from '../types/store';
import {auth, db} from './firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `doc-${Date.now()}`;
}

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function syncUserProfileAndLoadState(
  uid: string,
  email: string,
  displayName: string,
): Promise<{wishlistIds: string[]; cart: CartItem[]}> {
  const safeUid = sanitizeDocId(uid);
  const safeName = (displayName.trim() || 'Shopper').slice(0, 120);
  const profilePath = `users/${safeUid}`;
  try {
    const profileRef = doc(db, 'users', safeUid);
    const existingProfile = await getDoc(profileRef);
    if (!existingProfile.exists()) {
      await setDoc(profileRef, {
        uid: safeUid,
        displayName: safeName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(profileRef, {
        displayName: safeName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }

  const statePath = `users/${safeUid}/private/state`;
  try {
    const stateRef = doc(db, 'users', safeUid, 'private', 'state');
    const snap = await getDoc(stateRef);
    if (!snap.exists()) {
      return {wishlistIds: [], cart: []};
    }
    const data = snap.data();
    return {
      wishlistIds: Array.isArray(data.wishlistIds)
        ? data.wishlistIds.filter((id): id is string => typeof id === 'string')
        : [],
      cart: Array.isArray(data.cart) ? (data.cart as CartItem[]) : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, statePath);
  }
}

export async function saveUserPrivateStateToFirestore(
  uid: string,
  email: string,
  wishlistIds: string[],
  cart: CartItem[],
): Promise<void> {
  const safeUid = sanitizeDocId(uid);
  const statePath = `users/${safeUid}/private/state`;
  try {
    const stateRef = doc(db, 'users', safeUid, 'private', 'state');
    const safeWishlist = wishlistIds
      .filter((id) => typeof id === 'string' && id.length > 0)
      .slice(0, 50);
    const safeCart = cart.slice(0, 50).map((item) => ({
      productId: String(item.productId),
      ...(item.optionLabel ? {optionLabel: String(item.optionLabel)} : {}),
      quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
    }));
    await setDoc(stateRef, {
      uid: safeUid,
      email: email.slice(0, 254),
      wishlistIds: safeWishlist,
      cart: safeCart,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, statePath);
  }
}

function mapFirestoreOrderDoc(
  docId: string,
  data: Record<string, unknown>,
): {order: OrderRecord; createdAtMs: number} {
  const ts = data.createdAt as {toMillis?: () => number} | undefined;
  const createdAtMs = typeof ts?.toMillis === 'function' ? ts.toMillis() : 0;
  return {
    createdAtMs,
    order: {
      id: String(data.id ?? docId),
      createdAt: String(data.createdAtLabel ?? ''),
      customerName: String(data.customerName ?? ''),
      phone: String(data.phone ?? ''),
      address: String(data.address ?? ''),
      city: String(data.city ?? 'Dhaka'),
      deliveryArea:
        data.deliveryArea === 'outside_dhaka' ? 'outside_dhaka' : 'inside_dhaka',
      paymentMethod: data.paymentMethod === 'prepay' ? 'prepay' : 'cod',
      subtotal: Number(data.subtotal) || 0,
      discount: Number(data.discount) || 0,
      ...(typeof data.promoCode === 'string' ? {promoCode: data.promoCode} : {}),
      ...(typeof data.promoDiscount === 'number'
        ? {promoDiscount: data.promoDiscount}
        : {}),
      deliveryFee: Number(data.deliveryFee) || 0,
      total: Number(data.total) || 0,
      status: (data.status as OrderStatus) ?? 'Confirmed',
      items: Array.isArray(data.items) ? (data.items as OrderRecord['items']) : [],
    },
  };
}

export async function loadUserOrdersFromFirestore(uid: string): Promise<OrderRecord[]> {
  const safeUid = sanitizeDocId(uid);
  const ordersPath = 'orders';
  try {
    const q = query(
      collection(db, 'orders'),
      where('userUid', '==', safeUid),
      limit(50),
    );
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((d) => mapFirestoreOrderDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .map((entry) => entry.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ordersPath);
  }
}

export async function saveOrderToFirestore(
  order: OrderRecord,
  explicitUid?: string | null,
): Promise<void> {
  try {
    await auth.authStateReady();
  } catch {}
  const currentUser = auth.currentUser;
  const safeOrderId = sanitizeDocId(order.id);
  const safeUid =
    currentUser && currentUser.emailVerified
      ? sanitizeDocId(explicitUid || currentUser.uid)
      : 'guest';
  const orderPath = `orders/${safeOrderId}`;

  const cleanName = (order.customerName || 'Customer').trim().slice(0, 120) || 'Customer';
  const rawPhone = (order.phone || '').trim().slice(0, 32);
  const cleanPhone = rawPhone.length >= 6 ? rawPhone : (rawPhone + '000000').slice(0, 11);
  const rawAddr = (order.address || '').trim().slice(0, 400);
  const cleanAddr = rawAddr.length >= 3 ? rawAddr : `${rawAddr || 'Delivery'} Address`;
  const cleanCity = (order.city || 'Dhaka').trim().slice(0, 80) || 'Dhaka';

  try {
    const orderRef = doc(db, 'orders', safeOrderId);
    await setDoc(orderRef, {
      id: safeOrderId,
      userUid: safeUid,
      createdAtLabel: (order.createdAt || new Date().toLocaleString()).slice(0, 64),
      customerName: cleanName,
      phone: cleanPhone,
      address: cleanAddr,
      city: cleanCity,
      deliveryArea: order.deliveryArea === 'outside_dhaka' ? 'outside_dhaka' : 'inside_dhaka',
      paymentMethod: order.paymentMethod === 'prepay' ? 'prepay' : 'cod',
      subtotal: Math.max(0, Math.round(Number(order.subtotal) || 0)),
      discount: Math.max(0, Math.round(Number(order.discount) || 0)),
      ...(order.promoCode ? {promoCode: order.promoCode.trim().slice(0, 32)} : {}),
      ...(typeof order.promoDiscount === 'number'
        ? {promoDiscount: Math.max(0, Math.round(order.promoDiscount))}
        : {}),
      deliveryFee: Math.max(0, Math.round(Number(order.deliveryFee) || 0)),
      total: Math.max(0, Math.round(Number(order.total) || 0)),
      status: 'Confirmed',
      items: (Array.isArray(order.items) ? order.items : []).slice(0, 50).map((item) => ({
        productId: String(item.productId),
        name: String(item.name),
        ...(item.optionLabel ? {optionLabel: String(item.optionLabel)} : {}),
        quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
        unitPrice: Math.max(0, Math.round(Number(item.unitPrice) || 0)),
      })),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, orderPath);
  }
}

export async function saveReviewToFirestore(
  review: ProductReview,
  uid: string,
): Promise<void> {
  const safeReviewId = sanitizeDocId(review.id);
  const safeProductId = sanitizeDocId(review.productId);
  const safeUid = sanitizeDocId(uid);
  const reviewPath = `reviews/${safeReviewId}`;
  try {
    await setDoc(doc(db, 'reviews', safeReviewId), {
      id: safeReviewId,
      productId: safeProductId,
      userUid: safeUid,
      author: (review.author || 'Verified Shopper').trim().slice(0, 100),
      rating: Math.min(5, Math.max(1, Math.round(Number(review.rating) || 5))),
      title: (review.title || 'Customer Review').trim().slice(0, 160),
      comment: (review.comment || '').trim().slice(0, 2000),
      verifiedPurchase: Boolean(review.verifiedPurchase),
      createdAtLabel: (review.createdAt || 'Just now').slice(0, 64),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, reviewPath);
  }
}

export async function loadProductsFromFirestore(): Promise<Product[]> {
  const path = 'products';
  try {
    const snapshot = await getDocs(query(collection(db, 'products'), limit(100)));
    return snapshot.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        sku: String(data.sku ?? ''),
        name: String(data.name ?? ''),
        brand: String(data.brand ?? ''),
        ...(typeof data.sellerName === 'string' ? {sellerName: data.sellerName} : {}),
        category: data.category as Product['category'],
        categoryLabel: String(data.categoryLabel ?? ''),
        price: Number(data.price) || 0,
        ...(typeof data.originalPrice === 'number'
          ? {originalPrice: data.originalPrice}
          : {}),
        ...(typeof data.priceMax === 'number' ? {priceMax: data.priceMax} : {}),
        ...(typeof data.discountPercent === 'number'
          ? {discountPercent: data.discountPercent}
          : {}),
        rating: Number(data.rating) || 5,
        reviewCount: Number(data.reviewCount) || 0,
        stockCount: Number(data.stockCount) || 0,
        ...(typeof data.imageSrc === 'string' ? {imageSrc: data.imageSrc} : {}),
        ...(typeof data.visualVariant === 'string'
          ? {visualVariant: data.visualVariant as Product['visualVariant']}
          : {}),
        ...(typeof data.isFlashSale === 'boolean' ? {isFlashSale: data.isFlashSale} : {}),
        ...(typeof data.primeEligible === 'boolean'
          ? {primeEligible: data.primeEligible}
          : {}),
        deliveryType: data.deliveryType === 'free' ? 'free' : 'paid',
        stockStatus: String(data.stockStatus ?? 'In Stock'),
        description: String(data.description ?? ''),
        highlights: Array.isArray(data.highlights)
          ? data.highlights.filter((h): h is string => typeof h === 'string')
          : [],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadReviewsFromFirestore(): Promise<ProductReview[]> {
  const path = 'reviews';
  try {
    const snapshot = await getDocs(query(collection(db, 'reviews'), limit(100)));
    return snapshot.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        productId: String(data.productId ?? ''),
        author: String(data.author ?? 'Customer'),
        rating: Number(data.rating) || 5,
        title: String(data.title ?? ''),
        comment: String(data.comment ?? ''),
        verifiedPurchase: Boolean(data.verifiedPurchase),
        createdAt: String(data.createdAtLabel ?? 'Recent'),
        ...(typeof data.adminReply === 'string' ? {adminReply: data.adminReply} : {}),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadPublicSettingsFromFirestore(): Promise<Partial<StoreSettings> | null> {
  const path = 'settings/public';
  try {
    const snap = await getDoc(doc(db, 'settings', 'public'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      shopName: typeof data.shopName === 'string' ? data.shopName : undefined,
      shopTagline: typeof data.shopTagline === 'string' ? data.shopTagline : undefined,
      insideDhakaFee:
        typeof data.insideDhakaFee === 'number' ? data.insideDhakaFee : undefined,
      outsideDhakaFee:
        typeof data.outsideDhakaFee === 'number' ? data.outsideDhakaFee : undefined,
      freeDeliveryThreshold:
        typeof data.freeDeliveryThreshold === 'number'
          ? data.freeDeliveryThreshold
          : undefined,
      enableFreeDeliveryThreshold:
        typeof data.enableFreeDeliveryThreshold === 'boolean'
          ? data.enableFreeDeliveryThreshold
          : undefined,
      supportPhone: typeof data.supportPhone === 'string' ? data.supportPhone : undefined,
      whatsappNumber:
        typeof data.whatsappNumber === 'string' ? data.whatsappNumber : undefined,
      facebookPixelId:
        typeof data.facebookPixelId === 'string' ? data.facebookPixelId : undefined,
      facebookPixelEnabled:
        typeof data.facebookPixelEnabled === 'boolean'
          ? data.facebookPixelEnabled
          : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function isFirebaseAdminUser(): boolean {
  return Boolean(
    auth.currentUser &&
      auth.currentUser.emailVerified &&
      auth.currentUser.email === 'tanvirking5020@gmail.com',
  );
}

export async function saveProductToFirestoreAsAdmin(product: Product): Promise<void> {
  if (!isFirebaseAdminUser()) return;
  const safeId = sanitizeDocId(product.id);
  const path = `products/${safeId}`;
  try {
    const ref = doc(db, 'products', safeId);
    const existing = await getDoc(ref);
    const payload = {
      id: safeId,
      sku: product.sku.slice(0, 64),
      name: product.name.slice(0, 200),
      brand: product.brand.slice(0, 120),
      ...(product.sellerName ? {sellerName: product.sellerName.slice(0, 120)} : {}),
      category: product.category,
      categoryLabel: product.categoryLabel.slice(0, 80),
      price: Math.max(0, Math.round(product.price)),
      ...(typeof product.originalPrice === 'number'
        ? {originalPrice: Math.max(0, Math.round(product.originalPrice))}
        : {}),
      ...(typeof product.priceMax === 'number'
        ? {priceMax: Math.max(0, Math.round(product.priceMax))}
        : {}),
      ...(typeof product.discountPercent === 'number'
        ? {discountPercent: Math.min(100, Math.max(0, Math.round(product.discountPercent)))}
        : {}),
      rating: Math.min(5, Math.max(0, Number(product.rating) || 5)),
      reviewCount: Math.max(0, Math.round(Number(product.reviewCount) || 0)),
      stockCount: Math.max(0, Math.round(Number(product.stockCount) || 0)),
      ...(product.imageSrc && product.imageSrc.length <= 900000
        ? {imageSrc: product.imageSrc}
        : {}),
      ...(product.visualVariant ? {visualVariant: product.visualVariant.slice(0, 40)} : {}),
      isFlashSale: Boolean(product.isFlashSale),
      primeEligible: product.primeEligible ?? true,
      deliveryType: product.deliveryType === 'free' ? 'free' : 'paid',
      stockStatus: product.stockStatus.slice(0, 40),
      description: product.description.slice(0, 2000),
      highlights: (Array.isArray(product.highlights) ? product.highlights : [])
        .slice(0, 20)
        .map((h) => String(h).slice(0, 200)),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductFromFirestoreAsAdmin(productId: string): Promise<void> {
  if (!isFirebaseAdminUser()) return;
  const safeId = sanitizeDocId(productId);
  const path = `products/${safeId}`;
  try {
    await deleteDoc(doc(db, 'products', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateOrderStatusInFirestoreAsAdmin(
  orderId: string,
  status: OrderStatus,
): Promise<void> {
  if (!isFirebaseAdminUser()) return;
  const safeId = sanitizeDocId(orderId);
  const path = `orders/${safeId}`;
  try {
    const ref = doc(db, 'orders', safeId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {status, updatedAt: serverTimestamp()});
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function savePromoToFirestoreAsAdmin(promo: PromoCode): Promise<void> {
  if (!isFirebaseAdminUser()) return;
  const safeId = sanitizeDocId(promo.id);
  const path = `promoCodes/${safeId}`;
  try {
    await setDoc(doc(db, 'promoCodes', safeId), {
      id: safeId,
      code: promo.code.toUpperCase().slice(0, 32),
      description: promo.description.slice(0, 240),
      discountType: promo.discountType === 'fixed' ? 'fixed' : 'percentage',
      discountValue: Math.max(1, Math.round(promo.discountValue)),
      minOrderAmount: Math.max(0, Math.round(promo.minOrderAmount)),
      ...(typeof promo.maxDiscountAmount === 'number'
        ? {maxDiscountAmount: Math.max(0, Math.round(promo.maxDiscountAmount))}
        : {}),
      ...(typeof promo.usageLimit === 'number'
        ? {usageLimit: Math.max(1, Math.round(promo.usageLimit))}
        : {}),
      usedCount: Math.max(0, Math.round(promo.usedCount)),
      ...(promo.expiresAt ? {expiresAt: promo.expiresAt.slice(0, 64)} : {}),
      isActive: Boolean(promo.isActive),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function replyToReviewInFirestoreAsAdmin(
  reviewId: string,
  adminReply: string,
): Promise<void> {
  if (!isFirebaseAdminUser()) return;
  const safeId = sanitizeDocId(reviewId);
  const path = `reviews/${safeId}`;
  try {
    const ref = doc(db, 'reviews', safeId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {adminReply: adminReply.slice(0, 1000)});
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function togglePromoInFirestoreAsAdmin(
  promoId: string,
  isActive: boolean,
): Promise<void> {
  if (!isFirebaseAdminUser()) return;
  const safeId = sanitizeDocId(promoId);
  const path = `promoCodes/${safeId}`;
  try {
    const ref = doc(db, 'promoCodes', safeId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {isActive: Boolean(isActive)});
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePromoInFirestoreAsAdmin(promoId: string): Promise<void> {
  if (!isFirebaseAdminUser()) return;
  const safeId = sanitizeDocId(promoId);
  const path = `promoCodes/${safeId}`;
  try {
    await deleteDoc(doc(db, 'promoCodes', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadAllOrdersFromFirestoreAsAdmin(): Promise<OrderRecord[]> {
  if (!isFirebaseAdminUser()) return [];
  const path = 'orders';
  try {
    const snapshot = await getDocs(query(collection(db, 'orders'), limit(200)));
    return snapshot.docs
      .map((d) => mapFirestoreOrderDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .map((entry) => entry.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeAllOrdersFromFirestoreAsAdmin(
  onOrders: (orders: OrderRecord[]) => void,
): Unsubscribe {
  if (!isFirebaseAdminUser()) {
    return () => {};
  }
  const path = 'orders';
  const q = query(collection(db, 'orders'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const sorted = snapshot.docs
        .map((d) => mapFirestoreOrderDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs)
        .map((entry) => entry.order);
      onOrders(sorted);
    },
    (error) => {
      console.error(`Firestore live listener error on ${path}:`, error);
    },
  );
}

export async function loadPromoCodesFromFirestoreAsAdmin(): Promise<PromoCode[]> {
  if (!isFirebaseAdminUser()) return [];
  const path = 'promoCodes';
  try {
    const snapshot = await getDocs(query(collection(db, 'promoCodes'), limit(100)));
    return snapshot.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        code: String(data.code ?? ''),
        description: String(data.description ?? ''),
        discountType: data.discountType === 'fixed' ? 'fixed' : 'percentage',
        discountValue: Number(data.discountValue) || 10,
        minOrderAmount: Number(data.minOrderAmount) || 0,
        ...(typeof data.maxDiscountAmount === 'number'
          ? {maxDiscountAmount: data.maxDiscountAmount}
          : {}),
        ...(typeof data.usageLimit === 'number' ? {usageLimit: data.usageLimit} : {}),
        usedCount: Number(data.usedCount) || 0,
        ...(typeof data.expiresAt === 'string' ? {expiresAt: data.expiresAt} : {}),
        isActive: Boolean(data.isActive),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePublicSettingsToFirestoreAsAdmin(
  settings: StoreSettings,
): Promise<void> {
  if (!isFirebaseAdminUser()) return;
  const path = 'settings/public';
  try {
    await setDoc(doc(db, 'settings', 'public'), {
      shopName: settings.shopName.slice(0, 120),
      shopTagline: settings.shopTagline.slice(0, 240),
      insideDhakaFee: Math.max(0, Math.round(settings.insideDhakaFee)),
      outsideDhakaFee: Math.max(0, Math.round(settings.outsideDhakaFee)),
      freeDeliveryThreshold: Math.max(0, Math.round(settings.freeDeliveryThreshold)),
      enableFreeDeliveryThreshold: Boolean(settings.enableFreeDeliveryThreshold),
      supportPhone: settings.supportPhone.slice(0, 32),
      whatsappNumber: settings.whatsappNumber.slice(0, 32),
      facebookPixelId: settings.facebookPixelId.slice(0, 32),
      facebookPixelEnabled: Boolean(settings.facebookPixelEnabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
