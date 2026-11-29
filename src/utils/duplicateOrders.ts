import { normalizeBdPhone } from './courierDisplay';

// Same customer, several orders close together (often by mistake).

const toMs = (o: any): number => {
  const c = o?.createdAt;
  if (!c) return 0;
  if (typeof c === 'number') return c;
  if (typeof c?.seconds === 'number') return c.seconds * 1000;
  if (typeof c?.toMillis === 'function') return c.toMillis();
  const t = Date.parse(String(c));
  return Number.isFinite(t) ? t : 0;
};

const isActive = (o: any) => o && !o.deleted && o.status !== 'cancelled' && o.status !== 'returned';

/**
 * For each order id: the other active orders from the same number placed within `windowHours`.
 * Only orders that are still open count, so after cancelling the extras the mark goes away.
 */
export function findSameNumberOrders(orders: any[], windowHours = 24): Map<string, any[]> {
  const byPhone = new Map<string, any[]>();
  for (const o of orders || []) {
    if (!isActive(o)) continue;
    const p = normalizeBdPhone(String(o.customerPhone || o.phone || ''));
    if (p.length < 11) continue;
    const list = byPhone.get(p) || [];
    list.push(o);
    byPhone.set(p, list);
  }
  const out = new Map<string, any[]>();
  const win = windowHours * 3600 * 1000;
  for (const list of byPhone.values()) {
    if (list.length < 2) continue;
    for (const o of list) {
      const t = toMs(o);
      const others = list.filter((x) => x !== o && (!t || !toMs(x) || Math.abs(toMs(x) - t) <= win));
      if (others.length) out.set(String(o.id), others);
    }
  }
  return out;
}

// ---- customer side: remember orders placed from this phone/browser ----
const KEY = 'ishopbd_recent_orders';

export function rememberPlacedOrder(phone: string, orderId: string) {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    list.unshift({ phone: normalizeBdPhone(phone), orderId: String(orderId), at: Date.now() });
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 10)));
  } catch {}
}

/** The last order from this number placed on this device in the last `hours`, if any. */
export function recentOrderFor(phone: string, hours = 6, now = Date.now()): { orderId: string; at: number } | null {
  try {
    const p = normalizeBdPhone(phone);
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    const hit = list.find((x: any) => x.phone === p && now - Number(x.at) < hours * 3600 * 1000);
    return hit ? { orderId: String(hit.orderId), at: Number(hit.at) } : null;
  } catch {
    return null;
  }
}

/** Ask before a second order from the same number; true = go ahead. */
export function confirmAnotherOrder(phone: string): boolean {
  const prev = recentOrderFor(phone);
  if (!prev || typeof window === 'undefined') return true;
  const mins = Math.max(1, Math.round((Date.now() - prev.at) / 60000));
  const when = mins < 60 ? `${mins} মিনিট আগে` : `${Math.round(mins / 60)} ঘণ্টা আগে`;
  return window.confirm(
    `এই নম্বর থেকে ${when} একটি অর্ডার (#${prev.orderId.slice(-6).toUpperCase()}) নেওয়া হয়েছে।\n\n` +
      `আরেকটি আলাদা অর্ডার দিতে চাইলে OK চাপুন।\n` +
      `আগের অর্ডারেই কিছু যোগ বা বদল করতে চাইলে Cancel চেপে আমাদের সাপোর্টে জানান — একটাই পার্সেলে পাঠিয়ে দেব।`,
  );
}
