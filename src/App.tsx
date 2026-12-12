import React, {Component, useEffect, useMemo, useRef, useState} from 'react';
import {Check, LayoutGrid, MessageCircle, PackageCheck, ShoppingCart} from 'lucide-react';
import {AdminDashboard, LiveVisitorSession} from './components/AdminDashboard';
import {CartDrawer} from './components/CartDrawer';
import {CatalogSection, SortOrder} from './components/CatalogSection';
import {CategoryStrip} from './components/CategoryStrip';
import {FestiveBanner} from './components/FestiveBanner';
import {FlashSaleSection} from './components/FlashSaleSection';
import {Footer} from './components/Footer';
import {ActiveView, Header} from './components/Header';
import {HeroSection} from './components/HeroSection';
import {ProductModal} from './components/ProductModal';
import {
  SmsNotificationData,
  SmsNotificationToast,
} from './components/SmsNotificationToast';
import {UtilityModals} from './components/UtilityModals';
import {
  DEFAULT_SETTINGS,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_REVIEWS,
} from './data/catalog';
import {
  CartItem,
  CategoryId,
  DeliveryArea,
  OrderRecord,
  OrderStatus,
  Product,
  ProductReview,
  PromoCode,
  SavedAddress,
  StoreSettings,
  UserSession,
} from './types/store';
import {
  auth,
  authFetch,
  getWorkspaceAccessToken,
  logOutFirebase,
  onAuthStateChanged,
  optionalAuthFetch,
  signInWithGoogle,
} from './lib/firebase';
import {appendOrdersToSheet} from './lib/googleSheets';
import {
  deleteProductFromFirestoreAsAdmin,
  deletePromoInFirestoreAsAdmin,
  isFirebaseAdminUser,
  loadAllOrdersFromFirestoreAsAdmin,
  loadProductsFromFirestore,
  loadPromoCodesFromFirestoreAsAdmin,
  loadPublicSettingsFromFirestore,
  loadReviewsFromFirestore,
  loadUserOrdersFromFirestore,
  replyToReviewInFirestoreAsAdmin,
  saveOrderToFirestore,
  saveProductToFirestoreAsAdmin,
  savePromoToFirestoreAsAdmin,
  savePublicSettingsToFirestoreAsAdmin,
  saveReviewToFirestore,
  saveUserPrivateStateToFirestore,
  subscribeAllOrdersFromFirestoreAsAdmin,
  syncUserProfileAndLoadState,
  testConnection,
  togglePromoInFirestoreAsAdmin,
  updateOrderStatusInFirestoreAsAdmin,
} from './lib/firestoreStore';
import {
  initFacebookPixel,
  isValidPixelId,
  PixelEventLog,
  trackPixelEvent,
} from './utils/pixel';

const STORAGE_KEYS = {
  cart: 'startup_cart_v2',
  orders: 'startup_orders_v2',
  products: 'startup_products_v2',
  reviews: 'startup_reviews_v2',
  wishlist: 'startup_wishlist_v2',
  recent: 'startup_recent_v2',
  addresses: 'startup_addresses_v2',
  settings: 'startup_settings_v3',
  user: 'startup_user_v3',
  visitors: 'startup_live_visitors_v1',
  promos: 'startup_promos_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    if (
      typeof fallback === 'object' &&
      !Array.isArray(fallback) &&
      fallback !== null &&
      (typeof parsed !== 'object' || Array.isArray(parsed))
    ) {
      return fallback;
    }
    return parsed as T;
  } catch {
    return fallback;
  }
}

function normalizeProducts(rawList: Product[]): Product[] {
  return rawList
    .filter((p) => p && typeof p === 'object' && typeof p.id === 'string')
    .map((p) => ({
      ...p,
      sku: typeof p.sku === 'string' && p.sku ? p.sku : 'SKU-001',
      name: typeof p.name === 'string' && p.name ? p.name : 'Store Product',
      brand: typeof p.brand === 'string' && p.brand ? p.brand : 'Official',
      categoryLabel: typeof p.categoryLabel === 'string' ? p.categoryLabel : 'General',
      price: Number.isFinite(Number(p.price)) ? Math.max(0, Number(p.price)) : 0,
      rating: Number.isFinite(Number(p.rating)) ? Number(p.rating) : 5.0,
      reviewCount: Number.isFinite(Number(p.reviewCount)) ? Number(p.reviewCount) : 0,
      stockCount: Number.isFinite(Number(p.stockCount)) ? Math.max(0, Number(p.stockCount)) : 10,
      stockStatus: typeof p.stockStatus === 'string' ? p.stockStatus : 'In Stock',
      description: typeof p.description === 'string' ? p.description : '',
      highlights: Array.isArray(p.highlights) ? p.highlights : [],
      deliveryType: p.deliveryType === 'free' ? 'free' : 'paid',
    }));
}

function normalizeOrders(rawList: OrderRecord[]): OrderRecord[] {
  return rawList
    .filter((o) => o && typeof o === 'object' && typeof o.id === 'string')
    .map((o) => ({
      ...o,
      deliveryArea: o.deliveryArea === 'outside_dhaka' ? 'outside_dhaka' : 'inside_dhaka',
      deliveryFee: Number.isFinite(Number(o.deliveryFee)) ? Number(o.deliveryFee) : 0,
      subtotal: Number.isFinite(Number(o.subtotal)) ? Number(o.subtotal) : 0,
      discount: Number.isFinite(Number(o.discount)) ? Number(o.discount) : 0,
      total: Number.isFinite(Number(o.total)) ? Number(o.total) : 0,
      items: Array.isArray(o.items) ? o.items : [],
    }));
}

function normalizePromoCodes(rawList: PromoCode[]): PromoCode[] {
  return rawList
    .filter((c) => c && typeof c === 'object' && typeof c.code === 'string')
    .map((c) => ({
      ...c,
      id: typeof c.id === 'string' && c.id ? c.id : `promo-${c.code}`,
      code: c.code.trim().toUpperCase(),
      description: typeof c.description === 'string' ? c.description : '',
      discountType: c.discountType === 'fixed' ? 'fixed' : 'percentage',
      discountValue: Number.isFinite(Number(c.discountValue)) ? Math.max(1, Number(c.discountValue)) : 10,
      minOrderAmount: Number.isFinite(Number(c.minOrderAmount)) ? Math.max(0, Number(c.minOrderAmount)) : 0,
      usedCount: Number.isFinite(Number(c.usedCount)) ? Math.max(0, Number(c.usedCount)) : 0,
      isActive: Boolean(c.isActive),
    }));
}

function normalizeSettings(raw: Partial<StoreSettings>): StoreSettings {
  const {adminPassword: _omit, ...publicDefault} = DEFAULT_SETTINGS;
  const merged = {...publicDefault, ...raw};
  return {
    ...merged,
    shopName:
      typeof merged.shopName === 'string' && merged.shopName.trim()
        ? merged.shopName.trim()
        : DEFAULT_SETTINGS.shopName,
    shopTagline:
      typeof merged.shopTagline === 'string'
        ? merged.shopTagline
        : DEFAULT_SETTINGS.shopTagline,
    insideDhakaFee: Number.isFinite(Number(merged.insideDhakaFee))
      ? Math.max(0, Number(merged.insideDhakaFee))
      : DEFAULT_SETTINGS.insideDhakaFee,
    outsideDhakaFee: Number.isFinite(Number(merged.outsideDhakaFee))
      ? Math.max(0, Number(merged.outsideDhakaFee))
      : DEFAULT_SETTINGS.outsideDhakaFee,
    freeDeliveryThreshold: Number.isFinite(Number(merged.freeDeliveryThreshold))
      ? Math.max(0, Number(merged.freeDeliveryThreshold))
      : DEFAULT_SETTINGS.freeDeliveryThreshold,
    enableFreeDeliveryThreshold: Boolean(merged.enableFreeDeliveryThreshold),
    supportPhone:
      typeof merged.supportPhone === 'string' && merged.supportPhone
        ? merged.supportPhone
        : DEFAULT_SETTINGS.supportPhone,
    whatsappNumber:
      typeof merged.whatsappNumber === 'string' && merged.whatsappNumber
        ? merged.whatsappNumber
        : DEFAULT_SETTINGS.whatsappNumber,
    facebookPixelId: typeof merged.facebookPixelId === 'string' ? merged.facebookPixelId : '',
    facebookPixelEnabled: Boolean(merged.facebookPixelEnabled),
  };
}

class StoreErrorBoundary extends Component<
  {children: React.ReactNode},
  {hasError: boolean; message: string}
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error) {
    return {hasError: true, message: error?.message || 'Unexpected application error'};
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-4 shadow-sm">
            <h1 className="text-lg font-bold text-slate-900">Something went wrong</h1>
            <p className="text-xs text-slate-600">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                try {
                  Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
                } catch {}
                window.location.reload();
              }}
              className="px-4 py-2 bg-[#D90479] hover:bg-[#B80366] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Reset Store &amp; Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <StoreErrorBoundary>
      <StoreApp />
    </StoreErrorBoundary>
  );
}

function StoreApp() {
  const [activeView, setActiveView] = useState<ActiveView>('storefront');
  const [adminUnlocked, setAdminUnlocked] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<CategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('featured');
  const [deliveryArea, setDeliveryArea] = useState<DeliveryArea>('inside_dhaka');

  const [products, setProducts] = useState<Product[]>(() =>
    normalizeProducts(readStorage(STORAGE_KEYS.products, INITIAL_PRODUCTS)),
  );
  const [cart, setCart] = useState<CartItem[]>(() =>
    readStorage<CartItem[]>(STORAGE_KEYS.cart, []).filter(
      (i) => i && typeof i.productId === 'string' && Number(i.quantity) > 0,
    ),
  );
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    normalizeOrders(readStorage(STORAGE_KEYS.orders, INITIAL_ORDERS)),
  );
  const [reviews, setReviews] = useState<ProductReview[]>(() =>
    readStorage(STORAGE_KEYS.reviews, INITIAL_REVIEWS),
  );
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    readStorage(STORAGE_KEYS.wishlist, ['organic-almond-p0173']),
  );
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() =>
    readStorage(STORAGE_KEYS.recent, []),
  );
  const [savedAddresses] = useState<SavedAddress[]>(() =>
    readStorage(STORAGE_KEYS.addresses, [
      {
        id: 'addr-demo',
        label: 'Home',
        recipientName: 'Tanvir Rahman',
        phone: '01712345678',
        address: 'House 14, Road 6, Dhanmondi',
        city: 'Dhaka',
        deliveryArea: 'inside_dhaka',
        isDefault: true,
      },
    ]),
  );
  const [settings, setSettings] = useState<StoreSettings>(() =>
    normalizeSettings(readStorage<Partial<StoreSettings>>(STORAGE_KEYS.settings, {})),
  );
  const [user, setUser] = useState<UserSession | null>(() =>
    readStorage<UserSession | null>(STORAGE_KEYS.user, null),
  );

  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartInitialStep, setCartInitialStep] = useState<'cart' | 'checkout'>('cart');
  const [utilityModal, setUtilityModal] = useState<
    'faq' | 'track' | 'auth' | 'wishlist' | 'admin-gate' | null
  >(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [smsNotification, setSmsNotification] = useState<SmsNotificationData | null>(null);
  const [pixelLogs, setPixelLogs] = useState<PixelEventLog[]>([]);
  const [isRefreshingOrders, setIsRefreshingOrders] = useState(false);

  const visitorIdRef = useRef<string>(
    `VIS-${Math.floor(1000 + Math.random() * 9000)}`,
  );
  const [liveVisitors, setLiveVisitors] = useState<LiveVisitorSession[]>([]);
  const adminSecretRef = useRef<string>('');
  const userSyncedRef = useRef<boolean>(false);
  const cartRef = useRef<CartItem[]>(cart);
  const wishlistRef = useRef<string[]>(wishlistIds);
  const lastSavedFirestoreStateRef = useRef<string>('');
  const smsDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const deepLinkResolvedRef = useRef<boolean>(false);

  // Open product automatically when landing via a shared ?product= link
  useEffect(() => {
    if (deepLinkResolvedRef.current || products.length === 0) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const target = params.get('product');
      if (!target) {
        deepLinkResolvedRef.current = true;
        return;
      }
      const match = products.find(
        (p) => p.id === target || p.sku.toLowerCase() === target.toLowerCase(),
      );
      if (match) {
        setActiveProduct(match);
        deepLinkResolvedRef.current = true;
      }
    } catch {}
  }, [products]);

  // Verify Firestore connection and hydrate storefront from server + Firestore
  useEffect(() => {
    let cancelled = false;
    void testConnection();

    let fsSettingsLoaded = false;

    fetch('/api/storefront')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.products)) setProducts(normalizeProducts(data.products));
        if (Array.isArray(data.reviews)) setReviews(data.reviews);
        if (data.settings && !fsSettingsLoaded) {
          setSettings((prev) =>
            normalizeSettings({
              ...data.settings,
              ...(prev.facebookPixelId && !data.settings.facebookPixelId
                ? {
                    facebookPixelId: prev.facebookPixelId,
                    facebookPixelEnabled: prev.facebookPixelEnabled,
                  }
                : {}),
            }),
          );
        }
      })
      .catch(() => {});

    Promise.all([
      loadProductsFromFirestore().catch(() => [] as Product[]),
      loadReviewsFromFirestore().catch(() => [] as ProductReview[]),
      loadPublicSettingsFromFirestore().catch(() => null),
    ]).then(([fsProducts, fsReviews, fsSettings]) => {
      if (cancelled) return;
      if (fsProducts.length > 0) {
        setProducts((prev) => {
          const byId = new Map(prev.map((p) => [p.id, p]));
          for (const item of fsProducts) byId.set(item.id, item);
          return normalizeProducts(Array.from(byId.values()));
        });
      }
      if (fsReviews.length > 0) {
        setReviews((prev) => {
          const seen = new Set(fsReviews.map((r) => r.id));
          return [...fsReviews, ...prev.filter((r) => !seen.has(r.id))];
        });
      }
      if (fsSettings) {
        fsSettingsLoaded = true;
        setSettings((prev) => normalizeSettings({...prev, ...fsSettings}));
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Listen to Google Firebase Auth & synchronize user + cart/wishlist/orders with Firestore & server
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        userSyncedRef.current = false;
        lastSavedFirestoreStateRef.current = '';
        setUser(null);
        return;
      }

      const fallbackName =
        firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Shopper';
      const fallbackEmail = firebaseUser.email || '';

      try {
        const [apiResult, fsState, fsOrders] = await Promise.all([
          authFetch('/api/auth/sync', {method: 'POST'})
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          firebaseUser.emailVerified
            ? syncUserProfileAndLoadState(
                firebaseUser.uid,
                fallbackEmail,
                fallbackName,
              ).catch(() => ({wishlistIds: [] as string[], cart: [] as CartItem[]}))
            : Promise.resolve({wishlistIds: [] as string[], cart: [] as CartItem[]}),
          loadUserOrdersFromFirestore(firebaseUser.uid).catch(() => [] as OrderRecord[]),
        ]);

        const apiData = apiResult as {
          user?: UserSession;
          wishlistIds?: string[];
          cart?: CartItem[];
          orders?: OrderRecord[];
        } | null;

        const mergedWishlist = Array.from(
          new Set([
            ...(fsState.wishlistIds ?? []),
            ...(apiData?.wishlistIds ?? []),
            ...wishlistRef.current,
          ]),
        );
        const fsCart = Array.isArray(fsState.cart) ? fsState.cart : [];
        const serverCart = Array.isArray(apiData?.cart) ? apiData.cart : [];
        const mergedCart =
          fsCart.length > 0 ? fsCart : serverCart.length > 0 ? serverCart : cartRef.current;

        setUser({
          uid: apiData?.user?.uid || firebaseUser.uid,
          name: apiData?.user?.name || fallbackName,
          email: apiData?.user?.email || fallbackEmail,
          photoURL: firebaseUser.photoURL ?? undefined,
        });
        setWishlistIds(mergedWishlist);
        setCart(mergedCart);

        const combinedOrders = normalizeOrders([
          ...fsOrders,
          ...(Array.isArray(apiData?.orders) ? apiData.orders : []),
        ]);
        if (combinedOrders.length > 0) {
          setOrders((prev) => {
            const seen = new Set(combinedOrders.map((o) => o.id));
            return [...combinedOrders, ...prev.filter((o) => !seen.has(o.id))];
          });
        }

        lastSavedFirestoreStateRef.current = JSON.stringify({
          wishlistIds: mergedWishlist,
          cart: mergedCart,
        });
        userSyncedRef.current = true;

        if (
          mergedWishlist.length !== (apiData?.wishlistIds?.length ?? 0) ||
          (serverCart.length === 0 && mergedCart.length > 0)
        ) {
          authFetch('/api/user/state', {
            method: 'PUT',
            body: JSON.stringify({wishlistIds: mergedWishlist, cart: mergedCart}),
          }).catch(() => {});
        }
      } catch {
        setUser({
          uid: firebaseUser.uid,
          name: fallbackName,
          email: fallbackEmail,
          photoURL: firebaseUser.photoURL ?? undefined,
        });
      }
    });
    return () => unsub();
  }, []);

  // Sync signed-in user's cart & wishlist updates back to Firestore and backend (debounced >= 1s)
  useEffect(() => {
    cartRef.current = cart;
    wishlistRef.current = wishlistIds;
    if (!user || !userSyncedRef.current || !auth.currentUser) return;
    const currentUser = auth.currentUser;
    const snapshot = JSON.stringify({wishlistIds, cart});
    if (snapshot === lastSavedFirestoreStateRef.current) return;

    const timer = setTimeout(() => {
      lastSavedFirestoreStateRef.current = snapshot;
      authFetch('/api/user/state', {
        method: 'PUT',
        body: snapshot,
      }).catch(() => {});

      if (currentUser.emailVerified) {
        saveUserPrivateStateToFirestore(
          currentUser.uid,
          currentUser.email || user.email,
          wishlistIds,
          cart,
        ).catch(() => {});
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [cart, wishlistIds, user]);

  // Sync browser tab title with customizable Shop Name and active shared product
  useEffect(() => {
    document.title = activeProduct
      ? `${activeProduct.name} — ${settings.shopName}`
      : `${settings.shopName} — Modern Online Store`;
  }, [settings.shopName, activeProduct]);

  // Initialize Meta Facebook Pixel when configured
  const recordPixelEvent = (
    eventName: 'PageView' | 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'Purchase',
    details: string,
    params?: Record<string, unknown>,
  ) => {
    const fired = trackPixelEvent(
      settings.facebookPixelEnabled,
      settings.facebookPixelId,
      eventName,
      params,
    );
    if (fired) {
      setPixelLogs((prev) => [
        {
          id: `px-${Date.now()}-${Math.random()}`,
          eventName,
          details,
          timestamp: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 19),
      ]);
    }
  };

  useEffect(() => {
    if (settings.facebookPixelEnabled && isValidPixelId(settings.facebookPixelId)) {
      const ok = initFacebookPixel(settings.facebookPixelId);
      if (ok) {
        setPixelLogs((prev) => [
          {
            id: `px-${Date.now()}`,
            eventName: 'PageView',
            details: `Pixel ${settings.facebookPixelId} initialized`,
            timestamp: new Date().toLocaleTimeString(),
          },
          ...prev.slice(0, 19),
        ]);
      }
    }
  }, [settings.facebookPixelEnabled, settings.facebookPixelId]);

  // Real multi-tab Live Visitors presence tracker via localStorage heartbeat + BroadcastChannel
  useEffect(() => {
    const currentPageLabel =
      activeView === 'admin-panel'
        ? 'Admin Dashboard'
        : cartOpen
          ? 'Checkout Drawer'
          : activeProduct
            ? `Product: ${activeProduct.sku}`
            : selectedCategory !== 'all'
              ? `Category: ${selectedCategory}`
              : 'Storefront Home';

    const zoneLabel = deliveryArea === 'inside_dhaka' ? 'Dhaka' : 'Outside Dhaka';

    const syncPresence = () => {
      const now = Date.now();
      const existing = readStorage<LiveVisitorSession[]>(STORAGE_KEYS.visitors, []);
      const fresh = existing.filter(
        (v) => v.id !== visitorIdRef.current && now - v.lastSeen < 15000,
      );
      const updated: LiveVisitorSession[] = [
        {
          id: visitorIdRef.current,
          page: currentPageLabel,
          zone: zoneLabel,
          lastSeen: now,
        },
        ...fresh,
      ];
      try {
        localStorage.setItem(STORAGE_KEYS.visitors, JSON.stringify(updated));
      } catch {}
      setLiveVisitors((prev) => {
        const merged = new Map<string, LiveVisitorSession>();
        for (const v of prev) {
          if (now - v.lastSeen < 25000) merged.set(v.id, v);
        }
        for (const v of updated) merged.set(v.id, v);
        return Array.from(merged.values());
      });

      fetch('/api/visitors/heartbeat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          id: visitorIdRef.current,
          page: currentPageLabel,
          zone: zoneLabel,
        }),
        keepalive: true,
      }).catch(() => {});
    };

    syncPresence();
    const timer = setInterval(syncPresence, 8000);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('startup_live_visitors');
      channel.onmessage = () => {
        const now = Date.now();
        const fresh = readStorage<LiveVisitorSession[]>(STORAGE_KEYS.visitors, []).filter(
          (v) => now - v.lastSeen < 15000,
        );
        setLiveVisitors(fresh);
      };
      channel.postMessage({type: 'heartbeat'});
    }

    const handleBeforeUnload = () => {
      const existing = readStorage<LiveVisitorSession[]>(STORAGE_KEYS.visitors, []);
      const remaining = existing.filter((v) => v.id !== visitorIdRef.current);
      try {
        localStorage.setItem(STORAGE_KEYS.visitors, JSON.stringify(remaining));
      } catch {}
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      clearInterval(timer);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      channel?.close();
    };
  }, [activeView, activeProduct, cartOpen, selectedCategory, deliveryArea]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.products, JSON.stringify(products));
    } catch {}
  }, [products]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cart));
    } catch {}
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(orders));
    } catch {}
  }, [orders]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.reviews, JSON.stringify(reviews));
    } catch {}
  }, [reviews]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.wishlist, JSON.stringify(wishlistIds));
    } catch {}
  }, [wishlistIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.recent, JSON.stringify(recentlyViewedIds));
    } catch {}
  }, [recentlyViewedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {}
  }, [settings]);

  useEffect(() => {
    try {
      if (user) localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
      else localStorage.removeItem(STORAGE_KEYS.user);
    } catch {}
  }, [user]);

  useEffect(() => {
    try {
      localStorage.removeItem(STORAGE_KEYS.promos);
    } catch {}
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 2600);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    return () => {
      if (smsDelayTimerRef.current) clearTimeout(smsDelayTimerRef.current);
    };
  }, []);

  const scrollToCatalog = () => {
    const el = document.getElementById('catalog-section');
    if (el) {
      el.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  };

  const handleSelectCategory = (cat: CategoryId) => {
    setActiveView('storefront');
    setSelectedCategory(cat);
    if (cat !== 'all') {
      setTimeout(scrollToCatalog, 50);
    }
  };

  const adminFetch = (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set('x-admin-password', adminSecretRef.current);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(url, {...init, headers});
  };

  const refreshAdminOrders = async () => {
    if (!adminSecretRef.current) return;
    setIsRefreshingOrders(true);
    try {
      const [ordersRes, storefrontRes, fsAdminOrders, fsAdminPromos] = await Promise.all([
        adminFetch('/api/admin/orders'),
        fetch('/api/storefront'),
        loadAllOrdersFromFirestoreAsAdmin().catch(() => [] as OrderRecord[]),
        loadPromoCodesFromFirestoreAsAdmin().catch(() => [] as PromoCode[]),
      ]);
      const apiData = ordersRes.ok
        ? ((await ordersRes.json()) as {
            orders?: OrderRecord[];
            promoCodes?: PromoCode[];
            liveVisitors?: LiveVisitorSession[];
          })
        : {};
      const mergedOrders = normalizeOrders([
        ...fsAdminOrders,
        ...(Array.isArray(apiData.orders) ? apiData.orders : []),
      ]);
      const seenOrders = new Set<string>();
      const uniqueOrders = mergedOrders.filter((o) => {
        if (seenOrders.has(o.id)) return false;
        seenOrders.add(o.id);
        return true;
      });
      if (uniqueOrders.length > 0 || ordersRes.ok) {
        setOrders(uniqueOrders);
      }

      const mergedPromos = normalizePromoCodes([
        ...fsAdminPromos,
        ...(Array.isArray(apiData.promoCodes) ? apiData.promoCodes : []),
      ]);
      const seenPromos = new Set<string>();
      const uniquePromos = mergedPromos.filter((p) => {
        if (seenPromos.has(p.code)) return false;
        seenPromos.add(p.code);
        return true;
      });
      if (uniquePromos.length > 0 || ordersRes.ok) {
        setPromoCodes(uniquePromos);
      }
      if (Array.isArray(apiData.liveVisitors) && apiData.liveVisitors.length > 0) {
        setLiveVisitors(apiData.liveVisitors);
      }
      if (storefrontRes.ok) {
        const sf = (await storefrontRes.json()) as {
          products?: Product[];
          reviews?: ProductReview[];
        };
        if (Array.isArray(sf.products)) setProducts(normalizeProducts(sf.products));
        if (Array.isArray(sf.reviews)) setReviews(sf.reviews);
      }
    } catch {
      // Retain existing list if offline momentarily
    } finally {
      setIsRefreshingOrders(false);
    }
  };

  // Keep Admin Dashboard orders and live visitors synced across devices
  useEffect(() => {
    if (activeView !== 'admin-panel' || !adminUnlocked) return;
    refreshAdminOrders();
    const unsubOrders = isFirebaseAdminUser()
      ? subscribeAllOrdersFromFirestoreAsAdmin((fsOrders) => {
          const normalizedFs = normalizeOrders(fsOrders);
          setOrders((prev) => {
            const seen = new Set(normalizedFs.map((o) => o.id));
            return [...normalizedFs, ...prev.filter((o) => !seen.has(o.id))];
          });
        })
      : () => {};
    const timer = setInterval(() => {
      if (!adminSecretRef.current) return;
      adminFetch('/api/admin/orders')
        .then((res) => (res.ok ? res.json() : null))
        .then((data: {liveVisitors?: LiveVisitorSession[]} | null) => {
          if (data && Array.isArray(data.liveVisitors) && data.liveVisitors.length > 0) {
            setLiveVisitors(data.liveVisitors);
          }
        })
        .catch(() => {});
    }, 6000);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        refreshAdminOrders();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      clearInterval(timer);
      unsubOrders();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [activeView, adminUnlocked, user]);

  const handleRequestAdmin = () => {
    if (adminUnlocked) {
      setActiveView('admin-panel');
      refreshAdminOrders();
      window.scrollTo({top: 0, behavior: 'smooth'});
    } else {
      setUtilityModal('admin-gate');
    }
  };

  const handleUnlockAdmin = async (passwordAttempt: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({password: passwordAttempt}),
      });
      if (!res.ok) return false;
      const [data, fsAdminOrders, fsAdminPromos] = await Promise.all([
        res.json() as Promise<{
          ok: boolean;
          orders?: OrderRecord[];
          promoCodes?: PromoCode[];
          liveVisitors?: LiveVisitorSession[];
        }>,
        loadAllOrdersFromFirestoreAsAdmin().catch(() => [] as OrderRecord[]),
        loadPromoCodesFromFirestoreAsAdmin().catch(() => [] as PromoCode[]),
      ]);
      adminSecretRef.current = passwordAttempt;
      const mergedOrders = normalizeOrders([
        ...fsAdminOrders,
        ...(Array.isArray(data.orders) ? data.orders : []),
      ]);
      const seenOrders = new Set<string>();
      setOrders(
        mergedOrders.filter((o) => {
          if (seenOrders.has(o.id)) return false;
          seenOrders.add(o.id);
          return true;
        }),
      );
      const mergedPromos = normalizePromoCodes([
        ...fsAdminPromos,
        ...(Array.isArray(data.promoCodes) ? data.promoCodes : []),
      ]);
      const seenPromos = new Set<string>();
      setPromoCodes(
        mergedPromos.filter((p) => {
          if (seenPromos.has(p.code)) return false;
          seenPromos.add(p.code);
          return true;
        }),
      );
      if (Array.isArray(data.liveVisitors) && data.liveVisitors.length > 0) {
        setLiveVisitors(data.liveVisitors);
      }
      setAdminUnlocked(true);
      setActiveView('admin-panel');
      window.scrollTo({top: 0, behavior: 'smooth'});
      return true;
    } catch {
      return false;
    }
  };

  const handleLockAndExit = () => {
    adminSecretRef.current = '';
    setAdminUnlocked(false);
    setActiveView('storefront');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const syncProductUrlParam = (productId: string | null) => {
    try {
      const url = new URL(window.location.href);
      if (productId) url.searchParams.set('product', productId);
      else url.searchParams.delete('product');
      window.history.replaceState({}, '', url.toString());
    } catch {}
  };

  const handleOpenProduct = (product: Product) => {
    setActiveProduct(product);
    syncProductUrlParam(product.id);
    setRecentlyViewedIds((prev) =>
      [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 6),
    );
    recordPixelEvent('ViewContent', `${product.name} (৳${product.price})`, {
      content_name: product.name,
      content_ids: [product.sku],
      content_type: 'product',
      value: product.price,
      currency: 'BDT',
    });
  };

  const handleToggleWishlist = (productId: string) => {
    setWishlistIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [productId, ...prev],
    );
  };

  const handleAddToCart = (product: Product, optionLabel?: string, quantity = 1) => {
    if (product.stockCount <= 0) return;
    const chosenOption = optionLabel ?? product.options?.[0]?.label;
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) => item.productId === product.id && item.optionLabel === chosenOption,
      );
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx ? {...item, quantity: item.quantity + quantity} : item,
        );
      }
      return [...prev, {productId: product.id, optionLabel: chosenOption, quantity}];
    });
    setToastMessage(`Added ${product.name} to cart`);
    recordPixelEvent('AddToCart', `${quantity}× ${product.name}`, {
      content_name: product.name,
      content_ids: [product.sku],
      content_type: 'product',
      value: product.price * quantity,
      currency: 'BDT',
    });
  };

  const handleBuyNow = (product: Product, optionLabel?: string, quantity = 1) => {
    handleAddToCart(product, optionLabel, quantity);
    setCartInitialStep('checkout');
    setCartOpen(true);
    recordPixelEvent('InitiateCheckout', `${product.name}`, {
      content_ids: [product.sku],
      content_type: 'product',
      num_items: quantity,
      value: product.price * quantity,
      currency: 'BDT',
    });
  };

  const handleUpdateQty = (
    productId: string,
    optionLabel: string | undefined,
    delta: number,
  ) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId && item.optionLabel === optionLabel
            ? {...item, quantity: item.quantity + delta}
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const handleRemoveItem = (productId: string, optionLabel?: string) => {
    setCart((prev) =>
      prev.filter(
        (item) => !(item.productId === productId && item.optionLabel === optionLabel),
      ),
    );
  };

  const handlePlaceOrder = (order: OrderRecord) => {
    setOrders((prev) => [order, ...prev]);
    setProducts((prev) =>
      prev.map((p) => {
        const bought = order.items.find((i) => i.productId === p.id);
        if (!bought) return p;
        const nextStock = Math.max(0, p.stockCount - bought.quantity);
        return {
          ...p,
          stockCount: nextStock,
          stockStatus: nextStock > 10 ? 'In Stock' : nextStock > 0 ? 'Low Stock' : 'Out of Stock',
        };
      }),
    );
    if (order.promoCode) {
      setPromoCodes((prev) =>
        prev.map((c) =>
          c.code.toUpperCase() === order.promoCode?.toUpperCase()
            ? {...c, usedCount: c.usedCount + 1}
            : c,
        ),
      );
    }
    setCart([]);
    recordPixelEvent('Purchase', `Order ${order.id} · ৳${order.total}`, {
      content_ids: order.items.map((item) => item.productId),
      content_type: 'product',
      num_items: order.items.reduce((sum, item) => sum + item.quantity, 0),
      value: order.total,
      currency: 'BDT',
    });
    const submitOrderToServer = async (attempt = 0): Promise<void> => {
      try {
        const res = await optionalAuthFetch('/api/orders', {
          method: 'POST',
          body: JSON.stringify(order),
          keepalive: true,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json().catch(() => ({}))) as {
          order?: OrderRecord;
          smsStatus?: {sent?: boolean; mode?: 'live' | 'preview'};
        };
        const saved = data.order ? normalizeOrders([data.order])[0] : undefined;
        if (saved) {
          setOrders((prev) => [saved, ...prev.filter((o) => o.id !== order.id && o.id !== saved.id)]);
        }
        const finalOrder = saved ?? order;
        const deliveredLive = Boolean(data.smsStatus?.sent);
        setSmsNotification((prev) =>
          prev && (prev.order.id === order.id || prev.order.id === finalOrder.id)
            ? {...prev, order: finalOrder, deliveredLive}
            : {
                id: `sms-${finalOrder.id}-${Date.now()}`,
                order: finalOrder,
                shopName: settings.shopName,
                supportPhone: settings.supportPhone,
                deliveredLive,
              },
        );
      } catch {
        if (attempt < 2) {
          setTimeout(() => {
            submitOrderToServer(attempt + 1);
          }, 1200);
        }
      }
    };
    submitOrderToServer();
    saveOrderToFirestore(
      order,
      auth.currentUser?.emailVerified ? auth.currentUser.uid : undefined,
    ).catch((err) => {
      console.error('Order Firestore sync failed:', err);
    });
    try {
      const token = getWorkspaceAccessToken();
      const rawPref = localStorage.getItem('startup_google_sheet_pref_v1');
      if (token && rawPref) {
        const pref = JSON.parse(rawPref) as {
          spreadsheetId?: string;
          sheetTitle?: string;
          autoSync?: boolean;
        };
        if (pref.autoSync && pref.spreadsheetId && pref.sheetTitle) {
          appendOrdersToSheet(pref.spreadsheetId, pref.sheetTitle, [order], token).catch(
            () => {},
          );
        }
      }
    } catch {}

    if (smsDelayTimerRef.current) {
      clearTimeout(smsDelayTimerRef.current);
    }
    smsDelayTimerRef.current = setTimeout(() => {
      setSmsNotification((prev) =>
        prev && prev.order.id === order.id
          ? prev
          : {
              id: `sms-${order.id}-${Date.now()}`,
              order,
              shopName: settings.shopName,
              supportPhone: settings.supportPhone,
            },
      );
    }, 500);
  };

  const handleAddReview = (newRev: Omit<ProductReview, 'id' | 'createdAt'>) => {
    const record: ProductReview = {
      ...newRev,
      id: `rev-${Date.now()}`,
      createdAt: 'Just now',
    };
    setReviews((prev) => [record, ...prev]);
    optionalAuthFetch('/api/reviews', {
      method: 'POST',
      body: JSON.stringify(record),
    }).catch(() => {});
    if (auth.currentUser?.emailVerified) {
      saveReviewToFirestore(record, auth.currentUser.uid).catch(() => {});
    }
  };

  const handleReplyReview = (reviewId: string, reply: string) => {
    setReviews((prev) =>
      prev.map((r) => (r.id === reviewId ? {...r, adminReply: reply} : r)),
    );
    adminFetch(`/api/admin/reviews/${encodeURIComponent(reviewId)}/reply`, {
      method: 'POST',
      body: JSON.stringify({reply}),
    }).catch(() => {});
    replyToReviewInFirestoreAsAdmin(reviewId, reply).catch(() => {});
  };

  const handleUpdateOrderStatus = (orderId: string, status: OrderStatus) => {
    setOrders((prev) => prev.map((o) => (o.id === orderId ? {...o, status} : o)));
    adminFetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      body: JSON.stringify({status}),
    }).catch(() => {});
    updateOrderStatusInFirestoreAsAdmin(orderId, status).catch(() => {});
  };

  const handleSignOut = () => {
    logOutFirebase().catch(() => {});
    setUser(null);
  };

  const handleChangeAdminPassword = async (
    currentPassword: string,
    newPassword: string,
  ): Promise<{ok: boolean; error?: string}> => {
    try {
      const res = await adminFetch('/api/admin/password', {
        method: 'PUT',
        body: JSON.stringify({currentPassword, newPassword}),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        return {ok: false, error: err.error || 'Failed to update admin password.'};
      }
      adminSecretRef.current = newPassword;
      return {ok: true};
    } catch {
      return {ok: false, error: 'Unable to update admin password right now.'};
    }
  };

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
      const matchesQuery =
        !query ||
        p.name.toLowerCase().includes(query) ||
        p.sku.toLowerCase().includes(query) ||
        p.brand.toLowerCase().includes(query) ||
        p.categoryLabel.toLowerCase().includes(query) ||
        p.description.toLowerCase().includes(query);
      return matchesCat && matchesQuery;
    });

    if (sortOrder === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortOrder === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    if (sortOrder === 'rating') return [...list].sort((a, b) => b.rating - a.rating);
    return list;
  }, [products, selectedCategory, searchQuery, sortOrder]);

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p)),
    [recentlyViewedIds, products],
  );

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div id="top" className="min-h-screen flex flex-col bg-white text-slate-900 overflow-x-hidden">
      <Header
        activeView={activeView}
        onChangeView={(v) => {
          setActiveView(v);
          window.scrollTo({top: 0, behavior: 'smooth'});
        }}
        settings={settings}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={scrollToCatalog}
        selectedCategory={selectedCategory}
        onSelectCategory={handleSelectCategory}
        products={products}
        cartCount={cartCount}
        wishlistCount={wishlistIds.length}
        deliveryArea={deliveryArea}
        onChangeDeliveryArea={setDeliveryArea}
        onOpenCart={() => {
          setCartInitialStep('cart');
          setCartOpen(true);
          if (cart.length > 0) {
            recordPixelEvent('InitiateCheckout', `${cartCount} items in cart`, {
              content_ids: cart.map((item) => item.productId),
              content_type: 'product',
              num_items: cartCount,
              currency: 'BDT',
            });
          }
        }}
        onOpenUtilityModal={setUtilityModal}
        user={user}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 bg-slate-50/40">
        {activeView === 'admin-panel' && adminUnlocked ? (
          <AdminDashboard
            products={products}
            orders={orders}
            reviews={reviews}
            promoCodes={promoCodes}
            settings={settings}
            liveVisitors={liveVisitors}
            pixelLogs={pixelLogs}
            onLockAndExit={handleLockAndExit}
            onBackToStore={() => setActiveView('storefront')}
            onAddProduct={(p) => {
              setProducts((prev) => [p, ...prev]);
              adminFetch('/api/admin/products', {
                method: 'POST',
                body: JSON.stringify(p),
              }).catch(() => {});
              saveProductToFirestoreAsAdmin(p).catch(() => {});
            }}
            onUpdateProduct={(updated) => {
              setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
              adminFetch(`/api/admin/products/${encodeURIComponent(updated.id)}`, {
                method: 'PUT',
                body: JSON.stringify(updated),
              }).catch(() => {});
              saveProductToFirestoreAsAdmin(updated).catch(() => {});
            }}
            onDeleteProduct={(id) => {
              setProducts((prev) => prev.filter((p) => p.id !== id));
              adminFetch(`/api/admin/products/${encodeURIComponent(id)}`, {
                method: 'DELETE',
              }).catch(() => {});
              deleteProductFromFirestoreAsAdmin(id).catch(() => {});
            }}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onReplyReview={handleReplyReview}
            onAddPromoCode={(promo) => {
              setPromoCodes((prev) => [promo, ...prev]);
              adminFetch('/api/admin/promos', {
                method: 'POST',
                body: JSON.stringify(promo),
              }).catch(() => {});
              savePromoToFirestoreAsAdmin(promo).catch(() => {});
            }}
            onTogglePromoCode={(promoId) => {
              const target = promoCodes.find((c) => c.id === promoId);
              const nextActive = target ? !target.isActive : true;
              setPromoCodes((prev) =>
                prev.map((c) => (c.id === promoId ? {...c, isActive: !c.isActive} : c)),
              );
              adminFetch(`/api/admin/promos/${encodeURIComponent(promoId)}/toggle`, {
                method: 'PATCH',
              }).catch(() => {});
              togglePromoInFirestoreAsAdmin(promoId, nextActive).catch(() => {});
            }}
            onDeletePromoCode={(promoId) => {
              setPromoCodes((prev) => prev.filter((c) => c.id !== promoId));
              adminFetch(`/api/admin/promos/${encodeURIComponent(promoId)}`, {
                method: 'DELETE',
              }).catch(() => {});
              deletePromoInFirestoreAsAdmin(promoId).catch(() => {});
            }}
            onUpdateSettings={(nextSettings) => {
              setSettings(nextSettings);
              adminFetch('/api/admin/settings', {
                method: 'PUT',
                body: JSON.stringify(nextSettings),
              }).catch(() => {});
              savePublicSettingsToFirestoreAsAdmin(nextSettings).catch(() => {});
            }}
            onChangeAdminPassword={handleChangeAdminPassword}
            onRefreshOrders={refreshAdminOrders}
            isRefreshingOrders={isRefreshingOrders}
            firebaseAdminSignedIn={Boolean(user && isFirebaseAdminUser())}
            signedInEmail={user?.email}
            onAdminGoogleSignIn={async () => {
              await signInWithGoogle();
            }}
            onTestPixel={(pixelId) => {
              initFacebookPixel(pixelId);
              setPixelLogs((prev) => [
                {
                  id: `px-${Date.now()}`,
                  eventName: 'PageView',
                  details: `Verified Pixel ${pixelId}`,
                  timestamp: new Date().toLocaleTimeString(),
                },
                ...prev.slice(0, 19),
              ]);
            }}
          />
        ) : (
          <>
            <HeroSection
              products={products}
              onSelectCategory={handleSelectCategory}
              onOpenProductById={(id) => {
                const found = products.find((p) => p.id === id);
                if (found) handleOpenProduct(found);
              }}
            />

            <FestiveBanner onSelectCategory={handleSelectCategory} />

            <FlashSaleSection
              products={products}
              wishlistIds={wishlistIds}
              onToggleWishlist={handleToggleWishlist}
              onSelectProduct={handleOpenProduct}
              onQuickAdd={(product) => handleAddToCart(product)}
              onShopMore={() => {
                setSelectedCategory('all');
                scrollToCatalog();
              }}
            />

            <CategoryStrip
              selectedCategory={selectedCategory}
              onSelectCategory={handleSelectCategory}
            />

            <CatalogSection
              products={filteredProducts}
              recentlyViewedProducts={recentlyViewedProducts}
              wishlistIds={wishlistIds}
              onToggleWishlist={handleToggleWishlist}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              searchQuery={searchQuery}
              onClearSearch={() => setSearchQuery('')}
              sortOrder={sortOrder}
              onSortChange={setSortOrder}
              onSelectProduct={handleOpenProduct}
              onQuickAdd={(product) => handleAddToCart(product)}
            />
          </>
        )}
      </main>

      <Footer
        settings={settings}
        onSelectCategory={handleSelectCategory}
        onOpenUtilityModal={setUtilityModal}
        onChangeView={(v) => {
          setActiveView(v);
          window.scrollTo({top: 0, behavior: 'smooth'});
        }}
        onRequestAdmin={handleRequestAdmin}
      />

      {/* Mobile Compact Bottom Quick Nav */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 min-h-14 pb-[env(safe-area-inset-bottom)] bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 text-[11px] font-medium text-slate-700 shadow-[0_-4px_12px_rgba(15,23,42,0.06)]"
      >
        <button
          type="button"
          onClick={() => {
            setActiveView('storefront');
            setTimeout(scrollToCatalog, 50);
          }}
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 hover:text-[#D90479] active:text-[#D90479]"
        >
          <LayoutGrid className="w-4 h-4" />
          <span>Category</span>
        </button>
        <a
          href={`https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}`}
          target="_blank"
          rel="noreferrer"
          className="flex flex-col items-center justify-center gap-0.5 hover:text-emerald-700"
        >
          <MessageCircle className="w-4 h-4" />
          <span>WhatsApp</span>
        </a>
        <button
          type="button"
          onClick={() => {
            setCartInitialStep('cart');
            setCartOpen(true);
          }}
          className="flex flex-col items-center justify-center gap-0.5 hover:text-[#D90479]"
        >
          <ShoppingCart className="w-4 h-4" />
          <span>Cart ({cartCount})</span>
        </button>
        <button
          type="button"
          onClick={() => setUtilityModal('track')}
          className="flex flex-col items-center justify-center gap-0.5 hover:text-[#D90479]"
        >
          <PackageCheck className="w-4 h-4" />
          <span>Track Order</span>
        </button>
      </nav>

      <ProductModal
        product={activeProduct}
        allProducts={products}
        reviews={reviews}
        settings={settings}
        deliveryArea={deliveryArea}
        isWishlisted={activeProduct ? wishlistIds.includes(activeProduct.id) : false}
        onToggleWishlist={handleToggleWishlist}
        onClose={() => {
          setActiveProduct(null);
          syncProductUrlParam(null);
        }}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
        onAddReview={handleAddReview}
        onSelectProduct={handleOpenProduct}
      />

      <CartDrawer
        isOpen={cartOpen}
        initialStep={cartInitialStep}
        onClose={() => setCartOpen(false)}
        items={cart}
        products={products}
        promoCodes={promoCodes}
        settings={settings}
        deliveryArea={deliveryArea}
        onChangeDeliveryArea={setDeliveryArea}
        savedAddresses={savedAddresses}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onPlaceOrder={handlePlaceOrder}
        user={user}
      />

      <UtilityModals
        activeModal={utilityModal}
        onClose={() => setUtilityModal(null)}
        orders={orders}
        products={products}
        wishlistIds={wishlistIds}
        settings={settings}
        user={user}
        onSignOut={handleSignOut}
        onToggleWishlist={handleToggleWishlist}
        onAddToCart={(prod) => handleAddToCart(prod)}
        onSelectProduct={handleOpenProduct}
        onUnlockAdmin={handleUnlockAdmin}
      />

      {/* Non-intrusive Cart Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 md:bottom-5 left-3 right-3 sm:left-auto sm:right-4 z-40 bg-[#0D2B4E] text-white px-3.5 sm:px-4 py-2.5 rounded-xl shadow-lg flex items-center justify-between sm:justify-start gap-2.5 text-xs sm:text-sm font-medium border border-slate-700"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-5 h-5 rounded-full bg-[#D90479] flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5 text-white" aria-hidden="true" />
            </span>
            <span className="truncate">{toastMessage}</span>
          </div>
          {toastMessage.startsWith('Added ') && (
            <button
              type="button"
              onClick={() => {
                setCartInitialStep('cart');
                setCartOpen(true);
              }}
              className="ml-2 text-pink-300 hover:text-white font-semibold underline shrink-0 cursor-pointer"
            >
              View Cart
            </button>
          )}
        </div>
      )}
      <SmsNotificationToast
        notification={smsNotification}
        onDismiss={() => setSmsNotification(null)}
        onTrackOrder={() => {
          setSmsNotification(null);
          setCartOpen(false);
          setUtilityModal('track');
        }}
      />
    </div>
  );
}
