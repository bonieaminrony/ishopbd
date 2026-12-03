import { describe, it, expect, vi, afterEach } from 'vitest';
import { OrderRejectedError, orderPayload, placeOrderOnServer } from './placeOrder';

afterEach(() => vi.unstubAllGlobals());
const answer = (status: number, body: any) =>
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: status < 300, status, json: async () => body })));

describe('placing a website order through the server', () => {
  it('sends plain JSON without the createdAt placeholder', () => {
    expect(orderPayload({ a: 1, createdAt: { _methodName: 'serverTimestamp' }, b: undefined })).toEqual({ a: 1 });
  });
  it('returns the saved id', async () => {
    answer(200, { success: true, id: 'ORD1' });
    expect(await placeOrderOnServer('ORD1', { total: 1 })).toBe('ORD1');
  });
  it('shows the server reason when it refuses the order', async () => {
    answer(422, { success: false, error: 'দাম বদলেছে' });
    await expect(placeOrderOnServer('ORD1', { total: 1 })).rejects.toBeInstanceOf(OrderRejectedError);
  });
  it('lets the caller save the old way when the server is down or missing', async () => {
    answer(503, { success: false, error: 'Server busy' });
    expect(await placeOrderOnServer('ORD1', {})).toBeNull();
    answer(404, null);
    expect(await placeOrderOnServer('ORD1', {})).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    expect(await placeOrderOnServer('ORD1', {})).toBeNull();
  });
});
