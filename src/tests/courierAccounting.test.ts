import { describe, expect, it } from 'vitest';
import { accountForOrder, groupByPeriod, summarize } from '../utils/courierAccounting';

const products = [{ id: 'k', name: 'Kettle', buyingPrice: 500 }];
const order = (extra: any = {}) => ({
  id: 'o1',
  status: 'delivered',
  date: '2026-12-01T10:00:00Z',
  items: [{ product: { id: 'k', name: 'Kettle' }, quantity: 1, price: 890 }],
  subtotal: 890,
  deliveryCharge: 70,
  total: 960,
  ...extra,
});

describe('courier accounting', () => {
  it('example 1: customer paid ৳70, courier took ৳140 -> delivery loss ৳70', () => {
    const r = accountForOrder(order({ courierAccount: { collected: 960, charge: 140, codFee: 0 } }), products)!;
    expect(r.deliveryPL).toBe(-70);
    expect(r.flags.deliveryLoss).toBe(true);
    // income 890 + 70, cost 500 + 140
    expect(r.income).toBe(960);
    expect(r.expense).toBe(640);
    expect(r.net).toBe(320);
    // net profit two ways (as asked): payout − buying price
    expect(r.expectedPayout! - r.productCost).toBe(r.net);
  });

  it('example 2: customer paid ৳80, courier took ৳55 -> delivery profit ৳25', () => {
    const r = accountForOrder(order({ deliveryCharge: 80, total: 970, courierAccount: { collected: 970, charge: 55 } }), products)!;
    expect(r.deliveryPL).toBe(25);
    expect(r.flags.deliveryLoss).toBe(false);
    expect(r.net).toBe(970 - 500 - 55);
  });

  it('COD fee counts as courier cost', () => {
    const r = accountForOrder(order({ courierAccount: { collected: 960, charge: 60, codFee: 9.6 } }), products)!;
    expect(r.courierCost).toBe(69.6);
    expect(r.deliveryPL).toBe(0.4);
  });

  it('a returned parcel is never a profit: the courier charges are the loss', () => {
    const r = accountForOrder(order({ status: 'returned', courierAccount: { parcelStatus: 'returned', collected: 0, charge: 70, returnCharge: 35 } }), products)!;
    expect(r.outcome).toBe('returned');
    expect(r.productCost).toBe(0);
    expect(r.net).toBe(-105);
    expect(r.flags.loss).toBe(true);
  });

  it('cancelled after booking with the courier counts as returned', () => {
    const r = accountForOrder(order({ status: 'cancelled', courierConsignmentId: '123', courierAccount: { charge: 70 } }), products)!;
    expect(r.outcome).toBe('returned');
    expect(r.net).toBe(-70);
  });

  it('partial delivery uses what was collected and only the kept share of the buying price', () => {
    const two = order({
      items: [{ product: { id: 'k' }, quantity: 2, price: 890 }],
      total: 1850,
      courierAccount: { parcelStatus: 'partial_delivered', collected: 960, charge: 70 },
    });
    const r = accountForOrder(two, products)!;
    expect(r.outcome).toBe('partial');
    expect(r.income).toBe(960);
    expect(r.productCost).toBe(500); // one of two kept
    expect(r.estimated).toBe(true);
  });

  it('no courier figures yet: courier charge taken as the customer delivery charge, marked estimated', () => {
    const r = accountForOrder(order(), products)!;
    expect(r.courierKnown).toBe(false);
    expect(r.estimated).toBe(true);
    expect(r.courierCost).toBe(70);
    expect(r.deliveryPL).toBe(0);
  });

  it('flags a collected amount that differs from the COD amount, and a payout that differs', () => {
    const r = accountForOrder(order({ courierAccount: { collected: 900, charge: 70, paymentId: 'P1', payout: 700 } }), products)!;
    expect(r.flags.codMismatch).toBe(true);
    expect(r.flags.payoutMismatch).toBe(true); // expected 900 − 70 = 830
  });

  it('ledger: collected, courier charges, received and still with the courier', () => {
    const paid = accountForOrder(order({ id: 'a', courierAccount: { collected: 960, charge: 70, paymentId: 'P1' } }), products)!;
    const unpaid = accountForOrder(order({ id: 'b', courierAccount: { collected: 960, charge: 70 } }), products)!;
    const back = accountForOrder(order({ id: 'c', status: 'returned', courierAccount: { parcelStatus: 'returned', collected: 0, charge: 70 } }), products)!;
    const s = summarize([paid, unpaid, back]);
    expect(s.collected).toBe(1920);
    expect(s.courierCharges).toBe(210);
    expect(s.received).toBe(890);
    // unpaid delivered 890 + returned −70 still to be settled
    expect(s.pendingWithCourier).toBe(820);
    expect(s.returnLoss).toBe(70);
    expect(s.delivered).toBe(2);
    expect(s.returned).toBe(1);
  });

  it('skips orders that are not finished with the courier', () => {
    expect(accountForOrder(order({ status: 'shipped' }), products)).toBeNull();
    expect(accountForOrder(order({ status: 'cancelled' }), products)).toBeNull();
  });

  it('groups by day and month, newest first', () => {
    const a = accountForOrder(order({ id: 'a', date: '2026-11-30T10:00:00Z' }), products)!;
    const b = accountForOrder(order({ id: 'b', date: '2026-12-01T10:00:00Z' }), products)!;
    expect(groupByPeriod([a, b], 'month').map((g) => g.key)).toEqual(['2026-12', '2026-11']);
  });
});
