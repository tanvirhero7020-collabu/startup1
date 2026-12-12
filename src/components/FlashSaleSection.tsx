import React, {useEffect, useState} from 'react';
import {ArrowRight, Flame, Heart, Plus, Star, Zap} from 'lucide-react';
import {Product} from '../types/store';
import {getProductDiscountPercent, isBestSaleProduct} from '../utils/productBadges';
import {ProductVisual} from './ProductVisual';

interface FlashSaleSectionProps {
  products: Product[];
  wishlistIds: string[];
  onToggleWishlist: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onShopMore: () => void;
}

export const FlashSaleSection: React.FC<FlashSaleSectionProps> = ({
  products,
  wishlistIds,
  onToggleWishlist,
  onSelectProduct,
  onQuickAdd,
  onShopMore,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(22 * 3600 + 34 * 60 + 2);

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 22 * 3600 + 34 * 60 + 2));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const hours = Math.floor(secondsLeft / 3600);
  const minutes = Math.floor((secondsLeft % 3600) / 60);
  const seconds = secondsLeft % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  const flashProducts = products.filter((p) => p.isFlashSale).slice(0, 6);

  return (
    <section className="max-w-[1280px] mx-auto px-3 sm:px-6 pb-7 sm:pb-8">
      <div className="bg-[#0D2B4E] rounded-2xl p-3.5 sm:p-6">
        {/* Flash Sale Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 pb-4 sm:pb-5">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#D90479] text-white flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4 fill-current" aria-hidden="true" />
            </span>
            <h2 className="text-lg sm:text-2xl font-bold text-white tracking-tight">
              Flash Sale
            </h2>
          </div>

          {/* Live Countdown Timer */}
          <div className="flex items-center gap-1.5 sm:gap-2 order-3 sm:order-2 w-full sm:w-auto justify-center sm:justify-start" aria-label="Flash sale countdown">
            <div className="bg-[#D90479] text-white rounded-lg px-2.5 sm:px-3 py-1 sm:py-1.5 text-center min-w-[46px] sm:min-w-[52px]">
              <div className="text-sm sm:text-base font-bold leading-none tabular-nums">{pad(hours)}</div>
              <div className="text-[10px] text-pink-100 mt-0.5">Hours</div>
            </div>
            <span className="text-white/60 font-bold" aria-hidden="true">:</span>
            <div className="bg-[#D90479] text-white rounded-lg px-2.5 sm:px-3 py-1 sm:py-1.5 text-center min-w-[46px] sm:min-w-[52px]">
              <div className="text-sm sm:text-base font-bold leading-none tabular-nums">{pad(minutes)}</div>
              <div className="text-[10px] text-pink-100 mt-0.5">Mins</div>
            </div>
            <span className="text-white/60 font-bold" aria-hidden="true">:</span>
            <div className="bg-[#D90479] text-white rounded-lg px-2.5 sm:px-3 py-1 sm:py-1.5 text-center min-w-[46px] sm:min-w-[52px]">
              <div className="text-sm sm:text-base font-bold leading-none tabular-nums">{pad(seconds)}</div>
              <div className="text-[10px] text-pink-100 mt-0.5">Secs</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onShopMore}
            className="order-2 sm:order-3 inline-flex items-center gap-1.5 sm:gap-2 bg-[#D90479] hover:bg-[#B80366] text-white text-xs sm:text-sm font-semibold px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Shop More</span>
            <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Flash Sale Product Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
          {flashProducts.map((product) => {
            const wished = wishlistIds.includes(product.id);
            const discountPct = getProductDiscountPercent(product);
            const bestSale = isBestSaleProduct(product);
            return (
              <article
                key={product.id}
                className="bg-white rounded-xl overflow-hidden flex flex-col justify-between border border-slate-100 hover:-translate-y-0.5 transition-transform duration-150 group relative"
              >
                <button
                  type="button"
                  onClick={() => onToggleWishlist(product.id)}
                  aria-label={wished ? 'Remove from wishlist' : 'Save to wishlist'}
                  className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-white/90 border border-slate-200 flex items-center justify-center text-slate-500 hover:text-[#D90479] cursor-pointer"
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${wished ? 'fill-[#D90479] text-[#D90479]' : ''}`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className="text-left flex-1 flex flex-col cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D90479]"
                >
                  <div className="relative aspect-square w-full bg-white p-2.5 sm:p-3 flex items-center justify-center overflow-hidden border-b border-slate-100">
                    {discountPct > 0 && (
                      <span className="absolute top-2 left-2 z-10 inline-flex items-center px-1.5 py-0.5 rounded bg-[#D90479] text-white text-[10px] font-extrabold tracking-wide tabular-nums shadow-xs">
                        -{discountPct}% OFF
                      </span>
                    )}
                    {bestSale && (
                      <span className="absolute bottom-2 left-2 z-10 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0D2B4E]/95 text-amber-300 text-[10px] font-extrabold uppercase tracking-wider shadow-xs">
                        <Flame className="w-2.5 h-2.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                        <span>Best Sale</span>
                      </span>
                    )}
                    <ProductVisual
                      imageSrc={product.imageSrc}
                      visualVariant={product.visualVariant}
                      alt={product.name}
                      className="object-contain group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>

                  <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1.5 sm:gap-2">
                    <div>
                      <p className="text-[10px] sm:text-[11px] font-medium text-slate-400 truncate">
                        {product.categoryLabel} · {product.sku}
                      </p>
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-900 line-clamp-2 mt-0.5 leading-snug">
                        {product.name}
                      </h3>
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-baseline gap-1 sm:gap-1.5">
                        <span className="text-xs sm:text-sm font-bold text-[#D90479] tabular-nums">
                          {product.priceMax
                            ? `৳${product.price.toLocaleString()} - ৳${product.priceMax.toLocaleString()}`
                            : `৳${product.price.toLocaleString()}`}
                        </span>
                        {Boolean(product.originalPrice && product.originalPrice > product.price) && (
                          <span className="text-[10px] sm:text-[11px] text-slate-400 line-through tabular-nums">
                            ৳{product.originalPrice?.toLocaleString()}
                          </span>
                        )}
                        {Boolean(product.discountPercent && product.discountPercent > 0) && (
                          <span className="text-[10px] sm:text-[11px] font-semibold text-rose-600 tabular-nums">
                            -{product.discountPercent}%
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 text-[11px] sm:text-xs text-slate-500">
                        <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                        <span className="font-medium text-slate-700 tabular-nums">{product.rating}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">({product.reviewCount})</span>
                      </div>
                    </div>
                  </div>
                </button>

                <div className="px-2.5 pb-2.5 sm:px-3 sm:pb-3">
                  <button
                    type="button"
                    onClick={() => onQuickAdd(product)}
                    className="w-full inline-flex items-center justify-center gap-1 sm:gap-1.5 py-2 px-2 text-[11px] sm:text-xs font-semibold text-white bg-[#0D2B4E] hover:bg-[#D90479] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add to Cart</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
