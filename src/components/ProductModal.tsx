import React, {useEffect, useRef, useState} from 'react';
import {
  Check,
  Flame,
  Heart,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  ShieldCheck,
  Star,
  Truck,
  X,
} from 'lucide-react';
import {DeliveryArea, Product, ProductReview, StoreSettings} from '../types/store';
import {getProductDiscountPercent, isBestSaleProduct} from '../utils/productBadges';
import {ProductVisual} from './ProductVisual';

interface ProductModalProps {
  product: Product | null;
  allProducts: Product[];
  reviews: ProductReview[];
  settings: StoreSettings;
  deliveryArea: DeliveryArea;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  onClose: () => void;
  onAddToCart: (product: Product, optionLabel?: string, quantity?: number) => void;
  onBuyNow: (product: Product, optionLabel?: string, quantity?: number) => void;
  onAddReview: (review: Omit<ProductReview, 'id' | 'createdAt'>) => void;
  onSelectProduct: (product: Product) => void;
}

export const ProductModal: React.FC<ProductModalProps> = ({
  product,
  allProducts,
  reviews,
  settings,
  deliveryArea,
  isWishlisted,
  onToggleWishlist,
  onClose,
  onAddToCart,
  onBuyNow,
  onAddReview,
  onSelectProduct,
}) => {
  const [selectedOption, setSelectedOption] = useState<string | undefined>(undefined);
  const [quantity, setQuantity] = useState(1);

  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const reviewsSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (product) {
      setSelectedOption(product.options?.[0]?.label);
      setQuantity(1);
      setReviewSubmitted(false);
    }
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [product, onClose]);

  if (!product) return null;

  const activeDelta =
    product.options?.find((opt) => opt.label === selectedOption)?.priceDelta ?? 0;
  const unitPrice = Math.max(0, product.price + activeDelta);

  const productReviews = reviews.filter((r) => r.productId === product.id);
  const companionId = product.frequentlyBoughtWith?.[0];
  const companionProduct = companionId
    ? allProducts.find((p) => p.id === companionId)
    : undefined;

  // Star histogram distribution
  const totalReviewBase = Math.max(productReviews.length, 1);
  const starDistribution = [5, 4, 3, 2, 1].map((star) => {
    if (productReviews.length > 0) {
      const count = productReviews.filter((r) => r.rating === star).length;
      return {star, pct: Math.round((count / totalReviewBase) * 100)};
    }
    const defaults: Record<number, number> = {5: 76, 4: 16, 3: 5, 2: 2, 1: 1};
    return {star, pct: defaults[star]};
  });

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewAuthor.trim() || !reviewComment.trim()) return;
    onAddReview({
      productId: product.id,
      author: reviewAuthor.trim(),
      rating: reviewRating,
      title: reviewTitle.trim() || 'Verified Customer Review',
      comment: reviewComment.trim(),
      verifiedPurchase: true,
    });
    setReviewAuthor('');
    setReviewTitle('');
    setReviewComment('');
    setReviewRating(5);
    setReviewSubmitted(true);
  };

  const handleAddBundle = () => {
    onAddToCart(product, selectedOption, 1);
    if (companionProduct) {
      onAddToCart(companionProduct, companionProduct.options?.[0]?.label, 1);
    }
  };

  const whatsappText = encodeURIComponent(
    `Hello ${settings.shopName}, I want to order: ${product.name} (Code: ${product.sku}) - ৳${unitPrice}`,
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-2xl sm:rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl border border-slate-200 max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Breadcrumb Bar */}
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50">
          <div className="text-xs text-slate-500 truncate">
            <span>Home</span>
            <span className="mx-1.5">/</span>
            <span>{product.categoryLabel}</span>
            <span className="mx-1.5">/</span>
            <span className="text-slate-900 font-medium">{product.name}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleWishlist(product.id)}
              aria-label="Toggle wishlist"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                isWishlisted
                  ? 'border-[#D90479] bg-pink-50 text-[#D90479]'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-[#D90479]' : ''}`} />
              <span>{isWishlisted ? 'Saved' : 'Save'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close product details"
              className="w-8 h-8 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto p-5 sm:p-6 space-y-8">
          {/* Primary Split: Visual + Amazon Buy Box */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {/* Left Visual */}
            <div className="relative md:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-6 flex items-center justify-center">
              {getProductDiscountPercent(product) > 0 && (
                <span className="absolute top-3 left-3 z-10 inline-flex items-center px-2 py-0.5 rounded bg-[#D90479] text-white text-xs font-extrabold tracking-wide tabular-nums shadow-xs">
                  -{getProductDiscountPercent(product)}% OFF
                </span>
              )}
              {isBestSaleProduct(product) && (
                <span className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0D2B4E]/95 text-amber-300 text-[11px] font-extrabold uppercase tracking-wider shadow-xs">
                  <Flame className="w-3 h-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                  <span>Best Sale</span>
                </span>
              )}
              <div className="aspect-square w-full max-w-[280px] flex items-center justify-center">
                <ProductVisual
                  imageSrc={product.imageSrc}
                  visualVariant={product.visualVariant}
                  alt={product.name}
                  className="rounded-lg object-contain"
                />
              </div>
            </div>

            {/* Right Buy Box */}
            <div className="md:col-span-7 space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-800">{product.brand}</span>
                  <span aria-hidden="true">·</span>
                  <span>Sold by {product.sellerName ?? 'Official Store'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-emerald-700">
                    Product Code: {product.sku}
                  </span>
                </div>

                <h2 id="pdp-title" className="text-xl sm:text-2xl font-bold text-slate-900 mt-1.5 leading-snug">
                  {product.name}
                </h2>

                <div className="flex items-center gap-3 mt-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      reviewsSectionRef.current?.scrollIntoView({behavior: 'smooth'})
                    }
                    className="inline-flex items-center gap-1 text-slate-700 hover:text-[#D90479] cursor-pointer"
                  >
                    <Star className="w-4 h-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                    <span className="font-semibold text-slate-900 tabular-nums">{product.rating}</span>
                    <span className="underline">
                      See {product.reviewCount + productReviews.length} Reviews
                    </span>
                  </button>
                  <span className="text-slate-300">|</span>
                  <span
                    className={`font-semibold ${
                      product.stockCount > 0 ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {product.stockCount > 0
                      ? `In Stock (${product.stockCount} available)`
                      : 'Out of Stock'}
                  </span>
                </div>
              </div>

              {/* Price Row */}
              <div className="flex items-baseline gap-3 pb-2 border-b border-slate-100">
                <span className="text-2xl sm:text-3xl font-extrabold text-[#D90479] tabular-nums">
                  ৳{unitPrice.toLocaleString()}
                </span>
                {Boolean(product.originalPrice && product.originalPrice > product.price) && (
                  <span className="text-base text-slate-400 line-through tabular-nums">
                    ৳{((product.originalPrice ?? 0) + activeDelta).toLocaleString()}
                  </span>
                )}
                {Boolean(product.discountPercent && product.discountPercent > 0) && (
                  <span className="text-xs font-semibold text-rose-600">
                    Save {product.discountPercent}%
                  </span>
                )}
              </div>

              <p className="text-sm text-slate-600 leading-relaxed">{product.description}</p>

              <ul className="space-y-1.5 text-xs text-slate-700">
                {product.highlights.map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#D90479] shrink-0" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              {/* Variants */}
              {product.options && product.options.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 block">Select Option</span>
                  <div className="flex flex-wrap gap-2">
                    {product.options.map((opt) => {
                      const active = selectedOption === opt.label;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => setSelectedOption(opt.label)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'border-[#D90479] bg-pink-50 text-[#D90479] font-semibold'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quantity & Buy Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <div className="inline-flex items-center border border-slate-300 rounded-lg bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="p-2.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-9 text-center text-sm font-semibold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(Math.max(1, product.stockCount), q + 1))}
                    aria-label="Increase quantity"
                    className="p-2.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={product.stockCount <= 0}
                  onClick={() => {
                    onAddToCart(product, selectedOption, quantity);
                    onClose();
                  }}
                  className="flex-1 min-w-[130px] py-2.5 px-4 rounded-lg bg-[#0D2B4E] hover:bg-[#153E6E] text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  Add to Cart
                </button>

                <button
                  type="button"
                  disabled={product.stockCount <= 0}
                  onClick={() => {
                    onBuyNow(product, selectedOption, quantity);
                    onClose();
                  }}
                  className="flex-1 min-w-[130px] py-2.5 px-4 rounded-lg bg-[#D90479] hover:bg-[#B80366] text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  Buy Now
                </button>
              </div>

              {/* Direct Call & WhatsApp Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <a
                  href={`tel:${settings.supportPhone}`}
                  className="inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Call {settings.supportPhone}</span>
                </a>
                <a
                  href={`https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}?text=${whatsappText}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>WhatsApp {settings.whatsappNumber}</span>
                </a>
              </div>

              {/* Delivery Estimator + Courier Delivery Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                <div className="bg-slate-50 px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    <MapPin className="w-3.5 h-3.5 text-[#D90479]" aria-hidden="true" />
                    Deliver to {deliveryArea === 'inside_dhaka' ? 'Dhaka' : 'Outside Dhaka'} · 24–48h
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      product.deliveryType === 'free' ? 'text-emerald-700' : 'text-[#0D2B4E]'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                    {product.deliveryType === 'free'
                      ? 'Free Delivery'
                      : settings.enableFreeDeliveryThreshold
                        ? `Free over ৳${settings.freeDeliveryThreshold.toLocaleString()}`
                        : 'Standard Courier'}
                  </span>
                </div>
                {product.deliveryType === 'free' ? (
                  <div className="px-3.5 py-2.5 flex justify-between text-emerald-700 font-semibold">
                    <span>Free Delivery Nationwide</span>
                    <span className="tabular-nums">৳0</span>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    <div className="px-3.5 py-2 flex justify-between text-slate-700">
                      <span>Inside Dhaka Delivery</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        ৳{settings.insideDhakaFee}
                      </span>
                    </div>
                    <div className="px-3.5 py-2 flex justify-between text-slate-700">
                      <span>Outside Dhaka Delivery</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        ৳{settings.outsideDhakaFee}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Amazon Unique Feature: Frequently Bought Together */}
          {companionProduct && (
            <div className="border border-slate-200 rounded-xl p-4 sm:p-5 bg-slate-50/70">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Frequently Bought Together
              </h3>
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3 flex-wrap justify-center sm:justify-start">
                  <div className="flex items-center gap-2.5 bg-white border border-slate-200 rounded-lg p-2.5 max-w-[210px]">
                    <div className="w-12 h-12 shrink-0">
                      <ProductVisual
                        imageSrc={product.imageSrc}
                        visualVariant={product.visualVariant}
                        alt={product.name}
                        compact
                        className="object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{product.name}</p>
                      <p className="text-xs font-bold text-[#D90479] tabular-nums">
                        ৳{unitPrice.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <span className="text-lg font-bold text-slate-400">+</span>

                  <button
                    type="button"
                    onClick={() => onSelectProduct(companionProduct)}
                    className="flex items-center gap-2.5 bg-white border border-slate-200 hover:border-[#D90479]/50 rounded-lg p-2.5 max-w-[210px] text-left cursor-pointer"
                  >
                    <div className="w-12 h-12 shrink-0">
                      <ProductVisual
                        imageSrc={companionProduct.imageSrc}
                        visualVariant={companionProduct.visualVariant}
                        alt={companionProduct.name}
                        compact
                        className="object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {companionProduct.name}
                      </p>
                      <p className="text-xs font-bold text-[#D90479] tabular-nums">
                        ৳{companionProduct.price.toLocaleString()}
                      </p>
                    </div>
                  </button>
                </div>

                <div className="flex flex-col items-center sm:items-end gap-2 shrink-0">
                  <div className="text-xs text-slate-600">
                    Bundle Total:{' '}
                    <strong className="text-base text-slate-900 tabular-nums">
                      ৳{(unitPrice + companionProduct.price).toLocaleString()}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddBundle}
                    className="px-4 py-2 bg-[#0D2B4E] hover:bg-[#091F3A] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Add Both to Cart
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Amazon Unique Feature: Verified Reviews & Star Histogram */}
          <div ref={reviewsSectionRef} className="border-t border-slate-200 pt-6">
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              Customer Reviews &amp; Ratings
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* Star Breakdown */}
              <div className="md:col-span-4 space-y-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold text-slate-900 tabular-nums">
                    {product.rating}
                  </span>
                  <span className="text-sm text-slate-500">out of 5</span>
                </div>
                <div className="space-y-1.5">
                  {starDistribution.map((row) => (
                    <div key={row.star} className="flex items-center gap-2 text-xs">
                      <span className="w-10 text-slate-600 tabular-nums">{row.star} star</span>
                      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-400 rounded-full"
                          style={{width: `${row.pct}%`}}
                        />
                      </div>
                      <span className="w-8 text-right text-slate-500 tabular-nums">
                        {row.pct}%
                      </span>
                    </div>
                  ))}
                </div>

                {/* Write Review Form */}
                <form
                  onSubmit={handleReviewSubmit}
                  className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5 mt-4"
                >
                  <p className="text-xs font-bold text-slate-900">Write a Customer Review</p>
                  <input
                    type="text"
                    required
                    value={reviewAuthor}
                    onChange={(e) => setReviewAuthor(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-2.5 py-1.5 text-base sm:text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#D90479]"
                  />
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setReviewRating(s)}
                        aria-label={`Rate ${s} stars`}
                        className="p-0.5 cursor-pointer"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            s <= reviewRating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    placeholder="Headline (optional)"
                    className="w-full px-2.5 py-1.5 text-base sm:text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#D90479]"
                  />
                  <textarea
                    required
                    rows={2}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Share your experience with this item..."
                    className="w-full px-2.5 py-1.5 text-base sm:text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#D90479]"
                  />
                  <button
                    type="submit"
                    className="w-full py-1.5 px-3 bg-[#D90479] hover:bg-[#B80366] text-white text-xs font-semibold rounded-md transition-colors cursor-pointer"
                  >
                    Submit Review
                  </button>
                  {reviewSubmitted && (
                    <p className="text-[11px] font-medium text-emerald-700">
                      Review published!
                    </p>
                  )}
                </form>
              </div>

              {/* Reviews List */}
              <div className="md:col-span-8 space-y-3">
                {productReviews.length === 0 ? (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-500">
                    No written reviews yet for this SKU. Be the first to review!
                  </div>
                ) : (
                  productReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="border border-slate-200 rounded-xl p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">{rev.author}</span>
                        <span className="text-[11px] text-slate-400">{rev.createdAt}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-0.5">
                          {Array.from({length: 5}).map((_, i) => (
                            <Star
                              key={i}
                              className={`w-3.5 h-3.5 ${
                                i < rev.rating
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-200'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-xs font-semibold text-slate-900">{rev.title}</span>
                        {rev.verifiedPurchase && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                            <ShieldCheck className="w-3 h-3" /> Verified Purchase
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{rev.comment}</p>
                      {rev.adminReply && (
                        <div className="mt-2 bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs text-slate-700">
                          <span className="font-semibold text-[#0D2B4E]">Seller Response:</span>{' '}
                          {rev.adminReply}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
