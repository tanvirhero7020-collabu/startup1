import React from 'react';
import {Lock, ShoppingBag} from 'lucide-react';
import {CATEGORIES} from '../data/catalog';
import {CategoryId, StoreSettings} from '../types/store';
import {ActiveView} from './Header';

interface FooterProps {
  settings: StoreSettings;
  onSelectCategory: (cat: CategoryId) => void;
  onOpenUtilityModal: (tab: 'faq' | 'track' | 'auth' | 'wishlist') => void;
  onChangeView: (view: ActiveView) => void;
  onRequestAdmin: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  settings,
  onSelectCategory,
  onOpenUtilityModal,
  onChangeView,
  onRequestAdmin,
}) => {
  return (
    <footer className="bg-[#091F3A] text-slate-300 border-t border-slate-800 pb-16 md:pb-0">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#D90479] text-white flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="text-xl font-bold text-white tracking-tight">{settings.shopName}</span>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed max-w-xs">
            {settings.shopTagline}
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white mb-3">Categories</h3>
          <ul className="space-y-2 text-sm">
            {CATEGORIES.slice(0, 5).map((cat) => (
              <li key={cat.id}>
                <button
                  type="button"
                  onClick={() => {
                    onChangeView('storefront');
                    onSelectCategory(cat.id);
                  }}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  {cat.label}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white mb-3">Customer Care</h3>
          <ul className="space-y-2 text-sm">
            <li>
              <button
                type="button"
                onClick={() => onOpenUtilityModal('track')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Track Order
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onOpenUtilityModal('wishlist')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Saved Wishlist
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onOpenUtilityModal('faq')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                FAQs &amp; Returns
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={onRequestAdmin}
                className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Admin Panel</span>
              </button>
            </li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-white">Courier &amp; Payment</h3>
          <p className="text-sm text-slate-400 leading-relaxed">
            Inside Dhaka: ৳{settings.insideDhakaFee} · Outside Dhaka: ৳{settings.outsideDhakaFee}
            {settings.enableFreeDeliveryThreshold
              ? ` · Free over ৳${settings.freeDeliveryThreshold.toLocaleString()}`
              : ' · Select products include Free Delivery'}
            .
          </p>
          <p className="text-xs text-slate-400">
            Order Hotline &amp; WhatsApp: <span className="text-white font-semibold">{settings.supportPhone}</span>
          </p>
        </div>
      </div>

      <div className="border-t border-slate-800">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} {settings.shopName}. All rights reserved.</span>
          <span>Cash on Delivery · Pre-payment 15% Off · 7-Day Exchange</span>
        </div>
      </div>
    </footer>
  );
};
