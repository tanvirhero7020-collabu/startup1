import type {OrderRecord, OrderStatus} from '../types/store.ts';

export interface SmsDispatchResult {
  sent: boolean;
  mode: 'live' | 'preview';
  recipient: string;
}

interface StoreSmsContext {
  shopName: string;
  supportPhone: string;
}

export function normalizeBdPhone(raw: string): {bd: string; e164: string} | null {
  const digits = raw.replace(/[^0-9+]/g, '').trim();
  if (!digits) return null;

  if (digits.startsWith('+')) {
    const cleanDigits = digits.slice(1).replace(/\D/g, '');
    if (cleanDigits.length < 10) return null;
    return {bd: cleanDigits, e164: `+${cleanDigits}`};
  }

  const onlyDigits = digits.replace(/\D/g, '');
  if (onlyDigits.startsWith('880') && onlyDigits.length >= 13) {
    return {bd: onlyDigits, e164: `+${onlyDigits}`};
  }
  if (onlyDigits.startsWith('01') && onlyDigits.length === 11) {
    return {bd: `88${onlyDigits}`, e164: `+88${onlyDigits}`};
  }
  if (onlyDigits.startsWith('1') && onlyDigits.length === 10) {
    return {bd: `880${onlyDigits}`, e164: `+880${onlyDigits}`};
  }
  if (onlyDigits.length >= 10) {
    return {bd: onlyDigits, e164: `+${onlyDigits}`};
  }
  return null;
}

async function dispatchRawSms(toRaw: string, message: string, refId: string): Promise<'live' | 'unconfigured' | 'failed'> {
  const phone = normalizeBdPhone(toRaw);
  if (!phone) return 'failed';

  const bulkKey = process.env['BULKSMSBD_API_KEY']?.trim();
  const bulkSender = process.env['BULKSMSBD_SENDER_ID']?.trim();
  const sslToken = process.env['SSLWIRELESS_API_TOKEN']?.trim();
  const sslSid = process.env['SSLWIRELESS_SID']?.trim();
  const twilioSid = process.env['TWILIO_ACCOUNT_SID']?.trim();
  const twilioAuth = process.env['TWILIO_AUTH_TOKEN']?.trim();
  const twilioFrom = process.env['TWILIO_FROM_NUMBER']?.trim();
  const webhookUrl = process.env['SMS_WEBHOOK_URL']?.trim();
  const webhookAuth = process.env['SMS_WEBHOOK_AUTH']?.trim();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    // 1. BulkSMSBD (Bangladesh)
    if (bulkKey && bulkSender) {
      const url = new URL('https://bulksmsbd.net/api/smsapi');
      url.searchParams.set('api_key', bulkKey);
      url.searchParams.set('type', 'text');
      url.searchParams.set('number', phone.bd);
      url.searchParams.set('senderid', bulkSender);
      url.searchParams.set('message', message);

      const res = await fetch(url.toString(), {method: 'GET', signal: controller.signal});
      const text = await res.text();
      if (res.ok && !text.includes('100') && !text.toLowerCase().includes('error')) {
        return 'live';
      }
      try {
        const parsed = JSON.parse(text) as {response_code?: number};
        if (parsed.response_code === 202) return 'live';
      } catch {}
      console.warn('BulkSMSBD rejected SMS:', text.slice(0, 200));
      return 'failed';
    }

    // 2. SSL Wireless (Bangladesh)
    if (sslToken && sslSid) {
      const res = await fetch('https://smsplus.sslwireless.com/api/v3/send-sms', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify({
          api_token: sslToken,
          sid: sslSid,
          msisdn: phone.bd,
          sms: message,
          csms_id: refId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || String(Date.now()),
        }),
        signal: controller.signal,
      });
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as {status_code?: number; status?: string};
        if (data.status_code === 200 || data.status === 'SUCCESS') return 'live';
      }
      console.warn('SSL Wireless SMS failed with HTTP', res.status);
      return 'failed';
    }

    // 3. Twilio (Global & Bangladesh)
    if (twilioSid && twilioAuth && twilioFrom) {
      const authHeader = Buffer.from(`${twilioSid}:${twilioAuth}`).toString('base64');
      const params = new URLSearchParams({
        To: phone.e164,
        From: twilioFrom,
        Body: message,
      });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
          signal: controller.signal,
        },
      );
      if (res.ok) return 'live';
      console.warn('Twilio SMS failed with HTTP', res.status);
      return 'failed';
    }

    // 4. Generic Webhook SMS Gateway
    if (webhookUrl) {
      const headers: Record<string, string> = {'Content-Type': 'application/json'};
      if (webhookAuth) headers['Authorization'] = webhookAuth;
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({to: phone.e164, number: phone.bd, message, refId}),
        signal: controller.signal,
      });
      if (res.ok) return 'live';
      console.warn('Custom SMS webhook failed with HTTP', res.status);
      return 'failed';
    }

    return 'unconfigured';
  } catch (err) {
    console.warn('SMS dispatch error:', err);
    return 'failed';
  } finally {
    clearTimeout(timeout);
  }
}

export async function sendOrderSmsNotification(
  order: OrderRecord,
  context: StoreSmsContext,
): Promise<SmsDispatchResult> {
  const paymentLabel = order.paymentMethod === 'prepay' ? 'Pre-paid' : 'Cash on Delivery';
  const etaLabel = order.deliveryArea === 'inside_dhaka' ? '24-48 hrs' : '2-4 days';
  const customerMessage = `${context.shopName}: Hi ${order.customerName}, your order #${order.id} (Tk ${order.total.toLocaleString()}, ${paymentLabel}) is confirmed! Est. delivery: ${etaLabel}. Helpline: ${context.supportPhone}`;

  const status = await dispatchRawSms(order.phone, customerMessage, order.id);

  const adminPhone = process.env['ADMIN_NOTIFY_PHONE']?.trim();
  if (adminPhone && status !== 'unconfigured') {
    const adminMsg = `${context.shopName} New Order #${order.id}: ${order.customerName} (${order.phone}), Tk ${order.total.toLocaleString()}, ${order.city}.`;
    dispatchRawSms(adminPhone, adminMsg, `${order.id}-adm`).catch(() => {});
  }

  return {
    sent: status === 'live',
    mode: status === 'live' ? 'live' : 'preview',
    recipient: order.phone,
  };
}

export async function sendOrderStatusSmsNotification(
  order: OrderRecord,
  newStatus: OrderStatus,
  context: StoreSmsContext,
): Promise<void> {
  if (newStatus !== 'Out for Delivery' && newStatus !== 'Delivered') return;
  const msg =
    newStatus === 'Out for Delivery'
      ? `${context.shopName}: Good news ${order.customerName}! Your order #${order.id} (Tk ${order.total.toLocaleString()}) is out for delivery. Helpline: ${context.supportPhone}`
      : `${context.shopName}: Your order #${order.id} has been delivered. Thank you for shopping with us!`;
  await dispatchRawSms(order.phone, msg, `${order.id}-${newStatus}`).catch(() => {});
}
