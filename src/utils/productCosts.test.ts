import { describe, it, expect } from 'vitest';
import { buildProductLedger } from './productCosts';

describe('buildProductLedger', () => {
  const products = [{ id: 'p1', name: 'Power Bank' }, { id: 'p2', name: 'Fan' }];
  it('subtracts buying price and the product expenses', () => {
    const rows = [
      { productId: 'p1', productName: 'Power Bank', quantity: 2, sellPrice: 1500, buyPrice: 1000 },
      { productName: 'Power Bank', quantity: 1, sellPrice: 1500, buyPrice: 1000 },
    ];
    const exps = [
      { productId: 'p1', category: 'boost', amount: 500 },
      { productId: 'p1', category: 'packaging', amount: 60 },
      { description: 'Office rent', amount: 9000 },
    ];
    const [l] = buildProductLedger(rows, exps, products);
    expect(l).toMatchObject({ productId: 'p1', qty: 3, revenue: 4500, buyCost: 3000, grossProfit: 1500, boost: 500, otherCosts: 60, netProfit: 940 });
    expect(l.roas).toBe(9);
  });
  it('shows a product with spending but no sales as a loss', () => {
    const out = buildProductLedger([], [{ productId: 'p2', category: 'boost', amount: 800 }], products);
    expect(out[0]).toMatchObject({ name: 'Fan', revenue: 0, netProfit: -800 });
  });
});
