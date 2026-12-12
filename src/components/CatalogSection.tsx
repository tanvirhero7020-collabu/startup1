import React from 'react';
import {Flame, Heart, Plus, SearchX, Star} from 'lucide-react';
import {CATEGORIES} from '../data/catalog';
import {CategoryId, Product} from '../types/store';
import {getProductDiscountPercent, isBestSaleProduct} from '../utils/productBadges';
import {ProductVisual} from './ProductVisual';

export type SortOrder = 'featured' | 'price-asc' | 'price-desc' | 'rating';

interface CatalogSectionProps {
  products: Product[];
  recentlyViewedProducts: Product[];
  wishlistIds: string[];
  onToggleWishlist: (productId: string) => void;
  selectedCategory: CategoryId;
  onSelectCategory: (cat: CategoryId) => void;
  searchQuery: string;
  onClearSearch: () => void;
  sortOrder: SortOrder;
  onSortChange: (sort: SortOrder) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
}

export const CatalogSection: React.FC<CatalogSectionProps> = ({
  products,
  recentlyViewedProducts,
  wishlistIds,
  onToggleWishlist,
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onClearSearch,
  sortOrder,
  onSortChange,
  onSelectProduct,
  onQuickAdd,
}) => {
  return (
    <section id="catalog-section" className="max-w-[1280px] mx-auto px-3 sm:px-6 pb-14 sm:pb-16 space-y-10 sm:space-y-12">
      <div className="border-t border-slate-200 pt-6 sm:pt-8">
        {/* Catalog Controls Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mb-5 sm:mb-6">
          <div>
            <h2 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight">
              {selectedCategory === 'all'
                ? 'Explore All Products'
                : CATEGORIES.find((c) => c.id === selectedCategory)?.label ?? 'Products'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Showing <span className="font-semibold text-slate-800 tabular-nums">{products.length}</span> curated items
              {searchQuery && (
                <>
                  {' '}for &ldquo;<span className="font-medium text-slate-900">{searchQuery}</span>&rdquo;
                  {' · '}
                  <button
                    type="button"
                    onClick={onClearSearch}
                    className="text-[#D90479] font-medium hover:underline cursor-pointer"
                  >
                    Clear search
                  </button>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs sm:text-sm text-slate-600">
              <span className="whitespace-nowrap">Sort by</span>
              <select
                value={sortOrder}
                onChange={(e) => onSortChange(e.target.value as SortOrder)}
                className="bg-white border border-slate-300 rounded-lg px-2.5 sm:px-3 py-1.5 text-base sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-[#D90479] cursor-pointer"
              >
                <option value="featured">Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="rating">Highest Rated</option>
              </select>
            </label>
          </div>
        </div>

        {/* Interactive Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-5 sm:mb-6 border-b border-slate-100">
          <button
            type="button"
            onClick={() => onSelectCategory('all')}
            className={`px-3 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-[#0D2B4E] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All Products
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              className={`px-3 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-[#0D2B4E] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Empty State or Uniform Product Grid */}
        {products.length === 0 ? (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 sm:p-12 text-center max-w-lg mx-auto">
            <SearchX className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <h3 className="text-lg font-semibold text-slate-900">No matching products found</h3>
            <p className="text-sm text-slate-500 mt-1">
              Try adjusting your search keywords or switching back to all categories.
            </p>
            <button
              type="button"
              onClick={() => {
                onClearSearch();
                onSelectCategory('all');
              }}
              className="mt-4 inline-flex items-center justify-center bg-[#D90479] hover:bg-[#B80366] text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
            {products.map((product) => {
              const wished = wishlistIds.includes(product.id);
              const discountPct = getProductDiscountPercent(product);
              const bestSale = isBestSaleProduct(product);
              return (
                <article
                  key={product.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 group relative"
                >
                  <button
                    type="button"
                    onClick={() => onToggleWishlist(product.id)}
                    aria-label={wished ? 'Remove from wishlist' : 'Save to wishlist'}
                    className="absolute top-2 right-2 sm:top-3 sm:right-3 z-10 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/90 border border-slate-200 flex items-center justify-center text-slate-500 hover:text-[#D90479] cursor-pointer"
                  >
                    <Heart
                      className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${wished ? 'fill-[#D90479] text-[#D90479]' : ''}`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="text-left flex-1 flex flex-col cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D90479]"
                  >
                    <div className="relative aspect-[4/3] w-full bg-white p-2.5 sm:p-3 border-b border-slate-100 overflow-hidden flex items-center justify-center">
                      {discountPct > 0 && (
                        <span className="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 z-10 inline-flex items-center px-1.5 sm:px-2 py-0.5 rounded bg-[#D90479] text-white text-[10px] sm:text-[11px] font-extrabold tracking-wide tabular-nums shadow-xs">
                          -{discountPct}% OFF
                        </span>
                      )}
                      {bestSale && (
                        <span className="absolute bottom-2 left-2 sm:bottom-2.5 sm:left-2.5 z-10 inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded bg-[#0D2B4E]/95 text-amber-300 text-[10px] font-extrabold uppercase tracking-wider shadow-xs">
                          <Flame className="w-2.5 h-2.5 sm:w-3 sm:h-3 fill-amber-400 text-amber-400" aria-hidden="true" />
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

                    <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between gap-2 sm:gap-3">
                      <div>
                        <div className="flex items-center gap-1 text-[10px] sm:text-xs text-slate-500 truncate">
                          <span className="font-medium text-slate-600 truncate">{product.brand}</span>
                          <span className="hidden sm:inline" aria-hidden="true">·</span>
                          <span className="hidden sm:inline font-mono text-[11px]">{product.sku}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 font-medium shrink-0">
                            {product.stockCount > 0 ? product.stockStatus : 'Out of Stock'}
                          </span>
                        </div>
                        <h3 className="text-xs sm:text-base font-semibold text-slate-900 mt-1 sm:mt-1.5 line-clamp-2 leading-snug">
                          {product.name}
                        </h3>
                      </div>

                      <div className="space-y-1 sm:space-y-1.5 pt-0.5 sm:pt-1">
                        <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2">
                          <span className="text-sm sm:text-lg font-bold text-slate-900 tabular-nums">
                            ৳{product.price.toLocaleString()}
                          </span>
                          {Boolean(product.originalPrice && product.originalPrice > product.price) && (
                            <span className="text-[11px] sm:text-xs text-slate-400 line-through tabular-nums">
                              ৳{product.originalPrice?.toLocaleString()}
                            </span>
                          )}
                          {Boolean(product.discountPercent && product.discountPercent > 0) && (
                            <span className="text-[11px] sm:text-xs font-semibold text-[#D90479] tabular-nums">
                              -{product.discountPercent}%
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs text-slate-500">
                          <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                          <span className="font-semibold text-slate-800 tabular-nums">{product.rating}</span>
                          <span>({product.reviewCount})</span>
                          <span className="hidden sm:inline" aria-hidden="true">·</span>
                          <span
                            className={`hidden sm:inline font-semibold ${
                              product.deliveryType === 'free' ? 'text-emerald-700' : 'text-[#0D2B4E]'
                            }`}
                          >
                            {product.deliveryType === 'free' ? 'Free Delivery' : 'Courier Delivery'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>

                  <div className="px-2.5 pb-2.5 sm:px-4 sm:pb-4">
                    <button
                      type="button"
                      disabled={product.stockCount <= 0}
                      onClick={() => onQuickAdd(product)}
                      className="w-full inline-flex items-center justify-center gap-1.5 sm:gap-2 py-2 px-2.5 sm:px-4 text-xs sm:text-sm font-semibold text-white bg-[#0D2B4E] hover:bg-[#D90479] rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                      <span>Add to Cart</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Amazon Unique Feature: Recently Viewed Browsing History */}
      {recentlyViewedProducts.length > 0 && (
        <div className="border-t border-slate-200 pt-8">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-slate-900">Your Recently Viewed Items</h3>
            <span className="text-xs text-slate-500">Pick up where you left off</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
            {recentlyViewedProducts.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectProduct(item)}
                className="bg-white border border-slate-200 hover:border-[#D90479]/50 rounded-xl p-3 text-left transition-colors cursor-pointer"
              >
                <div className="aspect-square bg-slate-50 rounded-lg mb-2 overflow-hidden flex items-center justify-center p-2">
                  <ProductVisual
                    imageSrc={item.imageSrc}
                    visualVariant={item.visualVariant}
                    alt={item.name}
                    compact
                    className="object-contain"
                  />
                </div>
                <p className="text-xs font-semibold text-slate-900 line-clamp-1">{item.name}</p>
                <p className="text-xs font-bold text-[#D90479] tabular-nums mt-0.5">
                  ৳{item.price.toLocaleString()}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
