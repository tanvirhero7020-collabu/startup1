import React, {useEffect, useMemo, useState} from 'react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Cloud,
  Edit3,
  Eye,
  FolderKanban,
  FolderOpen,
  KeyRound,
  Lock,
  MessageSquare,
  Minus,
  Package,
  Plus,
  PlusCircle,
  Radio,
  RefreshCw,
  Search,
  Settings,
  ShoppingBag,
  Star,
  Store,
  Ticket,
  Trash2,
  Upload,
  Users,
  Zap,
} from 'lucide-react';
import {CATEGORIES} from '../data/catalog';
import {
  getWorkspaceAccessToken,
  signInWithGoogle,
  subscribeWorkspaceAccessToken,
} from '../lib/firebase';
import {fetchDriveFileAsDataUrl, openGooglePicker} from '../lib/googlePicker';
import {
  CategoryId,
  DiscountType,
  OrderRecord,
  OrderStatus,
  Product,
  ProductReview,
  PromoCode,
  StoreSettings,
  VisualVariant,
} from '../types/store';
import {isValidPixelId, PixelEventLog} from '../utils/pixel';
import {GoogleSignInButton} from './GoogleSignInButton';
import {GoogleSheetsOrderSync} from './GoogleSheetsOrderSync';
import {ProductVisual} from './ProductVisual';

type AdminTab =
  | 'overview'
  | 'upload'
  | 'products'
  | 'orders'
  | 'promos'
  | 'categories'
  | 'pixel'
  | 'reviews'
  | 'settings';

export interface LiveVisitorSession {
  id: string;
  page: string;
  zone: string;
  lastSeen: number;
}

interface AdminDashboardProps {
  products: Product[];
  orders: OrderRecord[];
  reviews: ProductReview[];
  promoCodes: PromoCode[];
  settings: StoreSettings;
  liveVisitors: LiveVisitorSession[];
  pixelLogs: PixelEventLog[];
  onLockAndExit: () => void;
  onBackToStore: () => void;
  onAddProduct: (product: Product) => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
  onReplyReview: (reviewId: string, reply: string) => void;
  onAddPromoCode: (promo: PromoCode) => void;
  onTogglePromoCode: (promoId: string) => void;
  onDeletePromoCode: (promoId: string) => void;
  onUpdateSettings: (next: StoreSettings) => void;
  onChangeAdminPassword: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<{ok: boolean; error?: string}>;
  onTestPixel: (pixelId: string) => void;
  onRefreshOrders?: () => void;
  isRefreshingOrders?: boolean;
  firebaseAdminSignedIn?: boolean;
  signedInEmail?: string;
  onAdminGoogleSignIn?: () => Promise<void>;
}

const ADMIN_NAV: {
  id: AdminTab;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}[] = [
  {id: 'overview', label: 'Overview & Live Visitors', icon: BarChart3},
  {id: 'upload', label: 'Upload Product', icon: PlusCircle},
  {id: 'products', label: 'Manage Products', icon: Package},
  {id: 'orders', label: 'Orders & Fulfillment', icon: ShoppingBag},
  {id: 'promos', label: 'Promo Codes & Coupons', icon: Ticket},
  {id: 'categories', label: 'Categories & Flash Deals', icon: FolderKanban},
  {id: 'pixel', label: 'Facebook Pixel Setup', icon: Radio},
  {id: 'reviews', label: 'Customer Reviews', icon: MessageSquare},
  {id: 'settings', label: 'Shop, Delivery & Password', icon: Settings},
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  products,
  orders,
  reviews,
  promoCodes,
  settings,
  liveVisitors,
  pixelLogs,
  onLockAndExit,
  onBackToStore,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateOrderStatus,
  onReplyReview,
  onAddPromoCode,
  onTogglePromoCode,
  onDeletePromoCode,
  onUpdateSettings,
  onChangeAdminPassword,
  onTestPixel,
  onRefreshOrders,
  isRefreshingOrders = false,
  firebaseAdminSignedIn = false,
  signedInEmail,
  onAdminGoogleSignIn,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [productSearch, setProductSearch] = useState('');
  const [productCatFilter, setProductCatFilter] = useState<CategoryId>('all');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceVal, setEditingPriceVal] = useState<string>('');

  // Upload Product Form State
  const [title, setTitle] = useState('');
  const [sku, setSku] = useState(`P0${Math.floor(200 + Math.random() * 700)}`);
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<Exclude<CategoryId, 'all'>>('groceries');
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [stockCount, setStockCount] = useState('25');
  const [deliveryType, setDeliveryType] = useState<'paid' | 'free'>('paid');
  const [isFlashSale, setIsFlashSale] = useState(false);
  const [primeEligible, setPrimeEligible] = useState(true);
  const [description, setDescription] = useState('');
  const [highlightsRaw, setHighlightsRaw] = useState('');
  const [optionsRaw, setOptionsRaw] = useState('');
  const [imageSrc, setImageSrc] = useState('');
  const [visualVariant, setVisualVariant] = useState<VisualVariant>('almonds');
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(() =>
    getWorkspaceAccessToken(),
  );
  const [drivePickerLoading, setDrivePickerLoading] = useState(false);
  const [drivePickerError, setDrivePickerError] = useState<string | null>(null);
  const [pickedDriveFileName, setPickedDriveFileName] = useState<string | null>(null);
  const [adminSyncAuthLoading, setAdminSyncAuthLoading] = useState(false);
  const [adminSyncAuthError, setAdminSyncAuthError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeWorkspaceAccessToken((token) => {
      setWorkspaceToken(token);
    });
  }, []);

  const handleAdminCloudSyncSignIn = async () => {
    if (!onAdminGoogleSignIn) return;
    setAdminSyncAuthError(null);
    setAdminSyncAuthLoading(true);
    try {
      await onAdminGoogleSignIn();
    } catch (err) {
      setAdminSyncAuthError(
        err instanceof Error && err.message.includes('popup-closed')
          ? 'Sign-in window was closed before completing.'
          : 'Could not complete Google Sign-In. Please allow popups and try again.',
      );
    } finally {
      setAdminSyncAuthLoading(false);
    }
  };

  // Reply state
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Facebook Pixel state
  const [pixelIdDraft, setPixelIdDraft] = useState(settings.facebookPixelId);
  const [pixelEnabledDraft, setPixelEnabledDraft] = useState(settings.facebookPixelEnabled);
  const [pixelFeedback, setPixelFeedback] = useState<string | null>(null);

  // Shop Name, Courier & Security Password draft
  const [settingsDraft, setSettingsDraft] = useState<StoreSettings>(settings);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwMessage, setPwMessage] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  // Promo code creation form state
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoDiscountType, setPromoDiscountType] = useState<DiscountType>('percentage');
  const [promoValue, setPromoValue] = useState('15');
  const [promoMinOrder, setPromoMinOrder] = useState('500');
  const [promoMaxDiscount, setPromoMaxDiscount] = useState('');
  const [promoUsageLimit, setPromoUsageLimit] = useState('');
  const [promoExpiry, setPromoExpiry] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [promoNotice, setPromoNotice] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  useEffect(() => {
    setSettingsDraft(settings);
    setPixelIdDraft(settings.facebookPixelId);
    setPixelEnabledDraft(settings.facebookPixelEnabled);
  }, [settings]);

  const grossRevenue = orders
    .filter((o) => o.status !== 'Cancelled')
    .reduce((sum, o) => sum + o.total, 0);
  const lowStockProducts = products.filter((p) => p.stockCount <= 10);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = productCatFilter === 'all' || p.category === productCatFilter;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [products, productSearch, productCatFilter]);

  const filteredOrders = useMemo(() => {
    return orders.filter(
      (o) => orderStatusFilter === 'all' || o.status === orderStatusFilter,
    );
  }, [orders, orderStatusFilter]);

  const processImageDataUrlToFrame = (rawDataUrl: string) => {
    const img = new Image();
    img.onload = () => {
      try {
        const FRAME_SIZE = 800;
        const PROBE_MAX = 1200;
        const probeScale = Math.min(1, PROBE_MAX / Math.max(img.width, img.height, 1));
        const probeW = Math.max(1, Math.round(img.width * probeScale));
        const probeH = Math.max(1, Math.round(img.height * probeScale));

        const probeCanvas = document.createElement('canvas');
        probeCanvas.width = probeW;
        probeCanvas.height = probeH;
        const probeCtx = probeCanvas.getContext('2d');
        if (!probeCtx) {
          setImageSrc(rawDataUrl);
          return;
        }
        probeCtx.imageSmoothingEnabled = true;
        probeCtx.imageSmoothingQuality = 'high';
        probeCtx.drawImage(img, 0, 0, probeW, probeH);

        // Auto-trim uniform transparent or pure-white outer padding so products never look tiny
        let cropX = 0;
        let cropY = 0;
        let cropW = probeW;
        let cropH = probeH;
        try {
          const {data} = probeCtx.getImageData(0, 0, probeW, probeH);
          const corners = [
            0,
            (probeW - 1) * 4,
            (probeH - 1) * probeW * 4,
            ((probeH - 1) * probeW + (probeW - 1)) * 4,
          ];
          const isTransparentBg = corners.every((idx) => data[idx + 3] < 20);
          const isWhiteBg = corners.every(
            (idx) =>
              data[idx + 3] > 235 &&
              data[idx] >= 244 &&
              data[idx + 1] >= 244 &&
              data[idx + 2] >= 244,
          );

          if (isTransparentBg || isWhiteBg) {
            let minX = probeW;
            let minY = probeH;
            let maxX = -1;
            let maxY = -1;
            for (let y = 0; y < probeH; y += 2) {
              for (let x = 0; x < probeW; x += 2) {
                const i = (y * probeW + x) * 4;
                const a = data[i + 3];
                const isFg = isTransparentBg
                  ? a >= 20
                  : a >= 20 &&
                    (data[i] < 240 || data[i + 1] < 240 || data[i + 2] < 240);
                if (isFg) {
                  if (x < minX) minX = x;
                  if (x > maxX) maxX = x;
                  if (y < minY) minY = y;
                  if (y > maxY) maxY = y;
                }
              }
            }
            if (maxX > minX + 8 && maxY > minY + 8) {
              cropX = Math.max(0, minX - 4);
              cropY = Math.max(0, minY - 4);
              cropW = Math.min(probeW - cropX, maxX - minX + 8);
              cropH = Math.min(probeH - cropY, maxY - minY + 8);
            }
          }
        } catch {}

        // Fit centered into uniform 800x800 pure white frame (scales both small & large images)
        const canvas = document.createElement('canvas');
        canvas.width = FRAME_SIZE;
        canvas.height = FRAME_SIZE;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, FRAME_SIZE, FRAME_SIZE);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          const innerBox = 744;
          const fitScale = Math.min(innerBox / cropW, innerBox / cropH);
          const drawW = Math.max(1, Math.round(cropW * fitScale));
          const drawH = Math.max(1, Math.round(cropH * fitScale));
          const drawX = Math.round((FRAME_SIZE - drawW) / 2);
          const drawY = Math.round((FRAME_SIZE - drawH) / 2);

          ctx.drawImage(probeCanvas, cropX, cropY, cropW, cropH, drawX, drawY, drawW, drawH);
          setImageSrc(canvas.toDataURL('image/jpeg', 0.86));
          return;
        }
      } catch {}
      setImageSrc(rawDataUrl);
    };
    img.onerror = () => setImageSrc(rawDataUrl);
    img.src = rawDataUrl;
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPickedDriveFileName(null);
    setDrivePickerError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      processImageDataUrlToFrame(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleConnectGoogleForPicker = async () => {
    setDrivePickerError(null);
    setDrivePickerLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setDrivePickerError(
        err instanceof Error && err.message.includes('popup-closed')
          ? 'Sign-in window was closed before completing.'
          : 'Could not connect Google Drive. Please allow popups and try again.',
      );
    } finally {
      setDrivePickerLoading(false);
    }
  };

  const handlePickImageFromDrive = async () => {
    setDrivePickerError(null);
    const token = workspaceToken ?? getWorkspaceAccessToken();
    if (!token) {
      await handleConnectGoogleForPicker();
      return;
    }
    setDrivePickerLoading(true);
    try {
      const picked = await openGooglePicker(token, {
        imagesOnly: true,
        title: 'Pick Product Image from Google Drive',
      });
      if (!picked || !picked.id) return;
      if (!picked.mimeType.startsWith('image/')) {
        setDrivePickerError(`"${picked.name}" is not an image file. Please select an image.`);
        return;
      }
      const dataUrl = await fetchDriveFileAsDataUrl(picked.id, token);
      processImageDataUrlToFrame(dataUrl);
      setPickedDriveFileName(picked.name);
    } catch (err) {
      setDrivePickerError(
        err instanceof Error ? err.message : 'Unable to import image from Google Drive.',
      );
    } finally {
      setDrivePickerLoading(false);
    }
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(price);
    const numericOriginal = originalPrice ? Number(originalPrice) : undefined;
    const numericStock = Math.max(0, Number(stockCount) || 0);
    if (!title.trim() || !numericPrice || numericPrice <= 0) return;

    const catInfo = CATEGORIES.find((c) => c.id === category);
    const discountPercent =
      numericOriginal && numericOriginal > numericPrice
        ? Math.round(((numericOriginal - numericPrice) / numericOriginal) * 100)
        : undefined;

    const parsedHighlights = highlightsRaw
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const parsedOptions = optionsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((label) => ({label, priceDelta: 0}));

    const newProduct: Product = {
      id: `prod-${Date.now()}`,
      sku: sku.trim().toUpperCase() || `P0${Math.floor(200 + Math.random() * 700)}`,
      name: title.trim(),
      brand: brand.trim() || settings.shopName,
      sellerName: settings.shopName,
      category,
      categoryLabel: catInfo?.label ?? 'General',
      price: numericPrice,
      originalPrice: numericOriginal,
      discountPercent,
      rating: 5.0,
      reviewCount: 1,
      stockCount: numericStock,
      imageSrc: imageSrc.trim() || undefined,
      visualVariant: imageSrc.trim() ? undefined : visualVariant,
      isFlashSale,
      primeEligible,
      deliveryType,
      stockStatus: numericStock > 10 ? 'In Stock' : numericStock > 0 ? 'Low Stock' : 'Out of Stock',
      description:
        description.trim() ||
        'Direct seller-uploaded item quality checked and backed by 7-day easy exchange.',
      highlights:
        parsedHighlights.length > 0
          ? parsedHighlights
          : ['100% Authentic Product', 'Quality checked before dispatch'],
      options: parsedOptions.length > 0 ? parsedOptions : undefined,
    };

    onAddProduct(newProduct);
    setTitle('');
    setSku(`P0${Math.floor(200 + Math.random() * 700)}`);
    setBrand('');
    setPrice('');
    setOriginalPrice('');
    setStockCount('25');
    setDescription('');
    setHighlightsRaw('');
    setOptionsRaw('');
    setImageSrc('');
    setUploadNotice(`Published "${newProduct.name}" (${newProduct.sku}) to ${settings.shopName}.`);
    setTimeout(() => setUploadNotice(null), 4000);
  };

  const handleSaveInlinePrice = (product: Product) => {
    const parsed = Number(editingPriceVal);
    if (parsed > 0) {
      const discountPercent =
        product.originalPrice && product.originalPrice > parsed
          ? Math.round(((product.originalPrice - parsed) / product.originalPrice) * 100)
          : undefined;
      onUpdateProduct({...product, price: parsed, discountPercent});
    }
    setEditingPriceId(null);
  };

  const handleSavePixel = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pixelIdDraft.trim();
    if (pixelEnabledDraft && !isValidPixelId(cleaned)) {
      setPixelFeedback('Please enter a valid 8–20 digit numeric Meta / Facebook Pixel ID.');
      return;
    }
    const nextSettings: StoreSettings = {
      ...settings,
      facebookPixelId: cleaned,
      facebookPixelEnabled: pixelEnabledDraft,
    };
    onUpdateSettings(nextSettings);
    setSettingsDraft(nextSettings);
    if (pixelEnabledDraft && cleaned) {
      onTestPixel(cleaned);
      setPixelFeedback(`Facebook Pixel (${cleaned}) is active and PageView fired.`);
    } else {
      setPixelFeedback('Facebook Pixel settings saved.');
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw.trim().length < 4) {
      setPwMessage({type: 'err', text: 'New password must be at least 4 characters.'});
      return;
    }
    if (newPw !== confirmPw) {
      setPwMessage({type: 'err', text: 'New passwords do not match.'});
      return;
    }
    const result = await onChangeAdminPassword(currentPw, newPw.trim());
    if (result.ok) {
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setPwMessage({type: 'ok', text: 'Admin password updated securely.'});
    } else {
      setPwMessage({
        type: 'err',
        text: result.error || 'Current admin password is incorrect.',
      });
    }
  };

  const handleCreatePromoCode = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = promoCodeInput.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const numericVal = Number(promoValue);
    const numericMin = Math.max(0, Number(promoMinOrder) || 0);
    const numericMax = promoMaxDiscount.trim() ? Math.max(1, Number(promoMaxDiscount)) : undefined;
    const numericLimit = promoUsageLimit.trim() ? Math.max(1, Math.floor(Number(promoUsageLimit))) : undefined;

    if (normalized.length < 3) {
      setPromoNotice({type: 'err', text: 'Promo code must be at least 3 letters/numbers (e.g. SAVE15).'});
      return;
    }
    if (promoCodes.some((p) => p.code.toUpperCase() === normalized)) {
      setPromoNotice({type: 'err', text: `Coupon "${normalized}" already exists.`});
      return;
    }
    if (!numericVal || numericVal <= 0) {
      setPromoNotice({type: 'err', text: 'Please enter a valid discount value greater than 0.'});
      return;
    }
    if (promoDiscountType === 'percentage' && numericVal > 100) {
      setPromoNotice({type: 'err', text: 'Percentage discount cannot exceed 100%.'});
      return;
    }

    const defaultDesc =
      promoDiscountType === 'percentage'
        ? `${numericVal}% off${numericMin > 0 ? ` on orders ৳${numericMin.toLocaleString()}+` : ''}`
        : `৳${numericVal.toLocaleString()} instant discount${numericMin > 0 ? ` on orders ৳${numericMin.toLocaleString()}+` : ''}`;

    const newPromo: PromoCode = {
      id: `promo-${Date.now()}`,
      code: normalized,
      description: promoDesc.trim() || defaultDesc,
      discountType: promoDiscountType,
      discountValue: numericVal,
      minOrderAmount: numericMin,
      maxDiscountAmount: promoDiscountType === 'percentage' ? numericMax : undefined,
      usageLimit: numericLimit,
      usedCount: 0,
      expiresAt: promoExpiry || undefined,
      isActive: true,
    };

    onAddPromoCode(newPromo);
    setPromoCodeInput('');
    setPromoValue('15');
    setPromoMinOrder('500');
    setPromoMaxDiscount('');
    setPromoUsageLimit('');
    setPromoExpiry('');
    setPromoDesc('');
    setPromoNotice({type: 'ok', text: `Coupon "${normalized}" created and active at checkout.`});
    setTimeout(() => setPromoNotice(null), 4000);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-3 sm:px-6 py-4 sm:py-6">
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 pb-4 sm:pb-5 mb-4 sm:mb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {settings.shopName} Seller Center / Protected Admin Console
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            Admin &amp; Seller Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-800">
            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600" />
            <span className="tabular-nums">{liveVisitors.length} Live</span>
          </div>

          {onRefreshOrders && (
            <button
              type="button"
              onClick={onRefreshOrders}
              disabled={isRefreshingOrders}
              aria-label="Sync live orders"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isRefreshingOrders ? 'animate-spin text-[#D90479]' : ''}`}
              />
              <span>Sync</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 bg-[#D90479] hover:bg-[#B80366] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Upload Product</span>
          </button>

          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Storefront</span>
          </button>

          <button
            type="button"
            onClick={onLockAndExit}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 bg-[#0D2B4E] hover:bg-[#091F3A] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>Lock</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Sidebar Navigation (Horizontal Scroll Tabs on Mobile, Vertical Sidebar on Desktop) */}
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-1.5 lg:p-2 flex lg:flex-col gap-1.5 lg:gap-1 overflow-x-auto">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`shrink-0 lg:w-full flex items-center justify-between gap-2 px-3 lg:px-3.5 py-2 lg:py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#0D2B4E] text-white'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2 lg:gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="lg:truncate">{item.label}</span>
                </span>
                {item.id === 'orders' && (
                  <span
                    className={`text-xs font-mono tabular-nums px-1.5 py-0.5 rounded ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {orders.length}
                  </span>
                )}
                {item.id === 'products' && (
                  <span
                    className={`text-xs font-mono tabular-nums px-1.5 py-0.5 rounded ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {products.length}
                  </span>
                )}
                {item.id === 'promos' && (
                  <span
                    className={`text-xs font-mono tabular-nums px-1.5 py-0.5 rounded ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {promoCodes.filter((c) => c.isActive).length}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Main Workspace Viewport */}
        <div className="lg:col-span-9 space-y-5 sm:space-y-6 min-w-0">
          {!firebaseAdminSignedIn && onAdminGoogleSignIn && (activeTab === 'overview' || activeTab === 'orders' || activeTab === 'pixel') && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <Cloud className="w-4 h-4" />
                </span>
                <div className="space-y-0.5">
                  <h2 className="text-sm font-bold text-slate-900">
                    Sign in with Admin Google Account to Sync Orders Across Mobiles
                  </h2>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {signedInEmail
                      ? `Currently signed in as ${signedInEmail}. Please sign in with the store admin email (tanvirking5020@gmail.com) to load orders placed from other mobile phones.`
                      : 'Sign in with your store admin Google account (tanvirking5020@gmail.com) on this phone to view orders placed from all other mobile devices in real time.'}
                  </p>
                  {adminSyncAuthError && (
                    <p className="text-xs font-medium text-rose-600 pt-1">
                      {adminSyncAuthError}
                    </p>
                  )}
                </div>
              </div>
              <div className="shrink-0">
                <GoogleSignInButton
                  onClick={handleAdminCloudSyncSignIn}
                  disabled={adminSyncAuthLoading}
                  label={adminSyncAuthLoading ? 'Signing in...' : 'Sign in with Google'}
                  className="w-full sm:w-auto py-2 px-4 text-xs"
                />
              </div>
            </div>
          )}

          {activeTab === 'overview' && (
            <div className="space-y-5 sm:space-y-6">
              {/* KPI Cards including Live Visitors */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 sm:gap-3.5">
                <div className="bg-white border border-emerald-200 rounded-xl p-3.5 sm:p-4">
                  <div className="flex items-center justify-between text-xs font-medium text-emerald-700">
                    <span>Live Visitors</span>
                    <Activity className="w-3.5 h-3.5" />
                  </div>
                  <p className="text-xl sm:text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
                    {liveVisitors.length}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4">
                  <p className="text-xs font-medium text-slate-500">Gross Revenue</p>
                  <p className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                    ৳{grossRevenue.toLocaleString()}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4">
                  <p className="text-xs font-medium text-slate-500">Total Orders</p>
                  <p className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                    {orders.length}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4">
                  <p className="text-xs font-medium text-slate-500">Live Products</p>
                  <p className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                    {products.length}
                  </p>
                </div>
                <div className="col-span-2 md:col-span-1 bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4">
                  <p className="text-xs font-medium text-slate-500">Low Stock</p>
                  <p className="text-xl sm:text-2xl font-extrabold text-amber-600 tabular-nums mt-1">
                    {lowStockProducts.length}
                  </p>
                </div>
              </div>

              {/* Real-Time Live Visitors Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Eye className="w-4 h-4 text-[#D90479]" />
                    <h2 className="text-base font-bold text-slate-900">
                      Live Visitors on {settings.shopName}
                    </h2>
                  </div>
                  <span className="text-xs font-medium text-slate-500 tabular-nums">
                    {liveVisitors.length} active session{liveVisitors.length === 1 ? '' : 's'} right now
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Visitor Session</th>
                        <th className="py-2.5 px-4 font-semibold">Viewing Page</th>
                        <th className="py-2.5 px-4 font-semibold">Delivery Zone</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {liveVisitors.map((vis) => (
                        <tr key={vis.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-mono text-slate-800">{vis.id}</td>
                          <td className="py-2.5 px-4 font-medium text-slate-900">{vis.page}</td>
                          <td className="py-2.5 px-4 text-slate-600">{vis.zone}</td>
                          <td className="py-2.5 px-4 text-right font-semibold text-emerald-700">
                            Active Now
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Category Catalog Distribution */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">Inventory by Category</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('products')}
                    className="text-xs font-semibold text-[#D90479] hover:underline cursor-pointer"
                  >
                    Manage Inventory
                  </button>
                </div>
                <div className="space-y-3">
                  {CATEGORIES.map((cat) => {
                    const items = products.filter((p) => p.category === cat.id);
                    const totalUnits = items.reduce((s, p) => s + p.stockCount, 0);
                    const pct = Math.min(
                      100,
                      Math.round((items.length / Math.max(1, products.length)) * 100),
                    );
                    return (
                      <div key={cat.id} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-slate-800">{cat.label}</span>
                          <span className="text-slate-500 tabular-nums">
                            {items.length} SKUs · {totalUnits} units in stock
                          </span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#0D2B4E] rounded-full"
                            style={{width: `${Math.max(6, pct)}%`}}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Recent Orders Snapshot */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">Recent Customer Orders</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="text-xs font-semibold text-[#D90479] hover:underline cursor-pointer"
                  >
                    View All Orders
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Order ID</th>
                        <th className="py-2.5 px-4 font-semibold">Customer</th>
                        <th className="py-2.5 px-4 font-semibold">Zone</th>
                        <th className="py-2.5 px-4 font-semibold">Status</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orders.slice(0, 5).map((order) => (
                        <tr key={order.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                            {order.id}
                          </td>
                          <td className="py-2.5 px-4 text-slate-700">{order.customerName}</td>
                          <td className="py-2.5 px-4 text-slate-600">
                            {order.deliveryArea === 'inside_dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'}
                          </td>
                          <td className="py-2.5 px-4 font-medium text-slate-800">{order.status}</td>
                          <td className="py-2.5 px-4 text-right font-bold tabular-nums text-slate-900">
                            ৳{order.total.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'upload' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
              <div className="mb-5 pb-4 border-b border-slate-200">
                <h2 className="text-lg font-bold text-slate-900">
                  Upload New Product to {settings.shopName}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Products published here immediately appear in the live catalog, search, and Flash Sale sections.
                </p>
              </div>

              {uploadNotice && (
                <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{uploadNotice}</span>
                </div>
              )}

              <form onSubmit={handleCreateProduct} className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                  <div className="md:col-span-4 space-y-3">
                    <div className="aspect-square rounded-xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center p-3">
                      <ProductVisual
                        imageSrc={imageSrc || undefined}
                        visualVariant={imageSrc ? undefined : visualVariant}
                        alt={title || 'Product preview'}
                        className="object-contain"
                      />
                    </div>

                    <label className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer transition-colors">
                      <Upload className="w-4 h-4" />
                      <span>Upload Image File</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageFileChange}
                        className="hidden"
                      />
                    </label>

                    {!workspaceToken ? (
                      <GoogleSignInButton
                        onClick={handleConnectGoogleForPicker}
                        disabled={drivePickerLoading}
                        label={drivePickerLoading ? 'Connecting...' : 'Sign in with Google'}
                        className="w-full py-2 text-xs"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={handlePickImageFromDrive}
                        disabled={drivePickerLoading}
                        className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 bg-[#0D2B4E] hover:bg-[#091F3A] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
                      >
                        <FolderOpen className="w-4 h-4" />
                        <span>
                          {drivePickerLoading ? 'Opening Google Picker...' : 'Pick Image from Google Drive'}
                        </span>
                      </button>
                    )}

                    {pickedDriveFileName && (
                      <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 text-center truncate">
                        Imported from Drive: {pickedDriveFileName}
                      </p>
                    )}

                    {drivePickerError && (
                      <p className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 text-center">
                        {drivePickerError}
                      </p>
                    )}

                    <p className="text-[11px] text-slate-400 text-center">
                      Auto-adjusted to fit product frame (800×800)
                    </p>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Or Choose Studio Preset Visual
                      </label>
                      <select
                        value={visualVariant}
                        onChange={(e) => {
                          setImageSrc('');
                          setVisualVariant(e.target.value as VisualVariant);
                        }}
                        className="w-full px-2.5 py-1.5 text-base sm:text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="almonds">Organic Almonds Jar</option>
                        <option value="dates">Organic Dates Bowl</option>
                        <option value="grocery">Grocery Produce Basket</option>
                        <option value="handbag">Leather Satchel</option>
                        <option value="cream-jar">Skincare Cream Jar</option>
                        <option value="wall-connector">65W GaN Wall Charger</option>
                        <option value="badminton">Badminton Racket</option>
                        <option value="dumbbells">Hex Dumbbells</option>
                        <option value="loafers">Suede Loafers</option>
                        <option value="supplement">Nutrition Supplement Tub</option>
                        <option value="cabinet">Walnut Cabinet</option>
                        <option value="kitchen">Kitchen Cutting Board &amp; Utensils</option>
                        <option value="mens-fashion">Men&apos;s Leather Belt</option>
                        <option value="mother-baby">Baby Feeding Bottle</option>
                        <option value="sports">Match Football</option>
                        <option value="toys">Plush Lamb Toy</option>
                        <option value="watch-gold">Heritage Gold Watch</option>
                        <option value="womens-fashion">Women&apos;s Knit &amp; Skirt Set</option>
                      </select>
                    </div>
                  </div>

                  <div className="md:col-span-8 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Product Title *
                        </label>
                        <input
                          type="text"
                          required
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="e.g. Organic Honey 500g (সুন্দরবনের মধু)"
                          className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Product Code (SKU) *
                        </label>
                        <input
                          type="text"
                          required
                          value={sku}
                          onChange={(e) => setSku(e.target.value)}
                          placeholder="P0201"
                          className="w-full px-3 py-2 text-base sm:text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Category *
                        </label>
                        <select
                          value={category}
                          onChange={(e) =>
                            setCategory(e.target.value as Exclude<CategoryId, 'all'>)
                          }
                          className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#D90479]"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Brand / Seller Label
                        </label>
                        <input
                          type="text"
                          value={brand}
                          onChange={(e) => setBrand(e.target.value)}
                          placeholder="e.g. Organic Shop"
                          className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Selling Price (৳) *
                        </label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={price}
                          onChange={(e) => setPrice(e.target.value)}
                          placeholder="1500"
                          className="w-full px-3 py-2 text-base sm:text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Original Price (৳)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={originalPrice}
                          onChange={(e) => setOriginalPrice(e.target.value)}
                          placeholder="2000"
                          className="w-full px-3 py-2 text-base sm:text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Initial Stock Qty *
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={stockCount}
                          onChange={(e) => setStockCount(e.target.value)}
                          className="w-full px-3 py-2 text-base sm:text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Description
                      </label>
                      <textarea
                        rows={2}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Describe material, origin, weight, or key benefits..."
                        className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Bullet Highlights (one per line)
                        </label>
                        <textarea
                          rows={2}
                          value={highlightsRaw}
                          onChange={(e) => setHighlightsRaw(e.target.value)}
                          placeholder={'100% Pure Harvest\nSealed Glass Jar'}
                          className="w-full px-3 py-2 text-base sm:text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Product Delivery Option
                        </label>
                        <select
                          value={deliveryType}
                          onChange={(e) =>
                            setDeliveryType(e.target.value as 'paid' | 'free')
                          }
                          className="w-full px-3 py-2 text-base sm:text-xs font-semibold border border-slate-300 rounded-lg bg-white mb-2.5 focus:outline-none focus:border-[#D90479]"
                        >
                          <option value="paid">
                            Paid Delivery (Unfree — ৳{settings.insideDhakaFee} / ৳{settings.outsideDhakaFee})
                          </option>
                          <option value="free">Free Delivery (৳0)</option>
                        </select>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Variants (comma separated)
                        </label>
                        <input
                          type="text"
                          value={optionsRaw}
                          onChange={(e) => setOptionsRaw(e.target.value)}
                          placeholder="500g Pack, 1kg Jar"
                          className="w-full px-3 py-2 text-base sm:text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                        />
                        <div className="flex flex-wrap gap-4 mt-3">
                          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isFlashSale}
                              onChange={(e) => setIsFlashSale(e.target.checked)}
                              className="accent-[#D90479]"
                            />
                            <span>Feature in Flash Sale</span>
                          </label>
                          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={primeEligible}
                              onChange={(e) => setPrimeEligible(e.target.checked)}
                              className="accent-[#0D2B4E]"
                            />
                            <span>Fast Dispatch Badge</span>
                          </label>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        className="px-6 py-2.5 bg-[#D90479] hover:bg-[#B80366] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        Publish Product Now
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'products' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Filter by name, SKU, or brand..."
                    className="w-full pl-9 pr-3 py-1.5 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                  />
                </div>
                <select
                  value={productCatFilter}
                  onChange={(e) => setProductCatFilter(e.target.value as CategoryId)}
                  className="w-full sm:w-auto px-3 py-1.5 text-base sm:text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All Categories</option>
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">SKU &amp; Product</th>
                      <th className="py-2.5 px-4 font-semibold">Category</th>
                      <th className="py-2.5 px-4 font-semibold">Price (৳)</th>
                      <th className="py-2.5 px-4 font-semibold">Stock</th>
                      <th className="py-2.5 px-4 font-semibold">Delivery</th>
                      <th className="py-2.5 px-4 font-semibold">Flash Sale</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200 shrink-0 overflow-hidden p-1">
                              <ProductVisual
                                imageSrc={p.imageSrc}
                                visualVariant={p.visualVariant}
                                alt={p.name}
                                compact
                                className="object-contain"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate max-w-[210px]">
                                {p.name}
                              </p>
                              <p className="font-mono text-[11px] text-slate-400">
                                {p.sku} · {p.brand}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{p.categoryLabel}</td>
                        <td className="py-2.5 px-4">
                          {editingPriceId === p.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                value={editingPriceVal}
                                onChange={(e) => setEditingPriceVal(e.target.value)}
                                className="w-20 px-2 py-1 border border-[#D90479] rounded text-xs tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveInlinePrice(p)}
                                className="px-2 py-1 bg-[#D90479] text-white rounded text-[11px] font-semibold cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPriceId(p.id);
                                setEditingPriceVal(String(p.price));
                              }}
                              className="inline-flex items-center gap-1 font-bold text-slate-900 tabular-nums hover:text-[#D90479] cursor-pointer"
                            >
                              <span>৳{p.price.toLocaleString()}</span>
                              <Edit3 className="w-3 h-3 text-slate-400" />
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="inline-flex items-center border border-slate-200 rounded-md bg-white">
                            <button
                              type="button"
                              onClick={() => {
                                const next = Math.max(0, p.stockCount - 1);
                                onUpdateProduct({
                                  ...p,
                                  stockCount: next,
                                  stockStatus:
                                    next > 10 ? 'In Stock' : next > 0 ? 'Low Stock' : 'Out of Stock',
                                });
                              }}
                              className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                              aria-label="Decrease stock"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span
                              className={`w-8 text-center font-semibold tabular-nums ${
                                p.stockCount <= 10 ? 'text-amber-600' : 'text-slate-900'
                              }`}
                            >
                              {p.stockCount}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const next = p.stockCount + 1;
                                onUpdateProduct({
                                  ...p,
                                  stockCount: next,
                                  stockStatus: next > 10 ? 'In Stock' : 'Low Stock',
                                });
                              }}
                              className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                              aria-label="Increase stock"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateProduct({
                                ...p,
                                deliveryType: p.deliveryType === 'free' ? 'paid' : 'free',
                              })
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                              p.deliveryType === 'free'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {p.deliveryType === 'free' ? 'Free' : 'Paid (Unfree)'}
                          </button>
                        </td>
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateProduct({...p, isFlashSale: !p.isFlashSale})
                            }
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                              p.isFlashSale
                                ? 'bg-pink-50 text-[#D90479] border border-pink-200'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            <Zap className="w-3 h-3" />
                            <span>{p.isFlashSale ? 'Active' : 'Off'}</span>
                          </button>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteProduct(p.id)}
                            aria-label={`Delete ${p.name}`}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-5">
              <GoogleSheetsOrderSync orders={orders} shopName={settings.shopName} />
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-base font-bold text-slate-900">
                    Order Fulfillment Queue
                  </h2>
                  {onRefreshOrders && (
                    <button
                      type="button"
                      onClick={onRefreshOrders}
                      disabled={isRefreshingOrders}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 hover:border-[#D90479] text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${isRefreshingOrders ? 'animate-spin' : ''}`} />
                      <span>{isRefreshingOrders ? 'Syncing...' : 'Refresh'}</span>
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    ['all', 'Confirmed', 'Packing', 'Out for Delivery', 'Delivered', 'Cancelled'] as const
                  ).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                        orderStatusFilter === st
                          ? 'bg-[#0D2B4E] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st === 'all' ? 'All' : st}
                    </button>
                  ))}
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No orders matching this filter yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredOrders.map((order) => (
                    <div
                      key={order.id}
                      className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-sm text-slate-900">
                            {order.id}
                          </span>
                          <span className="text-xs text-slate-400">· {order.createdAt}</span>
                          <span className="text-xs font-medium text-slate-700">
                            · {order.paymentMethod === 'prepay' ? 'Pre-paid' : 'Cash on Delivery'}
                          </span>
                          {order.promoCode && (
                            <span className="text-[11px] font-mono font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                              {order.promoCode} (-৳{(order.promoDiscount ?? 0).toLocaleString()})
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-slate-800">
                          {order.customerName} ({order.phone})
                        </p>
                        <p className="text-xs text-slate-600">
                          {order.address}, {order.city} (
                          {order.deliveryArea === 'inside_dhaka'
                            ? `Inside Dhaka ৳${order.deliveryFee}`
                            : `Outside Dhaka ৳${order.deliveryFee}`}
                          )
                        </p>
                        <p className="text-xs text-slate-500 pt-0.5">
                          {(order.items ?? []).map((it) => `${it.quantity}× ${it.name}`).join(', ')}
                        </p>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                          <span className="text-xs text-slate-400 block">Total</span>
                          <span className="text-base font-extrabold text-[#D90479] tabular-nums">
                            ৳{order.total.toLocaleString()}
                          </span>
                        </div>

                        <select
                          value={order.status}
                          onChange={(e) =>
                            onUpdateOrderStatus(order.id, e.target.value as OrderStatus)
                          }
                          aria-label={`Update status for ${order.id}`}
                          className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-[#D90479] cursor-pointer"
                        >
                          <option value="Confirmed">Confirmed</option>
                          <option value="Packing">Packing</option>
                          <option value="Out for Delivery">Out for Delivery</option>
                          <option value="Delivered">Delivered</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              </div>
            </div>
          )}

          {activeTab === 'promos' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
                <div className="pb-4 border-b border-slate-200">
                  <h2 className="text-lg font-bold text-slate-900">
                    Create Promo Code &amp; Discount Coupon
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Create percentage or flat Taka discount coupons that customers can apply in the Cart &amp; Checkout drawer.
                  </p>
                </div>

                {promoNotice && (
                  <div
                    className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                      promoNotice.type === 'ok'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{promoNotice.text}</span>
                  </div>
                )}

                <form onSubmit={handleCreatePromoCode} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Coupon Code *
                    </label>
                    <input
                      type="text"
                      required
                      value={promoCodeInput}
                      onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                      placeholder="e.g. EID20"
                      className="w-full px-3 py-2 text-base sm:text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Discount Type *
                    </label>
                    <select
                      value={promoDiscountType}
                      onChange={(e) => setPromoDiscountType(e.target.value as DiscountType)}
                      className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#D90479]"
                    >
                      <option value="percentage">Percentage (%)</option>
                      <option value="fixed">Fixed Amount (৳)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {promoDiscountType === 'percentage' ? 'Discount (%) *' : 'Discount Amount (৳) *'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={promoDiscountType === 'percentage' ? 100 : undefined}
                      required
                      value={promoValue}
                      onChange={(e) => setPromoValue(e.target.value)}
                      className="w-full px-3 py-2 text-base sm:text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Min Order Subtotal (৳)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={promoMinOrder}
                      onChange={(e) => setPromoMinOrder(e.target.value)}
                      placeholder="0"
                      className="w-full px-3 py-2 text-base sm:text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Max Discount Cap (৳)
                    </label>
                    <input
                      type="number"
                      min={1}
                      disabled={promoDiscountType === 'fixed'}
                      value={promoMaxDiscount}
                      onChange={(e) => setPromoMaxDiscount(e.target.value)}
                      placeholder={promoDiscountType === 'fixed' ? 'N/A for fixed' : 'Optional cap'}
                      className="w-full px-3 py-2 text-base sm:text-sm tabular-nums border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:border-[#D90479]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Max Uses (Optional)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={promoUsageLimit}
                      onChange={(e) => setPromoUsageLimit(e.target.value)}
                      placeholder="Unlimited"
                      className="w-full px-3 py-2 text-base sm:text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Expiry Date (Optional)
                    </label>
                    <input
                      type="date"
                      value={promoExpiry}
                      onChange={(e) => setPromoExpiry(e.target.value)}
                      className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Short Description (Shown to Shoppers)
                    </label>
                    <input
                      type="text"
                      value={promoDesc}
                      onChange={(e) => setPromoDesc(e.target.value)}
                      placeholder="e.g. 15% off Festive offer on orders ৳500+"
                      className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                    />
                  </div>

                  <div className="sm:col-span-3 pt-1">
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-[#D90479] hover:bg-[#B80366] text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Create Promo Code
                    </button>
                  </div>
                </form>
              </div>

              {/* Active & Existing Coupons List */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                  <h3 className="text-base font-bold text-slate-900">
                    All Discount Coupons ({promoCodes.length})
                  </h3>
                  <span className="text-xs text-slate-500">
                    {promoCodes.filter((c) => c.isActive).length} active
                  </span>
                </div>

                {promoCodes.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    No promo codes created yet. Add one above to offer discounts at checkout.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-4 font-semibold">Code</th>
                          <th className="py-2.5 px-4 font-semibold">Discount</th>
                          <th className="py-2.5 px-4 font-semibold">Min Spend</th>
                          <th className="py-2.5 px-4 font-semibold">Usage</th>
                          <th className="py-2.5 px-4 font-semibold">Expiry</th>
                          <th className="py-2.5 px-4 font-semibold">Status</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {promoCodes.map((coupon) => {
                          const today = new Date().toISOString().slice(0, 10);
                          const isExpired = Boolean(coupon.expiresAt && coupon.expiresAt < today);
                          const isLimitHit = Boolean(
                            coupon.usageLimit && coupon.usedCount >= coupon.usageLimit,
                          );
                          return (
                            <tr key={coupon.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4">
                                <span className="inline-block font-mono font-bold text-slate-900 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                                  {coupon.code}
                                </span>
                                <p className="text-[11px] text-slate-500 mt-1 max-w-[220px] truncate">
                                  {coupon.description}
                                </p>
                              </td>
                              <td className="py-3 px-4 font-semibold text-[#D90479] tabular-nums whitespace-nowrap">
                                {coupon.discountType === 'percentage'
                                  ? `${coupon.discountValue}% OFF`
                                  : `৳${coupon.discountValue.toLocaleString()} OFF`}
                                {coupon.maxDiscountAmount && (
                                  <span className="block text-[11px] font-normal text-slate-500">
                                    Max ৳{coupon.maxDiscountAmount.toLocaleString()}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 tabular-nums text-slate-700 whitespace-nowrap">
                                {coupon.minOrderAmount > 0
                                  ? `৳${coupon.minOrderAmount.toLocaleString()}`
                                  : 'None'}
                              </td>
                              <td className="py-3 px-4 tabular-nums text-slate-700 whitespace-nowrap">
                                {coupon.usedCount}
                                {coupon.usageLimit ? ` / ${coupon.usageLimit}` : ' uses'}
                              </td>
                              <td className="py-3 px-4 tabular-nums text-slate-600 whitespace-nowrap">
                                {coupon.expiresAt ? (
                                  <span className={isExpired ? 'text-rose-600 font-semibold' : ''}>
                                    {coupon.expiresAt}
                                    {isExpired ? ' (Expired)' : ''}
                                  </span>
                                ) : (
                                  'No expiry'
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <button
                                  type="button"
                                  onClick={() => onTogglePromoCode(coupon.id)}
                                  className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer whitespace-nowrap ${
                                    coupon.isActive && !isExpired && !isLimitHit
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-slate-100 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  {isExpired
                                    ? 'Expired'
                                    : isLimitHit
                                      ? 'Limit Reached'
                                      : coupon.isActive
                                        ? 'Active'
                                        : 'Paused'}
                                </button>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => onDeletePromoCode(coupon.id)}
                                  aria-label={`Delete coupon ${coupon.code}`}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'categories' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Admin Panel Categories &amp; Flash Sale Roster
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Storefront product categories and active Flash Sale promotions.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {CATEGORIES.map((cat) => {
                  const catItems = products.filter((p) => p.category === cat.id);
                  const flashCount = catItems.filter((p) => p.isFlashSale).length;
                  return (
                    <div
                      key={cat.id}
                      className="border border-slate-200 rounded-xl p-4 flex items-center justify-between"
                    >
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{cat.label}</h3>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {catItems.length} Products · {flashCount} in Flash Sale
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setProductCatFilter(cat.id);
                          setActiveTab('products');
                        }}
                        className="text-xs font-semibold text-[#D90479] hover:underline cursor-pointer"
                      >
                        Manage
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'pixel' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Meta / Facebook Pixel Integration
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Automatically fires <span className="font-mono">PageView</span>,{' '}
                      <span className="font-mono">ViewContent</span>,{' '}
                      <span className="font-mono">AddToCart</span>,{' '}
                      <span className="font-mono">InitiateCheckout</span>, and{' '}
                      <span className="font-mono">Purchase</span> events.
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold px-3 py-1 rounded-md border ${
                      settings.facebookPixelEnabled && isValidPixelId(settings.facebookPixelId)
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {settings.facebookPixelEnabled && isValidPixelId(settings.facebookPixelId)
                      ? 'Pixel Active'
                      : 'Pixel Inactive'}
                  </span>
                </div>

                <form onSubmit={handleSavePixel} className="space-y-4 max-w-lg">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Facebook Pixel ID
                    </label>
                    <input
                      type="text"
                      value={pixelIdDraft}
                      onChange={(e) => setPixelIdDraft(e.target.value)}
                      placeholder="e.g. 123456789012345"
                      className="w-full px-3.5 py-2 text-base sm:text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                    />
                  </div>

                  <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pixelEnabledDraft}
                      onChange={(e) => setPixelEnabledDraft(e.target.checked)}
                      className="w-4 h-4 accent-[#D90479]"
                    />
                    <span>Enable Facebook Pixel Tracking on Storefront</span>
                  </label>

                  {pixelFeedback && (
                    <p className="text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      {pixelFeedback}
                    </p>
                  )}

                  <div className="pt-1">
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-[#D90479] hover:bg-[#B80366] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      Save &amp; Verify Pixel
                    </button>
                  </div>
                </form>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Recent Tracked Pixel Events
                </h3>
                {pixelLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No Pixel events fired in this session yet. Enable a valid Pixel ID and browse or add items to cart to see live events here.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {pixelLogs.slice(0, 8).map((log) => (
                      <div key={log.id} className="py-2 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono font-bold text-[#0D2B4E]">
                            {log.eventName}
                          </span>
                          <span className="text-slate-600 truncate">{log.details}</span>
                        </div>
                        <span className="text-slate-400 tabular-nums shrink-0">
                          {log.timestamp}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">
                Customer Reviews &amp; Seller Moderation
              </h2>
              <div className="divide-y divide-slate-100">
                {reviews.map((rev) => {
                  const prod = products.find((p) => p.id === rev.productId);
                  return (
                    <div key={rev.id} className="py-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs">
                          <span className="font-bold text-slate-900">{rev.author}</span>
                          <span className="text-slate-400"> on </span>
                          <span className="font-semibold text-[#0D2B4E]">
                            {prod?.name ?? rev.productId}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-xs font-semibold text-amber-600">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          <span>{rev.rating}/5</span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600">{rev.comment}</p>
                      {rev.adminReply ? (
                        <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
                          <strong>Your Reply:</strong> {rev.adminReply}
                        </p>
                      ) : (
                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={replyDrafts[rev.id] ?? ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({...prev, [rev.id]: e.target.value}))
                            }
                            placeholder="Write an official seller reply..."
                            className="flex-1 min-w-0 px-3 py-1.5 text-base sm:text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const text = (replyDrafts[rev.id] ?? '').trim();
                              if (!text) return;
                              onReplyReview(rev.id, text);
                              setReplyDrafts((prev) => ({...prev, [rev.id]: ''}));
                            }}
                            className="px-3 py-1.5 bg-[#0D2B4E] text-white text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            Reply
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="space-y-6">
              {/* Shop Name & Courier Settings */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
                  <Store className="w-4 h-4 text-[#D90479]" />
                  <h2 className="text-base font-bold text-slate-900">
                    Shop Branding &amp; Courier Settings
                  </h2>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onUpdateSettings({
                      ...settings,
                      shopName: settingsDraft.shopName.trim() || 'startup',
                      shopTagline: settingsDraft.shopTagline,
                      insideDhakaFee: settingsDraft.insideDhakaFee,
                      outsideDhakaFee: settingsDraft.outsideDhakaFee,
                      freeDeliveryThreshold: settingsDraft.freeDeliveryThreshold,
                      enableFreeDeliveryThreshold: settingsDraft.enableFreeDeliveryThreshold,
                      supportPhone: settingsDraft.supportPhone,
                      whatsappNumber: settingsDraft.whatsappNumber,
                    });
                    setSettingsSaved(true);
                    setTimeout(() => setSettingsSaved(false), 2500);
                  }}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Shop Name (শপের নাম) *
                    </label>
                    <input
                      type="text"
                      required
                      value={settingsDraft.shopName}
                      onChange={(e) =>
                        setSettingsDraft({...settingsDraft, shopName: e.target.value})
                      }
                      placeholder="e.g. Organic Shop"
                      className="w-full px-3 py-2 text-base sm:text-sm font-semibold border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Store Tagline
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.shopTagline}
                      onChange={(e) =>
                        setSettingsDraft({...settingsDraft, shopTagline: e.target.value})
                      }
                      className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Inside Dhaka Courier Fee (৳)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={settingsDraft.insideDhakaFee}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          insideDhakaFee: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-3 py-2 text-base sm:text-sm tabular-nums border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Outside Dhaka Courier Fee (৳)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={settingsDraft.outsideDhakaFee}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          outsideDhakaFee: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-3 py-2 text-base sm:text-sm tabular-nums border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Free Delivery Minimum Order (৳)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={settingsDraft.freeDeliveryThreshold}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          freeDeliveryThreshold: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-3 py-2 text-base sm:text-sm tabular-nums border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Order Hotline &amp; WhatsApp
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.supportPhone}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          supportPhone: e.target.value,
                          whatsappNumber: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settingsDraft.enableFreeDeliveryThreshold}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            enableFreeDeliveryThreshold: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-[#D90479]"
                      />
                      <span>
                        Auto-waive delivery charge when order subtotal reaches ৳
                        {settingsDraft.freeDeliveryThreshold.toLocaleString()}
                      </span>
                    </label>
                  </div>
                  <div className="sm:col-span-2 flex items-center gap-3 pt-2">
                    <button
                      type="submit"
                      className="px-5 py-2 bg-[#D90479] hover:bg-[#B80366] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      Save Branding &amp; Settings
                    </button>
                    {settingsSaved && (
                      <span className="text-xs font-semibold text-emerald-700">
                        Store branding &amp; settings updated!
                      </span>
                    )}
                  </div>
                </form>
              </div>

              {/* Admin Security Password */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
                  <KeyRound className="w-4 h-4 text-[#0D2B4E]" />
                  <h2 className="text-base font-bold text-slate-900">
                    Admin Panel Password Security
                  </h2>
                </div>

                <form onSubmit={handleUpdatePassword} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Current Password
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPw}
                      onChange={(e) => setCurrentPw(e.target.value)}
                      className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      required
                      value={confirmPw}
                      onChange={(e) => setConfirmPw(e.target.value)}
                      className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-3 flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="submit"
                      className="px-5 py-2 bg-[#0D2B4E] hover:bg-[#091F3A] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      Change Admin Password
                    </button>
                    {pwMessage && (
                      <span
                        className={`text-xs font-semibold ${
                          pwMessage.type === 'ok' ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {pwMessage.text}
                      </span>
                    )}
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
