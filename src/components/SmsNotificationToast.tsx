import React, {useEffect, useState} from 'react';
import {ArrowRight, MessageSquareText, Smartphone, X} from 'lucide-react';
import {OrderRecord} from '../types/store';

export interface SmsNotificationData {
  id: string;
  order: OrderRecord;
  shopName: string;
  supportPhone: string;
  deliveredLive?: boolean;
}

interface SmsNotificationToastProps {
  notification: SmsNotificationData | null;
  onDismiss: () => void;
  onTrackOrder: () => void;
}

export const SmsNotificationToast: React.FC<SmsNotificationToastProps> = ({
  notification,
  onDismiss,
  onTrackOrder,
}) => {
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    setIsPaused(false);
  }, [notification?.id]);

  useEffect(() => {
    if (!notification || isPaused) return;
    const timer = setTimeout(onDismiss, 9000);
    return () => clearTimeout(timer);
  }, [notification, isPaused, onDismiss]);

  if (!notification) return null;

  const {order, shopName, supportPhone} = notification;
  const paymentLabel =
    order.paymentMethod === 'prepay' ? 'Pre-paid' : 'Cash on Delivery';
  const etaLabel =
    order.deliveryArea === 'inside_dhaka' ? '24–48 hrs' : '2–4 days';

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="fixed top-4 right-4 left-4 sm:left-auto sm:w-[375px] z-[60] bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-300"
    >
      {/* Notification Header */}
      <div className="bg-[#0D2B4E] px-3.5 py-2.5 flex items-center justify-between text-white">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-lg bg-[#D90479] flex items-center justify-center shrink-0">
            <MessageSquareText className="w-3.5 h-3.5 text-white" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold leading-tight truncate">
              {notification.deliveredLive ? 'SMS Sent to Mobile' : 'Order Confirmation SMS'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-slate-300">Just now</span>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss SMS notification"
            className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* SMS Message Body */}
      <div className="p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <Smartphone className="w-3.5 h-3.5 text-[#D90479]" aria-hidden="true" />
            To: <span className="font-mono font-semibold text-slate-900">{order.phone}</span>
          </span>
          <span className="font-semibold text-[#0D2B4E] truncate max-w-[130px]">{shopName}</span>
        </div>

        <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-3 text-xs text-slate-700 leading-relaxed">
          <p>
            <strong className="text-slate-900">{shopName}:</strong> Hi{' '}
            <span className="font-medium text-slate-900">{order.customerName}</span>, your order{' '}
            <span className="font-mono font-semibold text-[#D90479]">#{order.id}</span> (
            <span className="tabular-nums font-semibold text-slate-900">
              ৳{order.total.toLocaleString()}
            </span>
            , {paymentLabel}) is confirmed! Est. delivery: {etaLabel}. Helpline: {supportPhone}
          </p>
        </div>

        <div className="flex items-center justify-between text-xs pt-0.5">
          <span className="text-[11px] text-slate-500">
            {order.items.reduce((sum, item) => sum + item.quantity, 0)} item(s) ·{' '}
            {order.deliveryArea === 'inside_dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'}
          </span>
          <button
            type="button"
            onClick={onTrackOrder}
            className="inline-flex items-center gap-1 font-semibold text-[#D90479] hover:text-[#B80366] cursor-pointer"
          >
            <span>Track Order</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};
