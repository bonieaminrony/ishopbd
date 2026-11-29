import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

const added: any[] = [];
vi.mock('firebase/firestore', async (orig) => {
  const real: any = await orig();
  return {
    ...real,
    collection: vi.fn((_db: any, name: string) => ({ name })),
    doc: vi.fn(() => ({})),
    serverTimestamp: vi.fn(() => 'TS'),
    addDoc: vi.fn(async (col: any, data: any) => {
      added.push({ col: col.name, data });
      return { id: 'new' };
    }),
    deleteDoc: vi.fn(async () => {}),
  };
});
vi.mock('../lib/firebase', () => ({ db: {} }));

import ProductCostsPanel from '../components/admin/ProductCostsPanel';

describe('ProductCostsPanel', () => {
  const products = [{ id: 'p1', name: 'Power Bank' }, { id: 'p2', name: 'Mini Fan' }];
  const rows = [{ productId: 'p1', productName: 'Power Bank', quantity: 2, sellPrice: 1500, buyPrice: 1000 }];
  const expenses = [{ id: 'e1', productId: 'p1', productName: 'Power Bank', category: 'boost', amount: 400, date: '2026-11-20' }];

  it('shows real profit per product after boosting', () => {
    render(<ProductCostsPanel rows={rows} expenses={expenses} products={products} periodLabel="সব সময়" />);
    // 3000 sales - 2000 buying - 400 boost = 600
    expect(screen.getAllByText('৳600').length).toBeGreaterThan(0);
  });

  it('saves a boosting cost against the chosen product', async () => {
    render(<ProductCostsPanel rows={rows} expenses={expenses} products={products} periodLabel="সব সময়" />);
    fireEvent.change(screen.getByLabelText('প্রোডাক্ট বাছুন'), { target: { value: 'p2' } });
    fireEvent.click(screen.getByRole('radio', { name: 'বুস্টিং / অ্যাড' }));
    fireEvent.change(screen.getByLabelText('টাকা'), { target: { value: '750' } });
    fireEvent.change(screen.getByLabelText('নোট (ঐচ্ছিক)'), { target: { value: 'ফেসবুক ৩ দিন' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /খরচ যোগ করুন/ }));
    });
    expect(added[0]).toMatchObject({
      col: 'expenses',
      data: { productId: 'p2', productName: 'Mini Fan', category: 'boost', amount: 750, note: 'ফেসবুক ৩ দিন' },
    });
    expect(added[0].data.description).toContain('Mini Fan');
  });
});
