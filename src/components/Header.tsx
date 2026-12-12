import React, {useEffect, useRef, useState} from 'react';
import {
  ChevronDown,
  Heart,
  MapPin,
  Menu,
  Search,
  ShoppingBag,
  ShoppingCart,
  X,
} from 'lucide-react';
import {CATEGORIES} from '../data/catalog';
import {CategoryId, DeliveryArea, Product, StoreSettings, UserSession} from '../types/store';

export type ActiveView = 'storefront' | 'admin-panel';

interface HeaderProps {
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  settings: StoreSettings;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: () => void;
  selectedCategory: CategoryId;
  onSelectCategory: (cat: CategoryId) => void;
  products: Product[];
  cartCount: number;
  wishlistCount: number;
  deliveryArea: DeliveryArea;
  onChangeDeliveryArea: (area: DeliveryArea) => void;
  onOpenCart: () => void;
  onOpenUtilityModal: (tab: 'faq' | 'track' | 'auth' | 'wishlist') => void;
  user: UserSession | null;
  onSignOut: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeView,
  onChangeView,
  settings,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  selectedCategory,
  onSelectCategory,
  products,
  cartCount,
  wishlistCount,
  deliveryArea,
  onChangeDeliveryArea,
  onOpenCart,
  onOpenUtilityModal,
  user,
  onSignOut,
}) => {
  const [catOpen, setCatOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setCatOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeView !== 'storefront') {
      onChangeView('storefront');
    }
    onSearchSubmit();
  };

  return (
    <header className="w-full bg-white border-b border-slate-200 sticky top-0 z-30">
      {/* Slim Top Utility Bar */}
      <div className="bg-[#FDF4F8] border-b border-pink-100">
        <div className="max-w-[1280px] mx-auto px-3 sm:px-6 min-h-9 py-1 flex items-center justify-between gap-2 sm:gap-4 text-[11px] sm:text-xs text-slate-600">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <p className="hidden sm:block truncate font-medium">
              {settings.enableFreeDeliveryThreshold && (
                <>
                  Free Delivery Over{' '}
                  <span className="font-semibold text-slate-900 tabular-nums">
                    ৳{settings.freeDeliveryThreshold.toLocaleString()}
                  </span>
                  <span className="mx-2 text-slate-300 hidden md:inline" aria-hidden="true">
                    |
                  </span>
                </>
              )}
              <span>Easy 7-Day Exchange</span>
            </p>
            <button
              type="button"
              onClick={() =>
                onChangeDeliveryArea(
                  deliveryArea === 'inside_dhaka' ? 'outside_dhaka' : 'inside_dhaka',
                )
              }
              title="Switch delivery zone"
              className="inline-flex items-center gap-1 text-slate-700 hover:text-[#D90479] font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-[#D90479] shrink-0" aria-hidden="true" />
              <span>
                <span className="hidden sm:inline">Deliver to: </span>
                <strong className="text-slate-900">
                  {deliveryArea === 'inside_dhaka'
                    ? `Dhaka (৳${settings.insideDhakaFee})`
                    : `Outside (৳${settings.outsideDhakaFee})`}
                </strong>
              </span>
            </button>
          </div>

          <nav aria-label="Customer support and admin" className="flex items-center gap-2.5 sm:gap-5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenUtilityModal('track')}
              className="hidden sm:inline-block hover:text-[#D90479] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => onOpenUtilityModal('faq')}
              className="hidden sm:inline-block hover:text-[#D90479] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Help &amp; FAQs
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => onOpenUtilityModal('auth')}
                className="font-semibold text-slate-800 hover:text-[#D90479] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.name.split(' ')[0]}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenUtilityModal('auth')}
                className="font-semibold text-slate-900 hover:text-[#D90479] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            )}
          </nav>
        </div>
      </div>

      {/* Main Storefront Bar */}
      <div className="max-w-[1280px] mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5 sm:gap-4 md:gap-8">
        {/* Zone 1: Dynamic Shop Brand & Category Menu */}
        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              onChangeView('storefront');
              onSelectCategory('all');
              onSearchChange('');
              window.scrollTo({top: 0, behavior: 'smooth'});
            }}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D90479] rounded-md"
          >
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#D90479] text-white flex items-center justify-center shadow-xs">
              <ShoppingBag className="w-4 h-4 stroke-[2.25]" aria-hidden="true" />
            </span>
            <span className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 font-display">
              {settings.shopName}
            </span>
          </a>

          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setCatOpen((prev) => !prev)}
              aria-expanded={catOpen}
              className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-slate-700 hover:text-[#D90479] hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
              <span className="hidden xs:inline sm:inline">Categories</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ${catOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>

            {catOpen && (
              <div className="absolute left-0 top-full mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-lg py-2 z-50">
                <button
                  type="button"
                  onClick={() => {
                    onChangeView('storefront');
                    onSelectCategory('all');
                    setCatOpen(false);
                  }}
                  className={`w-full text-left px-4 py-2 text-sm flex items-center justify-between transition-colors cursor-pointer ${
                    selectedCategory === 'all'
                      ? 'bg-pink-50 text-[#D90479] font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>All Products</span>
                  <span className="text-xs text-slate-400 tabular-nums">{products.length}</span>
                </button>
                <div className="my-1 border-t border-slate-100" />
                {CATEGORIES.map((cat) => {
                  const count = products.filter((p) => p.category === cat.id).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        onChangeView('storefront');
                        onSelectCategory(cat.id);
                        setCatOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2 text-sm flex items-center justify-between transition-colors cursor-pointer ${
                        selectedCategory === cat.id
                          ? 'bg-pink-50 text-[#D90479] font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{cat.label}</span>
                      <span className="text-xs text-slate-400 tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Zone 2: Live Search Input */}
        <form
          onSubmit={handleSubmit}
          className="order-3 md:order-2 w-full md:max-w-xl flex-1 flex items-center border border-slate-300 focus-within:border-[#D90479] focus-within:ring-2 focus-within:ring-[#D90479]/15 rounded-lg overflow-hidden bg-slate-50/70 transition-all"
        >
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              onSearchChange(e.target.value);
              if (activeView !== 'storefront') onChangeView('storefront');
            }}
            placeholder="Search products, SKU, or brands..."
            aria-label="Search for products"
            className="w-full bg-transparent px-3.5 sm:px-4 py-2 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="px-2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="submit"
            aria-label="Submit search"
            className="bg-[#D90479] hover:bg-[#B80366] text-white px-3.5 sm:px-4 py-2.5 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        </form>

        {/* Zone 3: Wishlist & Cart */}
        <div className="order-2 md:order-3 flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenUtilityModal('wishlist')}
            aria-label={`Saved wishlist (${wishlistCount} items)`}
            className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg border border-slate-200 hover:border-[#D90479]/40 hover:bg-pink-50/40 text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Heart
              className={`w-4 h-4 ${wishlistCount > 0 ? 'fill-[#D90479] text-[#D90479]' : 'text-slate-600'}`}
              aria-hidden="true"
            />
            <span className="text-xs font-semibold tabular-nums">{wishlistCount}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Shopping bag with ${cartCount} items`}
            className="relative inline-flex items-center gap-1.5 sm:gap-2.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg border border-slate-200 hover:border-[#D90479]/40 hover:bg-pink-50/40 text-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4 sm:w-5 sm:h-5 text-slate-700" aria-hidden="true" />
            <span className="text-sm font-medium hidden sm:inline">Cart</span>
            <span className="min-w-5 h-5 px-1.5 rounded-md bg-[#D90479] text-white text-xs font-semibold flex items-center justify-center tabular-nums">
              {cartCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
