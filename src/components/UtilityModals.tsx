import React, {useEffect, useState} from 'react';
import {
  ExternalLink,
  FileText,
  FolderOpen,
  Heart,
  HelpCircle,
  Lock,
  LogOut,
  PackageCheck,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {FAQS} from '../data/catalog';
import {
  getWorkspaceAccessToken,
  signInWithGoogle,
  subscribeWorkspaceAccessToken,
} from '../lib/firebase';
import {
  fetchDriveFileAsDataUrl,
  openGooglePicker,
  type PickedDriveFile,
} from '../lib/googlePicker';
import {OrderRecord, Product, StoreSettings, UserSession} from '../types/store';
import {GoogleSignInButton} from './GoogleSignInButton';
import {ProductVisual} from './ProductVisual';

interface UtilityModalsProps {
  activeModal: 'faq' | 'track' | 'auth' | 'wishlist' | 'admin-gate' | null;
  onClose: () => void;
  orders: OrderRecord[];
  products: Product[];
  wishlistIds: string[];
  settings: StoreSettings;
  user: UserSession | null;
  onSignOut: () => void;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
  onUnlockAdmin: (passwordAttempt: string) => Promise<boolean> | boolean;
}

export const UtilityModals: React.FC<UtilityModalsProps> = ({
  activeModal,
  onClose,
  orders,
  products,
  wishlistIds,
  settings,
  user,
  onSignOut,
  onToggleWishlist,
  onAddToCart,
  onSelectProduct,
  onUnlockAdmin,
}) => {
  const [orderQuery, setOrderQuery] = useState('');
  const [searchedOrder, setSearchedOrder] = useState<OrderRecord | null | 'not-found'>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);

  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(() =>
    getWorkspaceAccessToken(),
  );
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerError, setPickerError] = useState('');
  const [pickedFile, setPickedFile] = useState<PickedDriveFile | null>(null);
  const [pickedImagePreview, setPickedImagePreview] = useState<string | null>(null);

  const [adminPwInput, setAdminPwInput] = useState('');
  const [adminPwError, setAdminPwError] = useState('');
  const [adminLoading, setAdminLoading] = useState(false);

  useEffect(() => {
    return subscribeWorkspaceAccessToken((token) => {
      setWorkspaceToken(token);
      if (!token) {
        setPickedFile(null);
        setPickedImagePreview(null);
      }
    });
  }, []);

  useEffect(() => {
    setAdminPwInput('');
    setAdminPwError('');
    setAdminLoading(false);
    setAuthError('');
    setAuthLoading(false);
    setPickerError('');
    setSearchedOrder(null);
  }, [activeModal]);

  if (!activeModal) return null;

  const wishlistProducts = products.filter((p) => wishlistIds.includes(p.id));

  const handleTrackSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = orderQuery.trim().toUpperCase();
    if (!q) return;
    const localMatch = orders.find((o) => o.id.toUpperCase() === q);
    if (localMatch) {
      setSearchedOrder(localMatch);
      return;
    }
    setTrackingLoading(true);
    try {
      const res = await fetch(`/api/orders/track/${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = (await res.json()) as {order?: OrderRecord};
        setSearchedOrder(data.order ?? 'not-found');
      } else {
        setSearchedOrder('not-found');
      }
    } catch {
      setSearchedOrder('not-found');
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleGoogleLogin = async (keepModalOpen = false) => {
    setAuthError('');
    setPickerError('');
    setAuthLoading(true);
    try {
      await signInWithGoogle();
      if (!keepModalOpen) {
        onClose();
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('popup-closed')
          ? 'Sign-in window was closed before completing.'
          : 'Google sign-in could not be completed. Please allow popups and try again.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleOpenDrivePicker = async () => {
    setPickerError('');
    const token = workspaceToken ?? getWorkspaceAccessToken();
    if (!token) {
      setPickerError('Please sign in with Google to connect Google Drive first.');
      return;
    }
    setPickerLoading(true);
    try {
      const picked = await openGooglePicker(token, {
        title: 'Select a file from Google Drive',
      });
      if (!picked) return;
      setPickedFile(picked);
      setPickedImagePreview(null);
      if (picked.mimeType.startsWith('image/') && picked.id) {
        try {
          const previewUrl = await fetchDriveFileAsDataUrl(picked.id, token);
          setPickedImagePreview(previewUrl);
        } catch {
          // Keep metadata card even if preview fetch fails
        }
      }
    } catch (err) {
      setPickerError(
        err instanceof Error ? err.message : 'Unable to open Google Picker right now.',
      );
    } finally {
      setPickerLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminLoading(true);
    setAdminPwError('');
    try {
      const ok = await onUnlockAdmin(adminPwInput);
      if (ok) {
        setAdminPwInput('');
        setAdminPwError('');
        onClose();
      } else {
        setAdminPwError('Incorrect Admin Password. Access denied.');
      }
    } catch {
      setAdminPwError('Unable to verify admin password right now.');
    } finally {
      setAdminLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-2xl sm:rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[90dvh] overflow-y-auto relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {activeModal === 'admin-gate' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-[#0D2B4E] text-white flex items-center justify-center">
                <Lock className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Admin Panel Protected
                </h2>
                <p className="text-xs text-slate-500">
                  Authorized store administrator password required.
                </p>
              </div>
            </div>

            <form onSubmit={handleAdminSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Enter Admin Password
                </label>
                <input
                  type="password"
                  required
                  autoFocus
                  value={adminPwInput}
                  onChange={(e) => {
                    setAdminPwInput(e.target.value);
                    setAdminPwError('');
                  }}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0D2B4E]"
                />
              </div>

              {adminPwError && (
                <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {adminPwError}
                </p>
              )}

              <button
                type="submit"
                disabled={adminLoading}
                className="w-full py-2.5 px-4 bg-[#0D2B4E] hover:bg-[#091F3A] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {adminLoading ? 'Verifying...' : 'Unlock Admin Dashboard'}
              </button>

              {!user && (
                <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                  Tip: To view orders placed from other mobile devices, sign in with your admin Google account inside the dashboard after unlocking.
                </p>
              )}
            </form>
          </div>
        )}

        {activeModal === 'wishlist' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Heart className="w-5 h-5 text-[#D90479] fill-[#D90479]" />
              <h2 className="text-xl font-bold text-slate-900">
                Saved Wishlist ({wishlistProducts.length})
              </h2>
            </div>

            {wishlistProducts.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                Tap the heart icon on any product to save it here for later.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {wishlistProducts.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectProduct(p);
                      }}
                      className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
                    >
                      <div className="w-12 h-12 rounded-lg bg-slate-50 border border-slate-200 p-1 shrink-0">
                        <ProductVisual
                          imageSrc={p.imageSrc}
                          visualVariant={p.visualVariant}
                          alt={p.name}
                          compact
                          className="object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">{p.name}</p>
                        <p className="text-xs font-bold text-[#D90479] tabular-nums">
                          ৳{p.price.toLocaleString()}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onAddToCart(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0D2B4E] hover:bg-[#091F3A] text-white text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleWishlist(p.id)}
                        aria-label="Remove from wishlist"
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeModal === 'faq' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <HelpCircle className="w-5 h-5 text-[#D90479]" />
              <h2 className="text-xl font-bold text-slate-900">FAQs &amp; Customer Support</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {FAQS.map((item) => (
                <div key={item.q} className="py-3.5">
                  <h3 className="text-sm font-semibold text-slate-900">{item.q}</h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-600">
              Direct Support &amp; WhatsApp Order Desk:{' '}
              <span className="font-semibold text-slate-900 tabular-nums">{settings.supportPhone}</span>
            </div>
          </div>
        )}

        {activeModal === 'track' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <PackageCheck className="w-5 h-5 text-[#D90479]" />
              <h2 className="text-xl font-bold text-slate-900">Track Your Order</h2>
            </div>

            <form onSubmit={handleTrackSearch} className="flex gap-2">
              <input
                type="text"
                value={orderQuery}
                onChange={(e) => setOrderQuery(e.target.value)}
                placeholder="Enter Order ID (e.g. ST-1042)"
                className="flex-1 min-w-0 px-3.5 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
              />
              <button
                type="submit"
                disabled={trackingLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#D90479] hover:bg-[#B80366] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>{trackingLoading ? 'Searching' : 'Track'}</span>
              </button>
            </form>

            {orders.length > 0 && (
              <div className="text-xs text-slate-500">
                Recent orders:{' '}
                {orders.slice(0, 5).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      setOrderQuery(o.id);
                      setSearchedOrder(o);
                    }}
                    className="mr-2 font-mono font-semibold text-[#D90479] hover:underline cursor-pointer"
                  >
                    {o.id}
                  </button>
                ))}
              </div>
            )}

            {searchedOrder === 'not-found' && (
              <p className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-lg p-3">
                No order found with ID &ldquo;{orderQuery}&rdquo;. Try <span className="font-mono font-semibold">ST-1042</span>.
              </p>
            )}

            {searchedOrder && searchedOrder !== 'not-found' && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-slate-900">{searchedOrder.id}</span>
                  <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                    {searchedOrder.status}
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  Placed {searchedOrder.createdAt} · Delivering to {searchedOrder.address}, {searchedOrder.city}
                </p>
                {searchedOrder.promoCode && (searchedOrder.promoDiscount ?? 0) > 0 && (
                  <div className="flex justify-between text-xs text-emerald-700 font-semibold">
                    <span>Promo Applied ({searchedOrder.promoCode})</span>
                    <span className="tabular-nums">
                      -৳{(searchedOrder.promoDiscount ?? 0).toLocaleString()}
                    </span>
                  </div>
                )}
                <div className="border-t border-slate-200 pt-2 flex justify-between font-semibold text-slate-900">
                  <span>Order Total</span>
                  <span className="tabular-nums">৳{searchedOrder.total.toLocaleString()}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {activeModal === 'auth' && (
          <div className="space-y-5">
            <div className="flex items-center gap-2.5">
              <UserCheck className="w-5 h-5 text-[#D90479]" />
              <h2 className="text-xl font-bold text-slate-900">
                {user ? 'Your Account' : `Sign in to ${settings.shopName}`}
              </h2>
            </div>

            {user ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{user.name}</p>
                    <p className="text-xs text-slate-500 truncate">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 hover:bg-white text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>

                <div className="space-y-2.5 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FolderOpen className="w-4 h-4 text-[#0D2B4E]" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Google Drive Picker
                      </h3>
                    </div>
                    {workspaceToken && (
                      <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                        Connected
                      </span>
                    )}
                  </div>

                  {!workspaceToken ? (
                    <div className="space-y-2.5">
                      <p className="text-xs text-slate-600">
                        Sign in with Google in this session to browse and select files from your Google Drive.
                      </p>
                      {authError && (
                        <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                          {authError}
                        </p>
                      )}
                      <GoogleSignInButton
                        onClick={() => handleGoogleLogin(true)}
                        disabled={authLoading}
                        label={authLoading ? 'Connecting Google Drive...' : 'Sign in with Google'}
                        className="w-full"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={handleOpenDrivePicker}
                        disabled={pickerLoading}
                        className="w-full py-2.5 px-4 bg-[#0D2B4E] hover:bg-[#091F3A] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <FolderOpen className="w-4 h-4" />
                        <span>{pickerLoading ? 'Opening Google Picker...' : 'Pick File from Google Drive'}</span>
                      </button>

                      {pickerError && (
                        <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                          {pickerError}
                        </p>
                      )}

                      {pickedFile && (
                        <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5 min-w-0">
                              {pickedFile.iconUrl ? (
                                <img
                                  src={pickedFile.iconUrl}
                                  alt=""
                                  className="w-4 h-4 mt-0.5 shrink-0"
                                />
                              ) : (
                                <FileText className="w-4 h-4 mt-0.5 text-slate-500 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  {pickedFile.name}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {pickedFile.mimeType}
                                  {typeof pickedFile.sizeBytes === 'number'
                                    ? ` · ${(pickedFile.sizeBytes / 1024).toFixed(1)} KB`
                                    : ''}
                                </p>
                              </div>
                            </div>
                            {pickedFile.url && (
                              <a
                                href={pickedFile.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D90479] hover:underline shrink-0"
                              >
                                <span>Open</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                          {pickedImagePreview && (
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 flex justify-center">
                              <img
                                src={pickedImagePreview}
                                alt={pickedFile.name}
                                className="max-h-40 rounded-md object-contain"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Recent Orders ({orders.length})
                  </h3>
                  {orders.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3">No orders placed yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                      {orders.slice(0, 4).map((o) => (
                        <div key={o.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs bg-white">
                          <div>
                            <p className="font-mono font-bold text-slate-900">{o.id}</p>
                            <p className="text-[11px] text-slate-500">{o.createdAt} · {o.status}</p>
                          </div>
                          <span className="font-bold text-slate-900 tabular-nums">
                            ৳{o.total.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-slate-600 leading-relaxed">
                  Sign in with your Google account to save your wishlist, sync your shopping cart across devices, track orders, and pick files from Google Drive.
                </p>

                {authError && (
                  <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {authError}
                  </p>
                )}

                <GoogleSignInButton
                  onClick={() => handleGoogleLogin(true)}
                  disabled={authLoading}
                  label={authLoading ? 'Signing in with Google...' : 'Sign in with Google'}
                  className="w-full py-3"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

