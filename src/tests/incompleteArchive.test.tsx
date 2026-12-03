import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

const writes: any[] = [];
const archivedDocs = [
  {
    id: 'inc-arch-1',
    data: () => ({
      phone: '01811111111',
      name: 'Karim',
      archived: true,
      archiveReason: 'no_answer',
      archivedAt: { seconds: 1_800_000_000 },
      updatedAt: { seconds: 1_799_990_000 },
      adminNote: 'রাতে ফোন দিতে হবে',
      totalAmount: 900,
      items: [{ id: 'p1', name: 'Power Bank', price: 900, quantity: 1 }],
    }),
  },
];

vi.mock('firebase/firestore', async (orig) => {
  const real: any = await orig();
  return {
    ...real,
    collection: vi.fn(() => ({})),
    doc: vi.fn((_db: any, col: string, id: string) => ({ path: `${col}/${id}` })),
    query: vi.fn(() => ({})),
    where: vi.fn(() => ({})),
    limit: vi.fn(() => ({})),
    serverTimestamp: vi.fn(() => 'SERVER_TS'),
    setDoc: vi.fn(async (ref: any, data: any, opts: any) => {
      writes.push({ path: ref.path, data, opts });
    }),
    deleteDoc: vi.fn(async (ref: any) => {
      writes.push({ path: ref.path, deleted: true });
    }),
    onSnapshot: vi.fn((_q: any, next: any) => {
      next({ docs: archivedDocs });
      return () => {};
    }),
    getDocs: vi.fn(async () => ({ docs: [] })),
  };
});
vi.mock('../lib/firebase', () => ({ db: {} }));

import AdminIncompleteOrdersTab from '../components/admin/AdminIncompleteOrdersTab';

const baseProps = {
  getCustomerStats: () => ({ total: 0, delivered: 0 }),
  individualSmsOrder: null,
  setIndividualSmsOrder: vi.fn(),
  individualSmsMessage: '',
  setIndividualSmsMessage: vi.fn(),
  handleSendIndividualSms: vi.fn(),
  isSendingIndividualSms: false,
};

const live = {
  id: 'inc-live-1',
  phone: '01722222222',
  name: 'Rahim',
  totalAmount: 1200,
  updatedAt: { seconds: 1_800_000_000 },
  items: [{ id: 'p2', name: 'Koti', price: 1200, quantity: 1 }],
};

describe('incomplete orders: archive instead of delete', () => {
  beforeEach(() => {
    writes.length = 0;
  });

  it('archiving writes archived=true with the reason (nothing is deleted)', async () => {
    render(<AdminIncompleteOrdersTab {...baseProps} incompleteOrders={[live]} orderHistory={[]} />);

    fireEvent.click(screen.getAllByRole('button', { name: /আর্কাইভ$/ })[0]);
    fireEvent.click(screen.getByRole('radio', { name: 'ফোন ধরেনি' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'আর্কাইভ করুন' }));
    });
    const w = writes.find((x) => x.path === 'incomplete_orders/inc-live-1');
    expect(w.data).toMatchObject({ archived: true, archiveReason: 'no_answer' });
    expect(w.opts).toEqual({ merge: true });
    expect(writes.some((x) => x.deleted)).toBe(false);
  });

  it('saves a note with the next contact time', async () => {
    render(<AdminIncompleteOrdersTab {...baseProps} incompleteOrders={[live]} orderHistory={[]} />);
    fireEvent.click(screen.getAllByRole('button', { name: /নোট$/ })[0]);
    fireEvent.change(screen.getByLabelText(/কাস্টমার কী বলেছেন/), { target: { value: 'কালো রঙ চান' } });
    fireEvent.change(screen.getByLabelText(/আবার কখন যোগাযোগ/), { target: { value: '2026-12-01T18:30' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'নোট সেভ করুন' }));
    });
    const w = writes.find((x) => x.path === 'incomplete_orders/inc-live-1');
    expect(w.data.adminNote).toBe('কালো রঙ চান');
    expect(typeof w.data.followUpAt).toBe('string');
  });

  it('archive view lists archived records with reason and note, and can restore', async () => {
    render(<AdminIncompleteOrdersTab {...baseProps} incompleteOrders={[live]} orderHistory={[]} />);
    fireEvent.click(screen.getByRole('tab', { name: /আর্কাইভ/ }));
    expect(screen.getByText('Karim')).toBeTruthy();
    expect(screen.getByText('ফোন ধরেনি')).toBeTruthy();
    expect(screen.getByText('রাতে ফোন দিতে হবে')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /ফিরিয়ে আনুন/ }));
    });
    expect(writes.find((x) => x.path === 'incomplete_orders/inc-arch-1')?.data).toMatchObject({ archived: false });
  });

  it('a manual delete asks first, then deletes for good', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<AdminIncompleteOrdersTab {...baseProps} incompleteOrders={[live]} orderHistory={[]} />);
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /মুছুন$/ })[0]);
    });
    expect(confirm).toHaveBeenCalled();
    expect(writes.some((x) => x.path === 'incomplete_orders/inc-live-1' && x.deleted)).toBe(true);
    confirm.mockRestore();
  });

  it('a customer who has ordered since: the draft is deleted for good', async () => {
    const order = { id: 'ORD9', customerPhone: '01722222222', status: 'pending', items: [{ product: { id: 'p2', name: 'Koti' } }], createdAt: { seconds: 1_800_000_100 } };
    await act(async () => {
      render(<AdminIncompleteOrdersTab {...baseProps} incompleteOrders={[live]} orderHistory={[order]} />);
    });
    expect(writes.some((x) => x.path === 'incomplete_orders/inc-live-1' && x.deleted)).toBe(true);
    expect(writes.some((x) => x.path === 'incomplete_orders/inc-live-1' && x.data?.archived)).toBe(false);
  });
});

import { orderPlacedAfterDraft } from '../utils/incompleteArchive';

describe('drafts of customers who have ordered', () => {
  const draft = { phone: '01711111111', updatedAt: { seconds: 1_800_000_000 } };
  const at = (s: number) => ({ seconds: s });
  it('finds an order placed after the draft, by the same number spelled any way', () => {
    expect(orderPlacedAfterDraft(draft, [{ customerPhone: '+8801711111111', createdAt: at(1_800_000_100) }])).toBeTruthy();
    expect(orderPlacedAfterDraft(draft, [{ customerPhone: '01711111111', createdAt: at(1_800_000_000 - 300) }])).toBeTruthy(); // same moment
  });
  it('keeps a draft started after the order, or of someone else', () => {
    expect(orderPlacedAfterDraft(draft, [{ customerPhone: '01711111111', createdAt: at(1_800_000_000 - 7200) }])).toBeNull();
    expect(orderPlacedAfterDraft(draft, [{ customerPhone: '01811111111', createdAt: at(1_800_000_100) }])).toBeNull();
    expect(orderPlacedAfterDraft(draft, [{ customerPhone: '01711111111', createdAt: at(1_800_000_100), deleted: true }])).toBeNull();
  });
});
