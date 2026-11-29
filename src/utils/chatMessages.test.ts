import { describe, it, expect, vi } from 'vitest';

let stored: any = {};
const updates: any[] = [];
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => ({})),
  getDoc: vi.fn(async () => ({ exists: () => true, data: () => stored })),
  updateDoc: vi.fn(async (_r: any, d: any) => {
    updates.push(d);
  }),
}));
vi.mock('../lib/firebase', () => ({ db: {} }));
import { deleteChatMessage } from './chatMessages';

describe('deleteChatMessage', () => {
  it('removes only that message and fixes the last-message line', async () => {
    stored = {
      messages: [
        { id: 'a', text: 'hello', createdAt: '1' },
        { id: 'b', text: 'wrong reply', isAdmin: true, createdAt: '2' },
      ],
    };
    const left = await deleteChatMessage('c1', { id: 'b' });
    expect(left.map((m) => m.id)).toEqual(['a']);
    expect(updates[0]).toMatchObject({ lastMessage: 'hello', lastMessageAt: '1' });
  });
  it('finds old voice messages without an id', async () => {
    stored = { messages: [{ audio: 'x', senderId: 'u', createdAt: 't1' }, { text: 'hi', senderId: 'u', createdAt: 't2' }] };
    const left = await deleteChatMessage('c1', { audio: 'x', senderId: 'u', createdAt: 't1' });
    expect(left).toHaveLength(1);
    expect(left[0].text).toBe('hi');
  });
});
