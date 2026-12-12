declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
  }
}

export interface PixelEventLog {
  id: string;
  eventName: string;
  details: string;
  timestamp: string;
}

let initializedPixelId: string | null = null;

export function isValidPixelId(pixelId: string): boolean {
  return /^\d{8,20}$/.test(pixelId.trim());
}

export function initFacebookPixel(pixelId: string): boolean {
  const cleanId = pixelId.trim();
  if (!isValidPixelId(cleanId)) return false;

  if (initializedPixelId === cleanId && typeof window.fbq === 'function') {
    return true;
  }

  if (typeof window.fbq !== 'function') {
    const fbqStub: ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue: unknown[][];
      loaded?: boolean;
      version?: string;
      push?: (...args: unknown[]) => void;
    } = function (...args: unknown[]) {
      if (fbqStub.callMethod) {
        fbqStub.callMethod(...args);
      } else {
        fbqStub.queue.push(args);
      }
    };
    fbqStub.queue = [];
    fbqStub.loaded = true;
    fbqStub.version = '2.0';
    fbqStub.push = fbqStub;
    window.fbq = fbqStub;
    window._fbq = fbqStub;

    const existingScript = document.getElementById('fb-pixel-sdk');
    if (!existingScript) {
      const script = document.createElement('script');
      script.id = 'fb-pixel-sdk';
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.appendChild(script);
    }
  }

  window.fbq('init', cleanId);
  window.fbq('track', 'PageView');
  initializedPixelId = cleanId;
  return true;
}

export function trackPixelEvent(
  enabled: boolean,
  pixelId: string,
  eventName: 'PageView' | 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'Purchase',
  params?: Record<string, unknown>,
): boolean {
  if (!enabled || !isValidPixelId(pixelId)) return false;
  if (initializedPixelId !== pixelId.trim()) {
    initFacebookPixel(pixelId);
  }
  if (typeof window.fbq === 'function') {
    if (params) {
      window.fbq('track', eventName, params);
    } else {
      window.fbq('track', eventName);
    }
    return true;
  }
  return false;
}
