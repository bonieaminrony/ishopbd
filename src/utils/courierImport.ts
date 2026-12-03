/**
 * Excel/CSV from Steadfast or Pathao -> courier figures on orders.
 *
 * Columns are recognised by their header (English or Bengali, any case); the admin can fix the
 * choice before applying. Each row is matched to an order by invoice / merchant order id, then by
 * consignment id or tracking code.
 */
import type { CourierAccount } from './courierAccounting';

export type ImportField =
  | 'invoice' | 'consignment' | 'status' | 'collected' | 'codDue' | 'charge' | 'codFee' | 'returnCharge' | 'payout' | 'paymentId' | 'paidAt';

export const IMPORT_FIELDS: { key: ImportField; label: string; hint: string }[] = [
  { key: 'invoice', label: 'Invoice / Merchant Order ID', hint: 'order id on the site' },
  { key: 'consignment', label: 'Consignment ID / Tracking', hint: 'courier parcel id' },
  { key: 'status', label: 'Status', hint: 'delivered / returned / partial' },
  { key: 'collected', label: 'Collected amount', hint: 'taken from the customer' },
  { key: 'codDue', label: 'COD amount (due)', hint: 'used as collected for delivered rows when no collected column' },
  { key: 'charge', label: 'Delivery charge', hint: "courier's real charge" },
  { key: 'codFee', label: 'COD fee', hint: 'collection charge' },
  { key: 'returnCharge', label: 'Return charge', hint: '' },
  { key: 'payout', label: 'Payout / Payable', hint: 'paid to you for this parcel' },
  { key: 'paymentId', label: 'Payment / Invoice ID', hint: 'payout it was paid in' },
  { key: 'paidAt', label: 'Paid date', hint: '' },
];

const norm = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9ঀ-৿]+/g, ' ').trim();

/** Header words for each field, most specific first. */
const PATTERNS: [ImportField, RegExp][] = [
  ['paymentId', /^(payment|payout|settlement) (id|no|number|ref)|পেমেন্ট আইডি/],
  ['paidAt', /^(paid|payment|payout|settlement) (date|at|time)|পেমেন্টের তারিখ/],
  ['returnCharge', /return (charge|fee|cost)|রিটার্ন চার্জ/],
  ['codFee', /cod (charge|fee)|collection (charge|fee)|cash handling|কড চার্জ|cod চার্জ/],
  ['charge', /^(total )?(delivery|shipping|courier) (charge|fee|cost)s?$|^delivery charge|^charge$|ডেলিভারি চার্জ/],
  ['collected', /collected|collection amount|cash collected|কালেক্টেড|সংগৃহীত/],
  ['payout', /payable|payout|net (amount|payable|payment)|paid amount|settled amount|পরিশোধ/],
  ['codDue', /^cod( amount)?$|cod amount|amount to collect|^amount$|^price$|টাকার পরিমাণ/],
  ['invoice', /invoice|merchant order|order id|order no|অর্ডার আইডি|ইনভয়েস/],
  ['consignment', /consignment|tracking|parcel id|^cid$|কনসাইনমেন্ট/],
  ['status', /status|অবস্থা|স্ট্যাটাস/],
];

/** Index of the header row (the first row that looks like headers) and the guessed mapping. */
export function detectColumns(rows: string[][]): { headerRow: number; mapping: Partial<Record<ImportField, number>> } {
  let best = { headerRow: 0, mapping: {} as Partial<Record<ImportField, number>>, score: -1 };
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const mapping: Partial<Record<ImportField, number>> = {};
    rows[r].forEach((h, i) => {
      const n = norm(h);
      if (!n) return;
      for (const [field, re] of PATTERNS) {
        if (mapping[field] === undefined && re.test(n)) {
          mapping[field] = i;
          return;
        }
      }
    });
    const score = Object.keys(mapping).length;
    if (score > best.score) best = { headerRow: r, mapping, score };
  }
  return { headerRow: best.headerRow, mapping: best.mapping };
}

export function parseAmount(v: unknown): number | null {
  const s = String(v ?? '')
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    .replace(/[৳,\s]|tk|bdt/gi, '');
  if (s === '' || s === '-') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function normalizeParcelStatus(v: unknown): 'delivered' | 'partial' | 'returned' | '' {
  const s = norm(String(v ?? ''));
  if (!s) return '';
  if (/partial|আংশিক/.test(s)) return 'partial';
  if (/return|cancel|reject|refused|failed|বাতিল|ফেরত/.test(s)) return 'returned';
  if (/deliver|completed|paid|ডেলিভারি/.test(s)) return 'delivered';
  return '';
}

export interface ImportMatch {
  row: number;
  orderDocId: string;
  orderLabel: string;
  matchedBy: 'invoice' | 'consignment';
  account: CourierAccount;
}

export interface ImportPlan {
  matches: ImportMatch[];
  unmatched: { row: number; key: string }[];
  skipped: number;
}

/** Turns sheet rows into courierAccount updates for matching orders. */
export function planImport(
  rows: string[][],
  headerRow: number,
  mapping: Partial<Record<ImportField, number>>,
  orders: any[],
  courier: 'Steadfast' | 'Pathao',
): ImportPlan {
  const byId = new Map<string, any>();
  const byConsignment = new Map<string, any>();
  for (const o of orders || []) {
    if (!o || o.deleted) continue;
    if (o.id) byId.set(String(o.id).toLowerCase(), o);
    if (o.orderId) byId.set(String(o.orderId).toLowerCase(), o);
    for (const v of [o.courierConsignmentId, o.courierTrackingId, o.courierAccount?.consignmentId, o.couriers?.consignmentId, o.couriers?.trackingId]) {
      if (v !== undefined && v !== null && String(v).trim()) byConsignment.set(String(v).trim().toLowerCase(), o);
    }
  }
  const cell = (r: string[], f: ImportField) => (mapping[f] === undefined ? '' : String(r[mapping[f]!] ?? '').trim());

  const plan: ImportPlan = { matches: [], unmatched: [], skipped: 0 };
  const seen = new Set<string>();
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i];
    const inv = cell(r, 'invoice');
    const cid = cell(r, 'consignment');
    if (!inv && !cid) { plan.skipped++; continue; }
    let order = inv ? byId.get(inv.toLowerCase()) : undefined;
    let matchedBy: ImportMatch['matchedBy'] = 'invoice';
    if (!order && cid) { order = byConsignment.get(cid.toLowerCase()); matchedBy = 'consignment'; }
    if (!order) { plan.unmatched.push({ row: i + 1, key: inv || cid }); continue; }

    const status = normalizeParcelStatus(cell(r, 'status'));
    const acc: CourierAccount = { courier, source: 'csv', updatedAt: new Date().toISOString() };
    if (cid) acc.consignmentId = cid;
    if (status) acc.parcelStatus = status;
    const collected = parseAmount(cell(r, 'collected'));
    const due = parseAmount(cell(r, 'codDue'));
    if (collected !== null) acc.collected = collected;
    else if (status === 'returned') acc.collected = 0;
    else if (due !== null && (status === 'delivered' || (!status && String(order.status).toLowerCase() === 'delivered'))) acc.collected = due;
    const charge = parseAmount(cell(r, 'charge'));
    if (charge !== null) acc.charge = charge;
    const codFee = parseAmount(cell(r, 'codFee'));
    if (codFee !== null) acc.codFee = codFee;
    const returnCharge = parseAmount(cell(r, 'returnCharge'));
    if (returnCharge !== null) acc.returnCharge = returnCharge;
    const payout = parseAmount(cell(r, 'payout'));
    if (payout !== null) acc.payout = payout;
    const paymentId = cell(r, 'paymentId');
    if (paymentId) acc.paymentId = paymentId;
    const paidAt = cell(r, 'paidAt');
    if (paidAt) acc.paidAt = paidAt;
    if (payout !== null && !acc.paymentId && !acc.paidAt) acc.paidAt = 'csv';

    // The same order twice in one file: the later row wins
    if (seen.has(order.id)) plan.matches = plan.matches.filter((m) => m.orderDocId !== order.id);
    seen.add(order.id);
    plan.matches.push({ row: i + 1, orderDocId: String(order.id), orderLabel: String(order.orderId || order.id), matchedBy, account: acc });
  }
  return plan;
}
