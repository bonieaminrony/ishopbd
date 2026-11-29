import { describe, it, expect } from 'vitest';
import { isWebsiteOrder, lowestPrice, orderPriceProblems } from './orderPriceCheck';

const koti = { id: 'k1', name: 'Koti', price: 1380, wholesaleTiers: [{ minQty: 5, price: 1200 }] };
const products = [koti, { id: 'm1', name: 'Mic', price: 990 }];
const coupons: any[] = [{ id: 'c', code: 'KOTI10', percent: 10, productIds: ['k1'], active: true }];
const base = {
  items: [{ product: { id: 'k1', name: 'Koti', price: 1380 }, quantity: 1 }],
  subtotal: 1380,
  deliveryCharge: 70,
  total: 1450,
  status: 'pending',
};

describe('order price check', () => {
  it('passes an honest order, with or without a coupon', () => {
    expect(orderPriceProblems(base, products, coupons)).toEqual([]);
    const withCoupon = { ...base, discount: 138, couponCode: 'KOTI10', total: 1312 };
    expect(orderPriceProblems(withCoupon, products, coupons)).toEqual([]);
  });
  it('flags a price below the shop price, a total that does not add up and a too big coupon', () => {
    const cheap = { ...base, items: [{ product: { id: 'k1', price: 100 }, quantity: 1 }], subtotal: 100, total: 170 };
    expect(orderPriceProblems(cheap, products, coupons)[0]).toContain('৳1,200');
    expect(orderPriceProblems({ ...base, total: 500 }, products, coupons)).toHaveLength(1);
    const greedy = { ...base, discount: 1000, couponCode: 'KOTI10', total: 450 };
    expect(orderPriceProblems(greedy, products, coupons).join(' ')).toContain('সর্বোচ্চ ৳138');
  });
  it('leaves admin orders alone and knows wholesale prices', () => {
    expect(isWebsiteOrder({ ...base, createdByAdmin: 'a@b.c' })).toBe(false);
    expect(isWebsiteOrder({ ...base, isOffline: true })).toBe(false);
    expect(orderPriceProblems({ ...base, isOffline: true, total: 1 }, products, coupons)).toEqual([]);
    expect(lowestPrice(koti)).toBe(1200);
    // an old order without item prices or delivery charge is not flagged
    expect(orderPriceProblems({ items: [{ product: { name: 'Koti' }, quantity: 1 }], total: 1380 }, products, coupons)).toEqual([]);
    expect(orderPriceProblems({ ...base, deliveryCharge: undefined, total: 1450 }, products, coupons)).toEqual([]);
    expect(lowestPrice({ ...koti, landingConfig: { priceOverride: 990, packages: [{ price: 1800 }] } })).toBe(990);
  });
});
