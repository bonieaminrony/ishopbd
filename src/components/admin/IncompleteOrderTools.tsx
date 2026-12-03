import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Archive, CalendarClock, History, RotateCcw, StickyNote, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { normalizeBdPhone } from '../../utils/courierDisplay';
import {
  deleteIncomplete,
  ARCHIVE_REASON_LABEL,
  ARCHIVE_REASONS,
  ArchiveReason,
  archiveIncomplete,
  followUpInfo,
  isIncompleteArchived,
  restoreIncomplete,
  saveIncompleteNote,
  toMs,
} from '../../utils/incompleteArchive';
import { ORDER_STATUS_LABEL, orderStatusChip } from './orderTone';

// Notes, archive and customer history for incomplete orders (admin, phone and computer).

const tk = (n: number) => `৳${Math.round(Number(n) || 0).toLocaleString('en-US')}`;
const fmtDate = (ms: number) =>
  ms
    ? new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
    : '';

/** datetime-local value in the admin's own clock */
const toLocalInput = (raw: any) => {
  const t = toMs(raw);
  if (!t) return '';
  const d = new Date(t - new Date(t).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
};

function Sheet({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div
      className="fixed inset-0 z-[700] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        role="dialog"
        aria-label={title}
        className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto bg-white rounded-t-2xl sm:rounded-2xl border border-gray-200 p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <p className="text-sm font-black text-gray-900">{title}</p>
            {sub && <p className="text-[11px] font-bold text-gray-500 truncate">{sub}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="বন্ধ করুন" className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg bg-gray-100 text-gray-600 cursor-pointer">
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

const fieldCls = 'w-full px-3 py-2 rounded-lg text-sm font-medium bg-white border border-gray-200 outline-none focus:ring-2 focus:ring-gray-300';
const chipCls = (active: boolean) =>
  `h-9 px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
    active ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
  }`;
const btnCls = 'flex-1 h-10 rounded-lg text-sm font-bold cursor-pointer disabled:opacity-50';

export const customerLabel = (o: any) =>
  `${o?.name && o.name !== 'অজ্ঞাত ক্রেতা' && o.name !== 'অজ্ঞাত কাস্টমার' ? o.name : 'Customer'} · ${o?.phone || ''}`;

// ---------- Note ----------

export function NoteDialog({ order, onClose }: { order: any; onClose: () => void }) {
  const [note, setNote] = useState<string>(order?.adminNote || '');
  const [followUp, setFollowUp] = useState<string>(toLocalInput(order?.followUpAt));
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await saveIncompleteNote(order.id, note, followUp ? new Date(followUp).toISOString() : '');
      toast.success('নোট সেভ হয়েছে');
      onClose();
    } catch (err: any) {
      toast.error('নোট সেভ করা যায়নি: ' + (err?.message || ''));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Sheet title="নোট" sub={customerLabel(order)} onClose={onClose}>
      <div className="space-y-3">
        <div>
          <label htmlFor="inc-note" className="text-[11px] font-bold text-gray-500 mb-1.5 block">
            কাস্টমার কী বলেছেন, বিশেষ নির্দেশনা
          </label>
          <textarea
            id="inc-note"
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="যেমন: বেতন পেলে নেবেন, কালো রঙ চান, সন্ধ্যায় ফোন দিতে বলেছেন"
            className={`${fieldCls} resize-none`}
          />
        </div>
        <div>
          <label htmlFor="inc-follow" className="text-[11px] font-bold text-gray-500 mb-1.5 block">
            আবার কখন যোগাযোগ করবেন
          </label>
          <div className="flex gap-2">
            <input id="inc-follow" type="datetime-local" value={followUp} onChange={(e) => setFollowUp(e.target.value)} className={fieldCls} />
            {followUp && (
              <button type="button" onClick={() => setFollowUp('')} className="h-10 px-3 rounded-lg text-xs font-bold bg-gray-100 text-gray-600 cursor-pointer shrink-0">
                মুছুন
              </button>
            )}
          </div>
        </div>
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} className={`${btnCls} bg-gray-100 text-gray-700`}>
            বাতিল
          </button>
          <button type="button" onClick={save} disabled={saving} className={`${btnCls} bg-gray-900 text-white`}>
            {saving ? 'সেভ হচ্ছে…' : 'নোট সেভ করুন'}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

// ---------- Archive ----------

export function ArchiveDialog({ order, onClose }: { order: any; onClose: () => void }) {
  const [reason, setReason] = useState<ArchiveReason>('not_interested');
  const [note, setNote] = useState<string>(order?.adminNote || '');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await archiveIncomplete(order.id, reason, { note });
      toast.success('আর্কাইভে রাখা হয়েছে');
      onClose();
    } catch (err: any) {
      toast.error('আর্কাইভ করা যায়নি: ' + (err?.message || ''));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Sheet title="আর্কাইভে রাখুন" sub={customerLabel(order)} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-xs text-gray-500">
          রেকর্ডটা মুছবে না। আর্কাইভ থেকে যেকোনো সময় দেখা বা ফিরিয়ে আনা যাবে।
        </p>
        <div>
          <p className="text-[11px] font-bold text-gray-500 mb-1.5">কারণ</p>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="কারণ">
            {ARCHIVE_REASONS.map((r) => (
              <button key={r.id} type="button" role="radio" aria-checked={reason === r.id} onClick={() => setReason(r.id)} className={chipCls(reason === r.id)}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="arch-note" className="text-[11px] font-bold text-gray-500 mb-1.5 block">
            নোট (ঐচ্ছিক)
          </label>
          <textarea id="arch-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={`${fieldCls} resize-none`} />
        </div>
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} className={`${btnCls} bg-gray-100 text-gray-700`}>
            বাতিল
          </button>
          <button type="button" onClick={save} disabled={saving} className={`${btnCls} bg-gray-900 text-white`}>
            {saving ? 'রাখা হচ্ছে…' : 'আর্কাইভ করুন'}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

export async function restoreWithToast(order: any) {
  try {
    await restoreIncomplete(order.id);
    toast.success('আবার চলমান তালিকায় আনা হয়েছে');
  } catch (err: any) {
    toast.error('ফিরিয়ে আনা যায়নি: ' + (err?.message || ''));
  }
}

// ---------- Customer history ----------

const phoneVariants = (clean: string) => {
  const local = clean.startsWith('88') ? clean.slice(2) : clean;
  return Array.from(new Set([local, `88${local}`, `+88${local}`]));
};

export function CustomerHistoryDialog({
  order,
  orderHistory = [],
  onClose,
  onOpenRecord,
}: {
  order: any;
  orderHistory?: any[];
  onClose: () => void;
  onOpenRecord?: (rec: any) => void;
}) {
  const clean = normalizeBdPhone(String(order?.phone || order?.customerPhone || ''));
  const [extraOrders, setExtraOrders] = useState<any[]>([]);
  const [records, setRecords] = useState<any[] | null>(null);

  useEffect(() => {
    if (!clean) return;
    let alive = true;
    const variants = phoneVariants(clean);
    // Orders older than what the admin list has loaded
    getDocs(query(collection(db, 'orders'), where('customerPhone', 'in', variants), limit(50)))
      .then((snap) => alive && setExtraOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))))
      .catch(() => {});
    // Every incomplete record for this number, archived or not
    getDocs(query(collection(db, 'incomplete_orders'), where('phone', '==', clean), limit(50)))
      .then((snap) => alive && setRecords(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))))
      .catch(() => alive && setRecords([]));
    return () => {
      alive = false;
    };
  }, [clean]);

  const orders = useMemo(() => {
    const byId = new Map<string, any>();
    const same = (p: any) => {
      const o = normalizeBdPhone(String(p || ''));
      return Boolean(o) && (o === clean || o.endsWith(clean) || clean.endsWith(o));
    };
    for (const o of orderHistory) if (o && same(o.customerPhone || o.phone)) byId.set(o.id, o);
    for (const o of extraOrders) if (!byId.has(o.id)) byId.set(o.id, o);
    return Array.from(byId.values()).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
  }, [orderHistory, extraOrders, clean]);

  const count = (f: (o: any) => boolean) => orders.filter(f).length;
  const delivered = count((o) => o.status === 'delivered');
  const cancelled = count((o) => o.status === 'cancelled' || o.status === 'returned');
  const open = count((o) => !['delivered', 'cancelled', 'returned'].includes(o.status) && !o.deleted);
  const recs = (records || []).slice().sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt));

  return (
    <Sheet title="কাস্টমারের ইতিহাস" sub={customerLabel(order)} onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-4 gap-1.5 text-center">
          {[
            ['মোট অর্ডার', orders.length],
            ['ডেলিভারি', delivered],
            ['চলমান', open],
            ['বাতিল/ফেরত', cancelled],
          ].map(([l, v]) => (
            <div key={String(l)} className="rounded-lg bg-gray-50 border border-gray-200 py-2">
              <div className="text-lg font-black text-gray-900 price-num">{v}</div>
              <div className="text-[10px] font-bold text-gray-500">{l}</div>
            </div>
          ))}
        </div>

        <div>
          <p className="text-[11px] font-bold text-gray-500 mb-1.5">আগের অর্ডার</p>
          {orders.length === 0 ? (
            <p className="text-xs text-gray-400">এই নম্বরে কোনো অর্ডার নেই।</p>
          ) : (
            <ul className="space-y-1.5">
              {orders.slice(0, 20).map((o) => (
                <li key={o.id} className="flex items-center gap-2 rounded-lg border border-gray-200 px-2.5 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-gray-900 truncate">
                      #{o.shortId || String(o.id).slice(-6).toUpperCase()} · {(o.items || []).map((i: any) => i.product?.name || i.name).filter(Boolean).join(', ') || '—'}
                    </p>
                    <p className="text-[11px] text-gray-500">
                      {fmtDate(toMs(o.createdAt))} · {tk(o.total)}
                    </p>
                  </div>
                  <span className={`${orderStatusChip(o.status)} px-2 py-0.5 text-[10px] font-bold shrink-0`}>
                    {o.deleted ? 'Deleted' : ORDER_STATUS_LABEL[o.status] || o.status || '—'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <p className="text-[11px] font-bold text-gray-500 mb-1.5">অসম্পূর্ণ অর্ডারের রেকর্ড</p>
          {records === null ? (
            <p className="text-xs text-gray-400">লোড হচ্ছে…</p>
          ) : recs.length === 0 ? (
            <p className="text-xs text-gray-400">আর কোনো রেকর্ড নেই।</p>
          ) : (
            <ul className="space-y-1.5">
              {recs.map((r) => {
                const archived = isIncompleteArchived(r);
                return (
                  <li key={r.id} className="rounded-lg border border-gray-200 px-2.5 py-2">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-gray-900 truncate flex-1">
                        {(r.items || []).map((i: any) => `${i.name || 'Item'} ×${i.quantity || 1}`).join(', ') || '—'}
                      </p>
                      <span className={`${archived ? 'tone-neutral' : 'tone-processing'} tone-chip px-2 py-0.5 text-[10px] font-bold shrink-0`}>
                        {archived ? ARCHIVE_REASON_LABEL[r.archiveReason] || 'আর্কাইভ' : 'চলমান'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500">
                      {fmtDate(toMs(r.updatedAt))} · {tk(r.totalAmount)}
                      {r.id === order.id ? ' · এটাই' : ''}
                    </p>
                    {r.adminNote && <p className="text-[11px] text-gray-700 mt-1 whitespace-pre-line">📝 {r.adminNote}</p>}
                    {onOpenRecord && r.id !== order.id && (
                      <button type="button" onClick={() => onOpenRecord(r)} className="mt-1 text-[11px] font-bold text-gray-600 underline cursor-pointer">
                        নোট দেখুন / লিখুন
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Sheet>
  );
}

// ---------- Small pieces used on the cards ----------

/** Saved note and next-contact time under a record */
export function NotePreview({ order, onEdit }: { order: any; onEdit?: () => void }) {
  const fu = followUpInfo(order?.followUpAt);
  if (!order?.adminNote && !fu) return null;
  return (
    <button
      type="button"
      onClick={onEdit}
      className="w-full text-left rounded-lg bg-gray-50 border border-gray-200 px-2.5 py-1.5 text-[11px] text-gray-700 cursor-pointer"
      title="নোট বদলাতে চাপুন"
    >
      {fu && (
        <span className={`inline-flex items-center gap-1 font-bold mr-2 ${fu.due ? 'text-rose-500' : 'text-gray-900'}`}>
          <CalendarClock size={12} /> {fu.due ? `যোগাযোগের সময় হয়েছে (${fu.label})` : fu.label}
        </span>
      )}
      {order?.adminNote && <span className="whitespace-pre-line line-clamp-2">{order.adminNote}</span>}
    </button>
  );
}

const smallBtn = 'h-8 px-2.5 rounded-lg bg-gray-100 text-gray-700 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer hover:text-gray-900 whitespace-nowrap';

export function RecordActions({
  order,
  archived,
  onNote,
  onHistory,
  onArchive,
  onDelete,
}: {
  order: any;
  archived?: boolean;
  onNote: () => void;
  onHistory: () => void;
  onArchive?: () => void;
  /** shows a "মুছুন" button that deletes the record for good, after asking */
  onDelete?: () => void;
}) {
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <button type="button" onClick={onNote} className={smallBtn} title="নোট">
        <StickyNote size={13} /> নোট
      </button>
      <button type="button" onClick={onHistory} className={smallBtn} title="কাস্টমারের ইতিহাস">
        <History size={13} /> ইতিহাস
      </button>
      {archived ? (
        <button type="button" onClick={() => restoreWithToast(order)} className={smallBtn} title="চলমান তালিকায় ফিরিয়ে আনুন">
          <RotateCcw size={13} /> ফিরিয়ে আনুন
        </button>
      ) : (
        onArchive && (
          <button type="button" onClick={onArchive} className={smallBtn} title="আর্কাইভে রাখুন">
            <Archive size={13} /> আর্কাইভ
          </button>
        )
      )}
      {onDelete && (
        <button type="button" onClick={onDelete} className={`${smallBtn} !text-red-500`} title="একেবারে মুছে ফেলুন">
          <Trash2 size={13} /> মুছুন
        </button>
      )}
    </div>
  );
}

/** Asks, then deletes an incomplete order for good. */
export async function deleteIncompleteWithConfirm(order: any): Promise<boolean> {
  const name = order?.name && order.name !== 'অজ্ঞাত ক্রেতা' ? order.name : 'এই কাস্টমার';
  if (!window.confirm(`${name}${order?.phone ? ` (${order.phone})` : ''}-এর এই ইনকমপ্লিট অর্ডারটা একেবারে মুছে ফেলবেন? পরে আর ফেরত আনা যাবে না, আর এতে কোনো রিমাইন্ডারও যাবে না।`)) return false;
  try {
    await deleteIncomplete(order.id);
    toast.success('ইনকমপ্লিট অর্ডার মুছে ফেলা হয়েছে');
    return true;
  } catch (err: any) {
    toast.error('মুছে ফেলা যায়নি: ' + (err?.message || ''));
    return false;
  }
}
