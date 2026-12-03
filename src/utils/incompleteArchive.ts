// Incomplete orders the admin sets aside move to the archive with a reason, so the customer's
// details stay on record for the next time they call. Once the customer places an order,
// their drafts are deleted for good (and so never get a reminder message).

import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { normalizeBdPhone } from './courierDisplay';

export type ArchiveReason = 'not_interested' | 'no_answer' | 'fake' | 'later' | 'ordered' | 'other';

export const ARCHIVE_REASONS: { id: ArchiveReason; label: string }[] = [
  { id: 'not_interested', label: 'নিতে চায়নি' },
  { id: 'no_answer', label: 'ফোন ধরেনি' },
  { id: 'fake', label: 'ভুল / ফেক নম্বর' },
  { id: 'later', label: 'পরে নেবে' },
  { id: 'other', label: 'অন্য কারণ' },
];

export const ARCHIVE_REASON_LABEL: Record<string, string> = {
  ...Object.fromEntries(ARCHIVE_REASONS.map((r) => [r.id, r.label])),
  ordered: 'অর্ডার করেছেন',
};

export const toMs = (raw: any): number => {
  if (!raw) return 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw?.seconds === 'number') return raw.seconds * 1000;
  if (typeof raw?.toMillis === 'function') return raw.toMillis();
  const t = Date.parse(String(raw));
  return Number.isFinite(t) ? t : 0;
};

/** The customer came back and changed their cart after it was archived. */
export const cameBackAfterArchive = (inc: any): boolean => {
  if (!inc?.archivedAt) return false;
  const archived = toMs(inc.archivedAt);
  const updated = toMs(inc.updatedAt);
  // a small margin: the archive write and the last cart save can land in the same minute
  return Boolean(archived && updated && updated > archived + 60 * 1000);
};

/** In the archive right now (a customer who came back after that shows up in the live list again). */
export const isIncompleteArchived = (inc: any): boolean => inc?.archived === true && !cameBackAfterArchive(inc);

export async function archiveIncomplete(
  id: string,
  reason: ArchiveReason,
  extra: { note?: string; convertedOrderId?: string } = {},
): Promise<void> {
  const data: Record<string, any> = {
    archived: true,
    archiveReason: reason,
    archivedAt: serverTimestamp(),
  };
  const note = String(extra.note || '').trim();
  if (note) {
    data.adminNote = note.slice(0, 2000);
    data.noteUpdatedAt = serverTimestamp();
  }
  if (extra.convertedOrderId) data.convertedOrderId = extra.convertedOrderId;
  await setDoc(doc(db, 'incomplete_orders', id), data, { merge: true });
}

export async function restoreIncomplete(id: string): Promise<void> {
  await setDoc(doc(db, 'incomplete_orders', id), { archived: false, restoredAt: serverTimestamp() }, { merge: true });
}

export async function saveIncompleteNote(id: string, note: string, followUpAt: string): Promise<void> {
  await setDoc(
    doc(db, 'incomplete_orders', id),
    {
      adminNote: String(note || '').trim().slice(0, 2000),
      followUpAt: followUpAt || null,
      noteUpdatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

/** "আজ বিকাল ৪:৩০" style label for the next contact time, and whether it is due. */
export function followUpInfo(followUpAt: any, now = Date.now()): { label: string; due: boolean } | null {
  const t = toMs(followUpAt);
  if (!t) return null;
  const d = new Date(t);
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const today = new Date(now);
  const tomorrow = new Date(now + 24 * 3600 * 1000);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const day = sameDay(d, today)
    ? 'আজ'
    : sameDay(d, tomorrow)
      ? 'কাল'
      : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return { label: `${day} ${time}`, due: t <= now };
}

/** Deletes a draft for good. */
export async function deleteIncomplete(id: string): Promise<void> {
  await deleteDoc(doc(db, 'incomplete_orders', id));
}

/** Drafts last touched up to this long after an order still count as before it (two tabs, slow save). */
const ORDER_MARGIN_MS = 10 * 60 * 1000;

/**
 * The order this customer placed after (or while) leaving this draft, if any: same phone number,
 * placed no earlier than the draft was last changed. A draft started after the order is a new
 * shopping visit and is kept.
 */
export function orderPlacedAfterDraft(inc: any, orderHistory: any[] = []): any | null {
  const phone = normalizeBdPhone(String(inc?.phone || inc?.customerPhone || ''));
  if (phone.length < 11) return null;
  const changed = toMs(inc?.updatedAt) || toMs(inc?.createdAt);
  for (const o of orderHistory || []) {
    if (!o || o.deleted || o.isDeleted) continue;
    if (normalizeBdPhone(String(o.customerPhone || o.phone || '')) !== phone) continue;
    const placed = toMs(o.createdAt);
    if (!changed || !placed || placed + ORDER_MARGIN_MS >= changed) return o;
  }
  return null;
}
