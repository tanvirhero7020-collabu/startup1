import React, {useEffect, useState} from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  ShieldCheck,
  Tag,
  Truck,
} from 'lucide-react';
import {HERO_IMAGES} from '../data/catalog';
import {CategoryId, Product} from '../types/store';

interface HeroSectionProps {
  products?: Product[];
  onSelectCategory: (cat: CategoryId) => void;
  onOpenProductById: (id: string) => void;
}

interface HeroSlide {
  id: 'fashion-deals' | 'brand-day' | 'top-essentials';
  title: string;
  imageSrc: string;
  action: {type: 'category'; category: CategoryId} | {type: 'product'; productId: string};
}

const SLIDES: HeroSlide[] = [
  {
    id: 'fashion-deals',
    title: 'Fashion Deals — Up to 10% Off Voucher & 15% Pre-payment Savings',
    imageSrc: '/src/assets/images/banner_fashion_deals_clean.jpg',
    action: {type: 'category', category: 'accessories'},
  },
  {
    id: 'brand-day',
    title: 'Brand Day — Flat 10% Off & 15% Pre-payment Savings',
    imageSrc: '/src/assets/images/banner_brand_day_clean.jpg',
    action: {type: 'product', productId: 'tailored-linen-shirt'},
  },
  {
    id: 'top-essentials',
    title: 'Top Essentials — Up to 56% Off & 15% Pre-payment Savings',
    imageSrc: '/src/assets/images/banner_top_essentials_clean.jpg',
    action: {type: 'category', category: 'electronics'},
  },
];

const TRUST_PILLARS = [
  {
    icon: Tag,
    title: 'Competitive Price',
    subtitle: 'Get the best prices everyday',
  },
  {
    icon: ShieldCheck,
    title: 'Authentic Products',
    subtitle: 'Secured with brand warranty',
  },
  {
    icon: CreditCard,
    title: 'Easy & Secured Payment',
    subtitle: 'Pre-payment & Cash on Delivery',
  },
  {
    icon: Truck,
    title: 'Fast Delivery',
    subtitle: 'Rapid delivery at your doorstep',
  },
];

export const HeroSection: React.FC<HeroSectionProps> = ({
  products,
  onSelectCategory,
  onOpenProductById,
}) => {
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SLIDES.length);
    }, 6500);
    return () => clearInterval(timer);
  }, []);

  const current = SLIDES[activeSlide];
  const featuredTee = products?.find((p) => p.id === 'vneck-essential-tee');
  const teePrice = featuredTee?.price ?? 690;
  const teeOriginal = featuredTee?.originalPrice ?? 990;
  const teeDiscount =
    featuredTee?.discountPercent ??
    (teeOriginal > teePrice ? Math.round(((teeOriginal - teePrice) / teeOriginal) * 100) : 30);

  const handleSlideAction = (slide: HeroSlide) => {
    if (slide.action.type === 'category') {
      onSelectCategory(slide.action.category);
    } else {
      onOpenProductById(slide.action.productId);
    }
  };

  return (
    <section className="max-w-[1280px] mx-auto px-3 sm:px-6 pt-3.5 sm:pt-5 pb-5 sm:pb-6 space-y-3">
      {/* Full-Width Top Campaign Carousel (native 2.86:1 banner ratio) */}
      <div className="relative rounded-xl overflow-hidden aspect-[2.86/1] bg-slate-100 border border-slate-200/80 group">
        <button
          type="button"
          onClick={() => handleSlideAction(current)}
          aria-label={current.title}
          className="block relative w-full h-full cursor-pointer text-left"
        >
          <img
            src={current.imageSrc}
            alt={current.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover select-none"
          />
        </button>

        {/* Carousel Controls */}
        <button
          type="button"
          onClick={() => setActiveSlide((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)}
          aria-label="Previous campaign slide"
          className="flex absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow items-center justify-center sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setActiveSlide((prev) => (prev + 1) % SLIDES.length)}
          aria-label="Next campaign slide"
          className="flex absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow items-center justify-center sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Compact New Arrival T-Shirt Mini Banner */}
      <div
        onClick={() => onOpenProductById('vneck-essential-tee')}
        className="relative rounded-lg sm:rounded-xl overflow-hidden bg-[#0B1220] border border-slate-800/80 px-2.5 py-1.5 sm:px-5 sm:py-3 flex flex-nowrap items-center justify-between gap-2 sm:gap-4 group cursor-pointer"
      >
        <div
          className="absolute inset-0 bg-[radial-gradient(circle_at_15%_50%,rgba(217,4,121,0.22),transparent_55%)] pointer-events-none"
          aria-hidden="true"
        />

        {/* Left: Thumbnail + Editorial Copy */}
        <div className="relative z-10 flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
          <img
            src={HERO_IMAGES.tshirtPromo}
            alt="New Arrival Black Combed Cotton V-Neck T-Shirt"
            referrerPolicy="no-referrer"
            className="w-9 h-9 sm:w-14 sm:h-14 rounded-md sm:rounded-lg object-cover object-[center_12%] border border-white/15 shrink-0 group-hover:scale-105 transition-transform duration-300"
          />

          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.1em] sm:tracking-[0.14em] text-pink-300 whitespace-nowrap">
                <span className="w-2 sm:w-3 h-0.5 bg-[#D90479]" aria-hidden="true" />
                New Arrival
              </span>
              {teeDiscount > 0 && (
                <span className="bg-[#D90479] text-white text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wide px-1 sm:px-1.5 py-0.5 rounded tabular-nums whitespace-nowrap">
                  {teeDiscount}% OFF
                </span>
              )}
            </div>
            <h2 className="text-[11px] sm:text-base font-extrabold text-white tracking-tight truncate">
              Combed Cotton V-Neck T-Shirt
            </h2>
            <p className="text-[11px] text-slate-300 truncate hidden sm:block">
              210gsm ring-spun jersey · Soft pre-shrunk slim fit (M, L, XL)
            </p>
          </div>
        </div>

        {/* Right: Price & Compact CTA */}
        <div className="relative z-10 flex items-center justify-end gap-2 sm:gap-4 shrink-0">
          <div className="text-right">
            <div className="flex items-baseline justify-end gap-1 sm:gap-1.5">
              <span className="text-xs sm:text-lg font-extrabold text-white tracking-tight tabular-nums">
                ৳{teePrice.toLocaleString()}
              </span>
              {teeOriginal > teePrice && (
                <span className="hidden sm:inline text-[11px] text-slate-400 line-through tabular-nums">
                  ৳{teeOriginal.toLocaleString()}
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate-400 hidden sm:block">Launch Offer</p>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenProductById('vneck-essential-tee');
            }}
            className="inline-flex items-center gap-1 sm:gap-1.5 bg-[#D90479] hover:bg-[#B80366] text-white text-[10px] sm:text-xs font-bold uppercase tracking-wider px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-md sm:rounded-lg shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Buy Now</span>
            <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 4-Column Trust Pillars Strip (2x2 on mobile) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 py-3.5 px-3.5 sm:py-4 sm:px-5 bg-white border border-slate-200 rounded-xl">
        {TRUST_PILLARS.map((pillar) => {
          const Icon = pillar.icon;
          return (
            <div key={pillar.title} className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-[#D90479] text-white flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                  {pillar.title}
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 truncate">{pillar.subtitle}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
