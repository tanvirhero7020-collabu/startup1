import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  CartItem,
  DeliveryArea,
  OrderRecord,
  PaymentMethod,
  Product,
  PromoCode,
  SavedAddress,
  StoreSettings,
  UserSession,
} from '../types/store';
import {ProductVisual} from './ProductVisual';

interface CartDrawerProps {
  isOpen: boolean;
  initialStep?: 'cart' | 'checkout';
  onClose: () => void;
  items: CartItem[];
  products: Product[];
  promoCodes: PromoCode[];
  settings: StoreSettings;
  deliveryArea: DeliveryArea;
  onChangeDeliveryArea: (area: DeliveryArea) => void;
  savedAddresses: SavedAddress[];
  onUpdateQty: (productId: string, optionLabel: string | undefined, delta: number) => void;
  onRemoveItem: (productId: string, optionLabel?: string) => void;
  onPlaceOrder: (order: OrderRecord) => void;
  user: UserSession | null;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  initialStep = 'cart',
  onClose,
  items,
  products,
  promoCodes,
  settings,
  deliveryArea,
  onChangeDeliveryArea,
  savedAddresses,
  onUpdateQty,
  onRemoveItem,
  onPlaceOrder,
  user,
}) => {
  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmed'>(initialStep);
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [customerName, setCustomerName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Dhaka');
  const [formError, setFormError] = useState('');
  const [lastOrder, setLastOrder] = useState<OrderRecord | null>(null);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<PromoCode | null>(null);
  const [promoChecking, setPromoChecking] = useState(false);
  const [promoFeedback, setPromoFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(
    null,
  );

  useEffect(() => {
    if (user?.name && !customerName) {
      setCustomerName(user.name);
    }
  }, [user, customerName]);

  useEffect(() => {
    if (isOpen) {
      setStep(initialStep);
      setFormError('');
    }
  }, [isOpen, initialStep]);

  useEffect(() => {
    if (isOpen && bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
  }, [isOpen, step]);

  if (!isOpen) return null;

  const resolvedItems = items
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return null;
      const optionDelta =
        product.options?.find((o) => o.label === item.optionLabel)?.priceDelta ?? 0;
      const unitPrice = Math.max(0, product.price + optionDelta);
      return {
        ...item,
        product,
        unitPrice,
        lineTotal: unitPrice * item.quantity,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const subtotal = resolvedItems.reduce((sum, entry) => sum + entry.lineTotal, 0);
  const prepayDiscount = paymentMethod === 'prepay' ? Math.round(subtotal * 0.15) : 0;

  const todayStr = new Date().toISOString().slice(0, 10);
  const isCouponEligible = (coupon: PromoCode, currentSubtotal: number): string | null => {
    if (!coupon.isActive) return `Coupon "${coupon.code}" is currently paused.`;
    if (coupon.expiresAt && coupon.expiresAt < todayStr) {
      return `Coupon "${coupon.code}" expired on ${coupon.expiresAt}.`;
    }
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
      return `Coupon "${coupon.code}" has reached its redemption limit.`;
    }
    if (currentSubtotal < coupon.minOrderAmount) {
      const needed = coupon.minOrderAmount - currentSubtotal;
      return `Add ৳${needed.toLocaleString()} more to use "${coupon.code}" (min order ৳${coupon.minOrderAmount.toLocaleString()}).`;
    }
    return null;
  };

  const activePromo = appliedPromo ?? undefined;

  const activePromoProblem = activePromo ? isCouponEligible(activePromo, subtotal) : null;
  const effectivePromo = activePromo && !activePromoProblem ? activePromo : undefined;

  let promoDiscount = 0;
  if (effectivePromo && subtotal > 0) {
    if (effectivePromo.discountType === 'fixed') {
      promoDiscount = Math.min(subtotal, effectivePromo.discountValue);
    } else {
      const raw = Math.round(subtotal * (effectivePromo.discountValue / 100));
      promoDiscount = effectivePromo.maxDiscountAmount
        ? Math.min(raw, effectivePromo.maxDiscountAmount, subtotal)
        : Math.min(raw, subtotal);
    }
  }
  const maxAvailablePromoDiscount = Math.max(0, subtotal - prepayDiscount);
  promoDiscount = Math.min(promoDiscount, maxAvailablePromoDiscount);

  const handleApplyPromo = async (codeCandidate?: string) => {
    const rawCode = (codeCandidate ?? promoInput).trim().toUpperCase();
    if (!rawCode) {
      setPromoFeedback({type: 'err', text: 'Enter a promo code first.'});
      return;
    }

    setPromoChecking(true);
    setPromoFeedback(null);
    try {
      let found: PromoCode | undefined = promoCodes.find(
        (p) => p.code.toUpperCase() === rawCode,
      );
      if (!found) {
        const res = await fetch('/api/promos/validate', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({code: rawCode}),
        });
        if (res.ok) {
          const data = (await res.json()) as {promo?: PromoCode};
          if (data.promo) found = data.promo;
        }
      }
      if (!found) {
        setPromoFeedback({type: 'err', text: `Promo code "${rawCode}" is invalid.`});
        return;
      }
      const problem = isCouponEligible(found, subtotal);
      if (problem) {
        setPromoFeedback({type: 'err', text: problem});
        return;
      }
      setAppliedPromo(found);
      setPromoInput(found.code);
      setPromoFeedback({type: 'ok', text: `Coupon "${found.code}" applied!`});
    } catch {
      setPromoFeedback({type: 'err', text: 'Could not verify promo code right now.'});
    } finally {
      setPromoChecking(false);
    }
  };

  const handleRemovePromo = () => {
    setAppliedPromo(null);
    setPromoInput('');
    setPromoFeedback(null);
  };

  // Check if all products in cart are Free Delivery
  const allItemsFreeDelivery =
    resolvedItems.length > 0 &&
    resolvedItems.every((entry) => entry.product.deliveryType === 'free');

  const qualifiesByThreshold =
    settings.enableFreeDeliveryThreshold && subtotal >= settings.freeDeliveryThreshold;

  const baseDeliveryFee =
    deliveryArea === 'inside_dhaka' ? settings.insideDhakaFee : settings.outsideDhakaFee;

  const deliveryFee =
    resolvedItems.length === 0 || allItemsFreeDelivery || qualifiesByThreshold
      ? 0
      : baseDeliveryFee;

  const total = Math.max(0, subtotal - prepayDiscount - promoDiscount) + deliveryFee;

  const remainingForFree = Math.max(0, settings.freeDeliveryThreshold - subtotal);
  const freeProgress = Math.min(
    100,
    Math.round((subtotal / Math.max(1, settings.freeDeliveryThreshold)) * 100),
  );

  const applySavedAddress = (saved: SavedAddress) => {
    setCustomerName(saved.recipientName);
    setPhone(saved.phone);
    setAddress(saved.address);
    setCity(saved.city);
    onChangeDeliveryArea(saved.deliveryArea);
  };

  const handleCheckoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !phone.trim() || !address.trim()) {
      setFormError('Please enter your full name, mobile number, and delivery address.');
      return;
    }
    setFormError('');

    const order: OrderRecord = {
      id: `ST-${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 90)}`,
      createdAt: new Date().toLocaleString(),
      customerName: customerName.trim(),
      phone: phone.trim(),
      address: address.trim(),
      city: city.trim() || (deliveryArea === 'inside_dhaka' ? 'Dhaka' : 'Outside Dhaka'),
      deliveryArea,
      paymentMethod,
      subtotal,
      discount: prepayDiscount,
      promoCode: effectivePromo ? effectivePromo.code : undefined,
      promoDiscount: effectivePromo && promoDiscount > 0 ? promoDiscount : undefined,
      deliveryFee,
      total,
      status: 'Confirmed',
      items: resolvedItems.map((entry) => ({
        productId: entry.product.id,
        name: entry.product.name,
        optionLabel: entry.optionLabel,
        quantity: entry.quantity,
        unitPrice: entry.unitPrice,
      })),
    };

    onPlaceOrder(order);
    setLastOrder(order);
    setAppliedPromo(null);
    setPromoInput('');
    setPromoFeedback(null);
    setStep('confirmed');
  };

  const resetAndClose = () => {
    setStep('cart');
    setFormError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping cart and checkout"
      onClick={resetAndClose}
    >
      <aside
        className="w-full max-w-md bg-white h-[100dvh] shadow-2xl flex flex-col justify-between border-l border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-4 sm:px-5 py-3 sm:py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => setStep('cart')}
                aria-label="Back to cart"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              {step === 'cart' && 'Shopping Cart'}
              {step === 'checkout' && 'Checkout Details'}
              {step === 'confirmed' && 'Order Confirmed'}
            </h2>
          </div>

          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close cart drawer"
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div ref={bodyScrollRef} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {step === 'confirmed' && lastOrder ? (
            <div className="py-6 space-y-5">
              <div className="text-center space-y-2">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                <h3 className="text-xl font-bold text-slate-900">
                  Order #{lastOrder.id} Confirmed
                </h3>
                <p className="text-sm text-slate-600">
                  Preparing shipment for <span className="font-semibold">{lastOrder.customerName}</span> ({lastOrder.city}).
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Payment Method</span>
                  <span className="font-semibold text-slate-900">
                    {lastOrder.paymentMethod === 'prepay' ? 'Pre-payment (15% Off)' : 'Cash on Delivery'}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Delivery Zone</span>
                  <span className="font-semibold text-slate-900">
                    {lastOrder.deliveryArea === 'inside_dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Delivery Address</span>
                  <span className="font-medium text-slate-900 text-right max-w-[200px]">
                    {lastOrder.address}, {lastOrder.city}
                  </span>
                </div>
                <div className="border-t border-slate-200 pt-2.5 space-y-1.5">
                  {lastOrder.items.map((it, idx) => (
                    <div key={`${it.name}-${idx}`} className="flex justify-between text-xs text-slate-700">
                      <span className="truncate pr-2">
                        {it.quantity}× {it.name}
                      </span>
                      <span className="tabular-nums font-medium shrink-0">
                        ৳{(it.unitPrice * it.quantity).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-slate-200 pt-2.5 flex justify-between text-xs text-slate-600">
                  <span>Courier Charge</span>
                  <span className="tabular-nums font-semibold text-slate-900">
                    {lastOrder.deliveryFee === 0 ? 'Free' : `৳${lastOrder.deliveryFee}`}
                  </span>
                </div>
                {lastOrder.promoCode && (lastOrder.promoDiscount ?? 0) > 0 && (
                  <div className="flex justify-between text-xs text-emerald-700 font-semibold">
                    <span>Promo Coupon ({lastOrder.promoCode})</span>
                    <span className="tabular-nums">
                      -৳{(lastOrder.promoDiscount ?? 0).toLocaleString()}
                    </span>
                  </div>
                )}
                <div className="border-t border-slate-200 pt-2.5 flex justify-between font-bold text-slate-900">
                  <span>Total Payable</span>
                  <span className="text-[#D90479] tabular-nums">৳{lastOrder.total.toLocaleString()}</span>
                </div>
              </div>

              <p className="text-xs text-slate-500 text-center">
                Use Order ID <span className="font-mono font-semibold text-slate-800">{lastOrder.id}</span> anytime in Track Order.
              </p>

              <button
                type="button"
                onClick={resetAndClose}
                className="w-full py-2.5 px-4 bg-[#0D2B4E] hover:bg-[#091F3A] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          ) : resolvedItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
              <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">Your cart is empty</h3>
              <p className="text-sm text-slate-500 max-w-xs">
                Explore Flash Sale deals or browse Product Categories to add items.
              </p>
              <button
                type="button"
                onClick={resetAndClose}
                className="mt-2 py-2 px-5 bg-[#D90479] hover:bg-[#B80366] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Browse Products
              </button>
            </div>
          ) : step === 'cart' ? (
            <div className="space-y-5">
              {/* Delivery Status Banner & Area Selector */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <Truck className="w-4 h-4 text-[#D90479] shrink-0" aria-hidden="true" />
                  {allItemsFreeDelivery ? (
                    <span className="text-emerald-700 font-semibold">
                      Free Delivery applies to all items in your cart
                    </span>
                  ) : settings.enableFreeDeliveryThreshold ? (
                    remainingForFree > 0 ? (
                      <span>
                        Add <strong className="text-slate-900 tabular-nums">৳{remainingForFree.toLocaleString()}</strong> more for Free Delivery
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-semibold">
                        Unlocked: Free Delivery on your order
                      </span>
                    )
                  ) : (
                    <span>
                      Courier Charge:{' '}
                      <strong className="text-slate-900 tabular-nums">
                        Inside Dhaka ৳{settings.insideDhakaFee} · Outside Dhaka ৳{settings.outsideDhakaFee}
                      </strong>
                    </span>
                  )}
                </div>

                {settings.enableFreeDeliveryThreshold && !allItemsFreeDelivery && (
                  <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#D90479] transition-all duration-300"
                      style={{width: `${freeProgress}%`}}
                    />
                  </div>
                )}

                {!allItemsFreeDelivery && !qualifiesByThreshold && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onChangeDeliveryArea('inside_dhaka')}
                      className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        deliveryArea === 'inside_dhaka'
                          ? 'border-[#0D2B4E] bg-[#0D2B4E] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      Inside Dhaka (৳{settings.insideDhakaFee})
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeDeliveryArea('outside_dhaka')}
                      className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        deliveryArea === 'outside_dhaka'
                          ? 'border-[#0D2B4E] bg-[#0D2B4E] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      Outside Dhaka (৳{settings.outsideDhakaFee})
                    </button>
                  </div>
                )}
              </div>

              {/* Cart Items */}
              <div className="divide-y divide-slate-100">
                {resolvedItems.map((entry) => (
                  <div
                    key={`${entry.productId}-${entry.optionLabel ?? 'default'}`}
                    className="py-3.5 flex gap-3.5"
                  >
                    <div className="w-16 h-16 rounded-lg bg-slate-50 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center p-1">
                      <ProductVisual
                        imageSrc={entry.product.imageSrc}
                        visualVariant={entry.product.visualVariant}
                        alt={entry.product.name}
                        compact
                        className="object-contain"
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold text-slate-900 line-clamp-1">
                          {entry.product.name}
                        </h4>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(entry.productId, entry.optionLabel)}
                          aria-label={`Remove ${entry.product.name}`}
                          className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="text-xs text-slate-500 mt-0.5">
                        {entry.optionLabel ? `${entry.optionLabel} · ` : ''}
                        {entry.product.deliveryType === 'free' ? 'Free Delivery' : 'Courier Delivery'}
                      </p>

                      <div className="flex items-center justify-between mt-2.5">
                        <div className="inline-flex items-center border border-slate-200 rounded-md">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry.productId, entry.optionLabel, -1)}
                            aria-label="Decrease quantity"
                            className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center text-xs font-semibold tabular-nums">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry.productId, entry.optionLabel, 1)}
                            aria-label="Increase quantity"
                            className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="text-sm font-bold text-slate-900 tabular-nums">
                          ৳{entry.lineTotal.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700 leading-relaxed">
                Complete your shipping details below and click{' '}
                <strong className="text-slate-900">Place Order</strong>, or call{' '}
                <a
                  href={`tel:${settings.supportPhone}`}
                  className="inline-flex items-center gap-1 font-bold text-[#D90479] hover:underline"
                >
                  <Phone className="w-3 h-3" /> {settings.supportPhone}
                </a>
              </div>

              {savedAddresses.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                    Quick Fill Saved Address
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {savedAddresses.map((sa) => (
                      <button
                        key={sa.id}
                        type="button"
                        onClick={() => applySavedAddress(sa)}
                        className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:border-[#D90479] text-slate-700 cursor-pointer"
                      >
                        <MapPin className="w-3 h-3 text-[#D90479]" />
                        <span>{sa.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Tanvir Rahman"
                    className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Delivery Address *
                  </label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House, Road, Block / Area"
                    className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Select Delivery Area *
                  </label>
                  <select
                    value={deliveryArea}
                    onChange={(e) => {
                      const next = e.target.value as DeliveryArea;
                      onChangeDeliveryArea(next);
                      setCity(next === 'inside_dhaka' ? 'Dhaka' : 'Outside Dhaka');
                    }}
                    className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#D90479]"
                  >
                    <option value="inside_dhaka">
                      Inside Dhaka — ৳{settings.insideDhakaFee}
                    </option>
                    <option value="outside_dhaka">
                      Outside Dhaka — ৳{settings.outsideDhakaFee}
                    </option>
                  </select>
                </div>
              </div>

              {/* Payment Method */}
              <div className="space-y-2 pt-1">
                <span className="text-xs font-semibold text-slate-700 block">
                  Payment Method
                </span>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cod')}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      paymentMethod === 'cod'
                        ? 'border-[#D90479] bg-pink-50/50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900">Cash on Delivery (COD)</div>
                    <div className="text-xs text-slate-500">Pay at your doorstep when delivered</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('prepay')}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      paymentMethod === 'prepay'
                        ? 'border-[#D90479] bg-pink-50/50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900">
                        Pre-payment (15% Savings)
                      </span>
                      <span className="text-xs font-bold text-[#D90479]">Save 15%</span>
                    </div>
                    <div className="text-xs text-slate-500">bKash / Nagad / Card instant discount</div>
                  </button>
                </div>
              </div>

              {formError && (
                <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {formError}
                </p>
              )}
            </form>
          )}

          {/* Promo Code & Cost Breakdown (inside scrollable body so Checkout Details is never crushed on mobile) */}
          {resolvedItems.length > 0 && step !== 'confirmed' && (
            <div className="pt-2 space-y-3 border-t border-slate-200">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                {effectivePromo ? (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 text-emerald-700 font-semibold min-w-0">
                      <Tag className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-mono">{effectivePromo.code}</span>
                      <span className="truncate font-normal text-slate-600">
                        (-৳{promoDiscount.toLocaleString()})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemovePromo}
                      className="text-slate-400 hover:text-rose-600 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={promoInput}
                        onChange={(e) => {
                          setPromoInput(e.target.value.toUpperCase());
                          if (promoFeedback) setPromoFeedback(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleApplyPromo();
                          }
                        }}
                        placeholder="Enter promo code"
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-base sm:text-xs font-mono uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
                      />
                      <button
                        type="button"
                        disabled={promoChecking}
                        onClick={() => {
                          void handleApplyPromo();
                        }}
                        className="px-3 py-1.5 bg-[#0D2B4E] hover:bg-[#D90479] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        {promoChecking ? '...' : 'Apply'}
                      </button>
                    </div>

                    {activePromoProblem && (
                      <p className="text-[11px] font-medium text-amber-700">{activePromoProblem}</p>
                    )}

                    {promoFeedback && promoFeedback.type === 'err' && (
                      <p className="text-[11px] font-medium text-rose-600">{promoFeedback.text}</p>
                    )}
                  </>
                )}
              </div>

              <div className="space-y-1.5 text-sm bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums font-medium text-slate-900">
                    ৳{subtotal.toLocaleString()}
                  </span>
                </div>
                {prepayDiscount > 0 && (
                  <div className="flex justify-between text-[#D90479]">
                    <span>Pre-payment Savings (15%)</span>
                    <span className="tabular-nums font-semibold">
                      -৳{prepayDiscount.toLocaleString()}
                    </span>
                  </div>
                )}
                {effectivePromo && promoDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Promo Discount ({effectivePromo.code})</span>
                    <span className="tabular-nums font-semibold">
                      -৳{promoDiscount.toLocaleString()}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>
                    Delivery ({deliveryArea === 'inside_dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'})
                  </span>
                  <span className="tabular-nums font-semibold text-slate-900">
                    {deliveryFee === 0 ? 'Free (৳0)' : `+৳${deliveryFee}`}
                  </span>
                </div>
                <div className="flex justify-between text-base font-bold text-slate-900 pt-1.5 border-t border-slate-200">
                  <span>Total</span>
                  <span className="tabular-nums text-[#D90479]">৳{total.toLocaleString()}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Compact Sticky Action Footer */}
        {resolvedItems.length > 0 && step !== 'confirmed' && (
          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-white shrink-0">
            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full py-3 px-4 bg-[#D90479] hover:bg-[#B80366] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Proceed to Checkout · ৳{total.toLocaleString()}
              </button>
            ) : (
              <button
                type="submit"
                form="checkout-form"
                className="w-full py-3 px-4 bg-[#D90479] hover:bg-[#B80366] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Place Order · ৳{total.toLocaleString()}
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};
