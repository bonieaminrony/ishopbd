import { describe, it, expect } from 'vitest';
import { getPaymentInfo, paymentFields, paymentShortLabel } from './paymentStatus';

describe('getPaymentInfo', () => {
  it('website order without payment is COD', () => {
    const i = getPaymentInfo({ total: 1500, paymentMethod: 'cod' });
    expect(i.state).toBe('cod');
    expect(i.remaining).toBe(1500);
    expect(getPaymentInfo({ total: 900 }).state).toBe('cod');
  });
  it('prepaid bKash order is paid', () => {
    const i = getPaymentInfo({ total: 1500, paymentMethod: 'bkash' });
    expect(i).toMatchObject({ state: 'paid', via: 'bkash', remaining: 0 });
  });
  it('old order with a lower cash-collect amount is partial', () => {
    const i = getPaymentInfo({ total: 1500, paymentMethod: 'BKASH', codAmount: 1300 });
    expect(i).toMatchObject({ state: 'partial', paid: 200, remaining: 1300, via: 'bkash' });
  });
  it('POS credit sale is due', () => {
    const i = getPaymentInfo({ total: 2000, paymentMethod: 'due', paidAmount: 500, paymentStatus: 'partial' });
    expect(i).toMatchObject({ state: 'due', paid: 500, remaining: 1500 });
  });
  it('POS cash sale is paid', () => {
    expect(getPaymentInfo({ total: 800, paymentMethod: 'cash', paymentStatus: 'paid', paidAmount: 800 }).state).toBe('paid');
  });
  it('cancelled orders (N/A) read as COD', () => {
    expect(getPaymentInfo({ total: 800, paymentMethod: 'N/A' }).state).toBe('cod');
  });
});

describe('paymentFields', () => {
  const order = { total: 1500 };
  it('partial keeps the courier amount right', () => {
    expect(paymentFields(order, { state: 'partial', via: 'bkash', paidAmount: 300 })).toMatchObject({
      paymentStatus: 'partial', paidAmount: 300, codAmount: 1200, paidVia: 'bkash', paymentMethod: 'cod',
    });
  });
  it('partial with the full amount becomes paid', () => {
    expect(paymentFields(order, { state: 'partial', via: 'nagad', paidAmount: 1500 }).paymentStatus).toBe('paid');
  });
  it('paid sets courier amount to zero', () => {
    expect(paymentFields(order, { state: 'paid', via: 'bank' })).toMatchObject({ codAmount: 0, paymentMethod: 'bank' });
  });
  it('round trip', () => {
    const f = paymentFields(order, { state: 'due', via: 'cash', paidAmount: 400 });
    const i = getPaymentInfo({ ...order, ...f });
    expect(i).toMatchObject({ state: 'due', remaining: 1100 });
    expect(paymentShortLabel(i)).toBe('বাকি ৳1,100');
  });
});
