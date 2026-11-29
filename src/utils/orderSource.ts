/**
 * Where an order came from, worked out from what the shop already saves on each order:
 * ad click ids (fbclid / ttclid / gclid), utm tags, the in-app browser and the referring site.
 * Returns null when nothing tells us, so the admin list shows no badge instead of a guess.
 */
export type OrderSourceKey =
  | 'facebook' | 'instagram' | 'tiktok' | 'youtube' | 'google' | 'whatsapp' | 'imo'
  | 'messenger' | 'phone' | 'pos';

export interface OrderSource {
  key: OrderSourceKey;
  label: string;
  short: string;
}

const SOURCES: Record<OrderSourceKey, OrderSource> = {
  facebook: { key: 'facebook', label: 'Facebook', short: 'FB' },
  instagram: { key: 'instagram', label: 'Instagram', short: 'IG' },
  messenger: { key: 'messenger', label: 'Messenger', short: 'MS' },
  tiktok: { key: 'tiktok', label: 'TikTok', short: 'TT' },
  youtube: { key: 'youtube', label: 'YouTube', short: 'YT' },
  google: { key: 'google', label: 'Google', short: 'G' },
  whatsapp: { key: 'whatsapp', label: 'WhatsApp', short: 'WA' },
  imo: { key: 'imo', label: 'imo', short: 'imo' },
  phone: { key: 'phone', label: 'ফোন অর্ডার (অ্যাডমিন)', short: 'Call' },
  pos: { key: 'pos', label: 'দোকান (POS)', short: 'POS' },
};

const match = (text: string): OrderSourceKey | null => {
  const t = text.toLowerCase();
  if (!t) return null;
  if (/messenger|m\.me\b/.test(t)) return 'messenger';
  if (/instagram|\big\b/.test(t)) return 'instagram';
  if (/facebook|\bfb\b|\bmeta\b|fb\.com|fb\.me/.test(t)) return 'facebook';
  if (/tiktok|tik_tok|\btt\b/.test(t)) return 'tiktok';
  if (/youtube|youtu\.be|\byt\b/.test(t)) return 'youtube';
  if (/whatsapp|wa\.me/.test(t)) return 'whatsapp';
  if (/\bimo\b/.test(t)) return 'imo';
  if (/google|\bgoogle\.|adwords|\bgclid\b/.test(t)) return 'google';
  return null;
};

export function getOrderSource(order: any): OrderSource | null {
  if (!order) return null;
  if (order.isOffline || /pos/i.test(String(order.source || ''))) return SOURCES.pos;
  // Chosen by the admin in Create Order (WhatsApp, Messenger, call ...)
  const chosen = String(order.orderReference || '');
  if (chosen && chosen in SOURCES) return SOURCES[chosen as OrderSourceKey];
  if (order.orderType === 'phone_order' || order.source === 'admin_phone_order' || order.createdByAdmin) return SOURCES.phone;

  const a = order.attribution || {};
  const t = order.trackingSignals || order.tracking || {};

  // 1. Explicit utm_source wins: the shop chose it when making the ad or the link.
  const utm = String(a.utm_source || t.utm_source || '');
  const fromUtm = match(utm);
  if (fromUtm) return SOURCES[fromUtm];

  // 2. Ad click ids.
  if (a.ttclid || t.ttclid) return SOURCES.tiktok;
  if (a.fbclid || a.fbc || t.fbclid) return SOURCES.facebook;
  if (a.gclid || t.gclid) return SOURCES.google;

  // 3. The app the order was placed in.
  const inApp = String(a.inAppBrowser || t.inAppBrowser || '');
  const fromApp = match(inApp);
  if (fromApp) return SOURCES[fromApp];

  // 4. The site that sent the visitor.
  const ref = String(a.referrer || t.referrer || '');
  if (ref && !/ishopbd\.com/i.test(ref)) {
    try {
      const host = new URL(ref).hostname;
      const fromRef = match(host);
      if (fromRef) return SOURCES[fromRef];
    } catch {
      const fromRef = match(ref);
      if (fromRef) return SOURCES[fromRef];
    }
  }
  return null;
}
