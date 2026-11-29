import { describe, it, expect, vi } from 'vitest';
vi.mock('../lib/firebase', () => ({ db: {} }));
import { cameBackAfterArchive, followUpInfo, isIncompleteArchived } from './incompleteArchive';

describe('incomplete archive', () => {
  const t = 1_800_000_000_000;
  it('archived record stays archived', () => {
    const r = { archived: true, archivedAt: { seconds: t / 1000 }, updatedAt: { seconds: (t - 3600_000) / 1000 } };
    expect(isIncompleteArchived(r)).toBe(true);
  });
  it('customer who came back is live again', () => {
    const r = { archived: true, archivedAt: { seconds: t / 1000 }, updatedAt: { seconds: (t + 3600_000) / 1000 } };
    expect(cameBackAfterArchive(r)).toBe(true);
    expect(isIncompleteArchived(r)).toBe(false);
  });
  it('restored record is live', () => {
    expect(isIncompleteArchived({ archived: false })).toBe(false);
    expect(isIncompleteArchived({})).toBe(false);
  });
  it('follow-up time due flag', () => {
    expect(followUpInfo(new Date(t - 1000).toISOString(), t)?.due).toBe(true);
    expect(followUpInfo(new Date(t + 3600_000).toISOString(), t)?.due).toBe(false);
    expect(followUpInfo('', t)).toBeNull();
  });
});
