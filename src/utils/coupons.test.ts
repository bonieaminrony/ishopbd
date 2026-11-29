import { describe, it, expect, vi, afterEach } from 'vitest';
import { lookupCoupon, checkCouponCode, couponDeliveryCharge, couponDiscount, couponLabel, currentCoupon, isCouponLive, Coupon } from './coupons';

const koti: Coupon = { id: 'c1', code: 'KOTI10', percent: 10, productIds: ['p1', 'p2'], active: true };
const price = (it: any) => it.product.price;
const items = [
  { product: { id: 'p1', price: 1380 }, quantity: 1 },
  { product: { id: 'p9', price: 500 }, quantity: 2 },
];

describe('coupons', () => {
  it('takes the percent off only the chosen products', () => {
    expect(couponDiscount(items, koti, price)).toBe(138);
    expect(couponDiscount(items, { ...koti, productIds: [] }, price)).toBe(138 + 100);
  });
  it('checks the code the customer types', () => {
    expect(checkCouponCode([koti], ' koti10 ', items).coupon?.id).toBe('c1');
    expect(checkCouponCode([koti], 'NOPE', items).error).toContain('সঠিক নয়');
    expect(checkCouponCode([{ ...koti, active: false }], 'KOTI10', items).error).toContain('বন্ধ');
    expect(checkCouponCode([koti], 'KOTI10', [{ product: { id: 'p9', price: 1 }, quantity: 1 }]).error).toContain('প্রযোজ্য নয়');
  });
  it('stops after the last day (Dhaka time)', () => {
    const c = { ...koti, expiresOn: '2026-11-29' };
    expect(isCouponLive(c, new Date('2026-11-29T17:00:00Z'))).toBe(true); // 11 PM Dhaka
    expect(isCouponLive(c, new Date('2026-11-29T18:30:00Z'))).toBe(false); // 00:30 next day
  });
  it('follows what the admin changed after it was applied', () => {
    expect(currentCoupon([{ ...koti, percent: 15 }], koti)?.percent).toBe(15);
    expect(currentCoupon([{ ...koti, active: false }], koti)).toBeNull();
    expect(currentCoupon([], koti)).toBeNull();
  });
  it('takes a fixed amount once, never more than the products cost', () => {
    const fixed: Coupon = { ...koti, discountType: 'fixed', amount: 200 };
    expect(couponDiscount(items, fixed, price)).toBe(200);
    expect(couponDiscount(items, { ...fixed, amount: 5000 }, price)).toBe(1380);
    expect(couponDiscount(items, { ...koti, discountType: 'none' }, price)).toBe(0);
  });
  it('gives free delivery or a set delivery charge on covered products only', () => {
    const free: Coupon = { ...koti, discountType: 'none', delivery: 'free' };
    expect(isCouponLive(free)).toBe(true);
    expect(couponDeliveryCharge(130, free, items)).toBe(0);
    expect(couponDeliveryCharge(130, free, [{ product: { id: 'p9' }, quantity: 1 }])).toBe(130);
    const set: Coupon = { ...koti, discountType: 'none', delivery: 'custom', deliveryCharge: 50 };
    expect(couponDeliveryCharge(130, set, items)).toBe(50);
    expect(couponDeliveryCharge(40, set, items)).toBe(40);
    expect(couponDeliveryCharge(130, { ...set, active: false }, items)).toBe(130);
  });
  it('describes what it gives', () => {
    expect(couponLabel(koti)).toBe('10% ছাড়');
    expect(couponLabel({ ...koti, discountType: 'fixed', amount: 100, delivery: 'free' })).toBe('৳100 ছাড় + ফ্রি ডেলিভারি');
    expect(couponLabel({ ...koti, discountType: 'none', delivery: 'custom', deliveryCharge: 50 })).toBe('ডেলিভারি ৳50');
    expect(isCouponLive({ ...koti, discountType: 'none' })).toBe(false);
  });
  describe('asking the server about one code', () => {
    afterEach(() => vi.unstubAllGlobals());
    const answer = (body: any, ok = true) =>
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok, json: async () => body })));
    it('returns only the coupon the server found', async () => {
      answer({ success: true, coupon: koti });
      expect(await lookupCoupon('koti10', [])).toEqual([koti]);
      answer({ success: true, coupon: null });
      expect(await lookupCoupon('NOPE', [koti])).toEqual([]);
      expect(await lookupCoupon('KOTI10', [koti])).toEqual([koti]); // still in the old public list
    });
    it('falls back to the given list when the server cannot answer', async () => {
      answer(null, false);
      expect(await lookupCoupon('KOTI10', [koti])).toEqual([koti]);
      expect(await lookupCoupon('   ', [koti])).toEqual([]);
    });
  });
});
