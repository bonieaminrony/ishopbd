import { describe, it, expect, beforeEach } from 'vitest';
import { findSameNumberOrders, rememberPlacedOrder, recentOrderFor } from './duplicateOrders';

describe('findSameNumberOrders', () => {
  const h = 3600 * 1000;
  const t = 1_800_000_000_000;
  it('marks open orders from the same number placed close together', () => {
    const orders = [
      { id: 'a', customerPhone: '01717141526', status: 'pending', createdAt: t },
      { id: 'b', customerPhone: '+8801717141526', status: 'pending', createdAt: t + h },
      { id: 'c', customerPhone: '01717141526', status: 'cancelled', createdAt: t + 2 * h },
      { id: 'd', customerPhone: '01717141526', status: 'pending', createdAt: t - 72 * h },
      { id: 'e', customerPhone: '01811111111', status: 'pending', createdAt: t },
    ];
    const m = findSameNumberOrders(orders);
    expect(m.get('a')?.map((o) => o.id)).toEqual(['b']);
    expect(m.get('b')?.map((o) => o.id)).toEqual(['a']);
    expect(m.has('c')).toBe(false);
    expect(m.has('d')).toBe(false);
    expect(m.has('e')).toBe(false);
  });
});

describe('recent order on this device', () => {
  beforeEach(() => localStorage.clear());
  it('remembers the last order for a number', () => {
    rememberPlacedOrder('01717141526', 'ORD123456');
    expect(recentOrderFor('+8801717141526')?.orderId).toBe('ORD123456');
    expect(recentOrderFor('01811111111')).toBeNull();
    expect(recentOrderFor('01717141526', 6, Date.now() + 7 * 3600 * 1000)).toBeNull();
  });
});
