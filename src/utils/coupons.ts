// Coupons: a code that gives chosen products a discount (percent or fixed taka)
// and/or a delivery offer (free delivery or a set delivery charge).
// Kept in config/siteConfig.coupons (the site already reads that document everywhere).

export type CouponDiscountType = 'percent' | 'fixed' | 'none';
export type CouponDeliveryType = 'normal' | 'free' | 'custom';

export interface Coupon {
  id: string;
  code: string; // upper case, no spaces
  /** older coupons have no type: they are percent coupons */
  discountType?: CouponDiscountType;
  percent: number; // 1 - 90, used when discountType is percent
  /** taka off the whole order, used when discountType is fixed */
  amount?: number;
  delivery?: CouponDeliveryType;
  /** delivery charge in taka when delivery is custom */
  deliveryCharge?: number;
  /** products the code works on; empty = every product */
  productIds: string[];
  active: boolean;
  /** last day it works (YYYY-MM-DD, Dhaka), optional */
  expiresOn?: string | null;
  note?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const cleanCouponCode = (raw: string) =>
  String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);

export const discountTypeOf = (c: Coupon): CouponDiscountType =>
  c.discountType === 'fixed' || c.discountType === 'none' ? c.discountType : 'percent';
export const deliveryTypeOf = (c: Coupon): CouponDeliveryType =>
  c.delivery === 'free' || c.delivery === 'custom' ? c.delivery : 'normal';

/** Does the coupon give anything at all? */
export function couponHasBenefit(c: Coupon): boolean {
  const d = discountTypeOf(c);
  if (d === 'percent' && Number(c.percent) > 0) return true;
  if (d === 'fixed' && Number(c.amount) > 0) return true;
  return deliveryTypeOf(c) !== 'normal';
}

/** Short Bangla text of what the coupon gives, e.g. "10% ছাড় + ফ্রি ডেলিভারি". */
export function couponLabel(c: Coupon): string {
  const parts: string[] = [];
  const d = discountTypeOf(c);
  if (d === 'percent' && Number(c.percent) > 0) parts.push(`${c.percent}% ছাড়`);
  if (d === 'fixed' && Number(c.amount) > 0) parts.push(`৳${c.amount} ছাড়`);
  const dl = deliveryTypeOf(c);
  if (dl === 'free') parts.push('ফ্রি ডেলিভারি');
  if (dl === 'custom') parts.push(`ডেলিভারি ৳${Math.max(0, Number(c.deliveryCharge) || 0)}`);
  return parts.join(' + ');
}

const dhakaToday = (now: Date) => new Date(now.getTime() + 6 * 3600 * 1000).toISOString().slice(0, 10);

export function isCouponLive(c: Coupon | null | undefined, now = new Date()): boolean {
  if (!c || !c.active) return false;
  if (!couponHasBenefit(c)) return false;
  if (c.expiresOn && dhakaToday(now) > c.expiresOn) return false;
  return true;
}

const productIdOf = (item: any) => String(item?.product?.id ?? item?.productId ?? item?.id ?? '');

/** Is this cart line covered by the coupon? */
export const couponCoversItem = (c: Coupon, item: any) =>
  !c.productIds?.length || c.productIds.map(String).includes(productIdOf(item));

/** Is any of these items covered by the coupon? */
export const couponApplies = (items: any[], c: Coupon | null | undefined) =>
  Boolean(c) && (items || []).some((it) => couponCoversItem(c!, it));

/**
 * Taka off for these items (delivery not included).
 * Percent: each covered line gets `percent` off its own total, rounded down.
 * Fixed: `amount` off once per order, never more than the covered products cost.
 * `priceOf(item)` is the unit price the customer pays for that line.
 */
export function couponDiscount(items: any[], c: Coupon | null | undefined, priceOf: (item: any) => number, now = new Date()): number {
  if (!isCouponLive(c, now)) return 0;
  const type = discountTypeOf(c!);
  if (type === 'none') return 0;
  let covered = 0;
  let cut = 0;
  const pct = Math.min(90, Math.max(0, Number(c!.percent) || 0));
  for (const item of items || []) {
    if (!couponCoversItem(c!, item)) continue;
    const line = (Number(priceOf(item)) || 0) * (Number(item?.quantity) || 1);
    covered += line;
    cut += Math.floor((line * pct) / 100);
  }
  if (type === 'fixed') return Math.max(0, Math.min(Math.floor(Number(c!.amount) || 0), Math.floor(covered)));
  return cut;
}

/**
 * Delivery charge after the coupon. `base` is the normal charge for the order.
 * Free delivery makes it 0; a set charge replaces it but never makes delivery dearer.
 * Works only when the order has at least one product the coupon covers.
 */
export function couponDeliveryCharge(base: number, c: Coupon | null | undefined, items: any[], now = new Date()): number {
  const normal = Math.max(0, Number(base) || 0);
  if (!isCouponLive(c, now) || !couponApplies(items, c)) return normal;
  const type = deliveryTypeOf(c!);
  if (type === 'free') return 0;
  if (type === 'custom') return Math.min(normal, Math.max(0, Math.floor(Number(c!.deliveryCharge) || 0)));
  return normal;
}

/** Find a code the customer typed. Gives the coupon, or a reason in Bangla. */
export function checkCouponCode(
  coupons: Coupon[] | undefined,
  rawCode: string,
  items: any[],
  now = new Date(),
): { coupon: Coupon | null; error: string } {
  const code = cleanCouponCode(rawCode);
  if (!code) return { coupon: null, error: 'কুপন কোড লিখুন' };
  const c = (coupons || []).find((x) => cleanCouponCode(x.code) === code);
  if (!c) return { coupon: null, error: 'এই কুপন কোডটি সঠিক নয়' };
  if (!c.active) return { coupon: null, error: 'এই কুপনটি এখন বন্ধ আছে' };
  if (!isCouponLive(c, now)) return { coupon: null, error: 'এই কুপনের মেয়াদ শেষ হয়ে গেছে' };
  if (!(items || []).some((it) => couponCoversItem(c, it))) {
    return { coupon: null, error: 'এই কুপন আপনার বাছাই করা পণ্যে প্রযোজ্য নয়' };
  }
  return { coupon: c, error: '' };
}

/** The live version of an applied coupon (admin may have changed or stopped it since). */
export function currentCoupon(coupons: Coupon[] | undefined, applied: Coupon | null | undefined, now = new Date()): Coupon | null {
  if (!applied) return null;
  const fresh = (coupons || []).find((x) => x.id === applied.id || cleanCouponCode(x.code) === cleanCouponCode(applied.code));
  return fresh && isCouponLive(fresh, now) ? fresh : null;
}

/**
 * Looks one code up on the server (the coupon list itself is private to the admin).
 * Returns the matching coupon in a list, [] when the code is unknown, or `fallback`
 * when the server cannot answer (dev server, offline), so local testing keeps working.
 */
export async function lookupCoupon(rawCode: string, fallback: Coupon[] = []): Promise<Coupon[]> {
  const code = cleanCouponCode(rawCode);
  if (!code) return [];
  try {
    const res = await fetch('/api/check-coupon', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    const data = res.ok ? await res.json().catch(() => null) : null;
    if (data && data.success === true) {
      if (data.coupon) return [data.coupon as Coupon];
      // Not in the private list: it may still sit in the old public list until the admin
      // opens the Coupons page once (which moves them over)
      return fallback.filter((c) => cleanCouponCode(c.code) === code);
    }
  } catch {}
  return fallback;
}
