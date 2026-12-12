import React from 'react';
import {ArrowRight} from 'lucide-react';
import {HERO_IMAGES} from '../data/catalog';
import {CategoryId} from '../types/store';

interface FestiveBannerProps {
  onSelectCategory: (cat: CategoryId) => void;
}

export const FestiveBanner: React.FC<FestiveBannerProps> = ({onSelectCategory}) => {
  return (
    <section className="max-w-[1280px] mx-auto px-3 sm:px-6 pb-5 sm:pb-6">
      <div className="relative rounded-xl overflow-hidden bg-[#4A0D16] min-h-[155px] sm:min-h-[210px] flex items-center">
        <img
          src={HERO_IMAGES.festiveGlow}
          alt="Festive Glow Sale luxury skincare and fragrance collection"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#3D0711]/95 via-[#3D0711]/70 to-[#3D0711]/75"
          aria-hidden="true"
        />

        <div className="relative z-10 w-full px-5 sm:px-10 py-5 sm:py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6">
          <div className="space-y-1.5 sm:space-y-2 max-w-md">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-amber-200">
              New Year Special Offers
            </p>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight text-balance">
              Festive Glow Sale
            </h2>
            <p className="text-xs sm:text-sm text-rose-100">
              Premium skincare &amp; fragrances up to <span className="font-bold text-white tabular-nums">40% off</span>.
            </p>
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <div className="hidden sm:flex flex-col items-center justify-center w-24 h-24 rounded-full bg-white text-[#4A0D16] shadow-md">
              <span className="text-[10px] font-bold uppercase tracking-wider">Get Up To</span>
              <span className="text-2xl font-extrabold leading-none tabular-nums">40%</span>
              <span className="text-[10px] font-bold uppercase">Off</span>
            </div>

            <button
              type="button"
              onClick={() => onSelectCategory('beauty')}
              className="inline-flex items-center gap-2 bg-white hover:bg-rose-50 text-[#4A0D16] text-xs sm:text-sm font-bold px-4 sm:px-5 py-2 sm:py-2.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Shop Now</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
