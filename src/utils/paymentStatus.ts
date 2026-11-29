// One place that answers "how is this order being paid?" for the admin.
//
// Payment state (what is left to collect) and payment method (how the money came in)
// are kept apart:
//   cod      nothing paid yet, the courier collects the full total
//   partial  some money paid in advance, the courier collects the rest
//   paid     fully paid, the courier collects nothing
//   due      POS sale on credit (বাকি): the customer owes the rest
//
// Old orders only have `paymentMethod` (and sometimes `codAmount`), so the state is
// worked out from those when `paymentStatus` is missing.

export type PaymentState = 'cod' | 'partial' | 'paid' | 'due';
export type PaidVia = 'cash' | 'bkash' | 'nagad' | 'bank' | 'card' | 'wallet';

export const PAYMENT_STATES: PaymentState[] = ['cod', 'partial', 'paid', 'due'];
export const PAID_VIA: PaidVia[] = ['cash', 'bkash', 'nagad', 'bank'];

export const PAYMENT_STATE_LABEL: Record<PaymentState, string> = {
  cod: 'COD',
  partial: 'আংশিক পেইড',
  paid: 'পেইড',
  due: 'বাকি',
};

export const PAID_VIA_LABEL: Record<PaidVia, string> = {
  cash: 'ক্যাশ',
  bkash: 'বিকাশ',
  nagad: 'নগদ',
  bank: 'ব্যাংক',
  card: 'কার্ড',
  wallet: 'ওয়ালেট',
};

export interface PaymentInfo {
  state: PaymentState;
  /** How the paid part came in; null when nothing is paid */
  via: PaidVia | null;
  total: number;
  paid: number;
  /** Still to collect (by the courier for cod/partial, from the customer for due) */
  remaining: number;
}

export interface PaymentUpdate {
  state: PaymentState;
  via?: PaidVia | null;
  /** Only used for partial and due */
  paidAmount?: number;
  transId?: string;
}

const num = (v: any): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export const normalizeVia = (v: any): PaidVia | null => {
  const s = String(v || '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'cash' || s === 'ক্যাশ') return 'cash';
  if (s.includes('bkash') || s === 'বিকাশ') return 'bkash';
  if (s.includes('nagad') || s === 'নগদ') return 'nagad';
  if (s.includes('bank') || s === 'ব্যাংক' || s === 'online') return 'bank';
  if (s === 'card') return 'card';
  if (s === 'wallet') return 'wallet';
  if (s === 'rocket') return 'bank';
  return null;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function getPaymentInfo(order: any): PaymentInfo {
  const total = Math.max(0, num(order?.total));
  const method = String(order?.paymentMethod || '').trim().toLowerCase();
  const storedStatus = String(order?.paymentStatus || '').trim().toLowerCase();
  const via = normalizeVia(order?.paidVia) || normalizeVia(method);
  const hasPaid = order?.paidAmount !== undefined && order?.paidAmount !== null && order?.paidAmount !== '';
  const hasCod = order?.codAmount !== undefined && order?.codAmount !== null && order?.codAmount !== '';

  const build = (state: PaymentState, paid: number, v: PaidVia | null): PaymentInfo => {
    const p = clamp(paid, 0, total);
    return {
      state,
      via: p > 0 || state === 'paid' ? v || 'cash' : null,
      total,
      paid: p,
      remaining: Math.max(0, total - p),
    };
  };

  // POS credit sale, or anything marked বাকি
  if (method === 'due' || storedStatus === 'due' || (storedStatus === 'unpaid' && method !== 'cod' && method !== '')) {
    const paid = hasPaid ? num(order.paidAmount) : 0;
    if (paid >= total && total > 0) return build('paid', total, via);
    return build('due', paid, via);
  }

  if (storedStatus === 'paid') return build('paid', total, via);
  if (storedStatus === 'cod') return build('cod', 0, null);
  if (storedStatus === 'partial') {
    const paid = hasPaid ? num(order.paidAmount) : hasCod ? total - num(order.codAmount) : 0;
    if (paid <= 0) return build('cod', 0, null);
    if (paid >= total) return build('paid', total, via);
    return build('partial', paid, via);
  }

  // Old orders: work it out from the method and what the courier collects.
  let paid: number;
  if (hasPaid) paid = num(order.paidAmount);
  else if (hasCod) paid = total - num(order.codAmount);
  else paid = method === '' || method === 'cod' || method === 'n/a' || !via ? 0 : total;

  if (paid <= 0) return build('cod', 0, null);
  if (paid >= total) return build('paid', total, via);
  return build('partial', paid, via);
}

/** Firestore fields for a payment change. Keeps paymentMethod/codAmount right for the courier and old screens. */
export function paymentFields(order: any, update: PaymentUpdate): Record<string, any> {
  const total = Math.max(0, num(order?.total));
  const via: PaidVia = update.via || 'cash';
  const fields: Record<string, any> = {};
  switch (update.state) {
    case 'cod':
      Object.assign(fields, { paymentStatus: 'cod', paidAmount: 0, codAmount: total, paidVia: null, paymentMethod: 'cod' });
      break;
    case 'paid':
      Object.assign(fields, { paymentStatus: 'paid', paidAmount: total, codAmount: 0, paidVia: via, paymentMethod: via });
      break;
    case 'partial': {
      const paid = clamp(num(update.paidAmount), 0, total);
      if (paid <= 0) return paymentFields(order, { state: 'cod' });
      if (paid >= total) return paymentFields(order, { ...update, state: 'paid' });
      Object.assign(fields, { paymentStatus: 'partial', paidAmount: paid, codAmount: total - paid, paidVia: via, paymentMethod: 'cod' });
      break;
    }
    case 'due': {
      const paid = clamp(num(update.paidAmount), 0, total);
      if (paid >= total && total > 0) return paymentFields(order, { ...update, state: 'paid' });
      Object.assign(fields, { paymentStatus: 'due', paidAmount: paid, codAmount: total - paid, paidVia: paid > 0 ? via : null, paymentMethod: 'due' });
      break;
    }
  }
  if (update.transId !== undefined) {
    const t = String(update.transId || '').trim();
    if (t) fields.transId = t;
  }
  return fields;
}

/** Short text for a badge: "COD", "পেইড · বিকাশ", "আংশিক ৳500", "বাকি ৳1,200" */
export function paymentShortLabel(info: PaymentInfo): string {
  const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-US')}`;
  switch (info.state) {
    case 'cod':
      return 'COD';
    case 'paid':
      return `পেইড${info.via ? ` · ${PAID_VIA_LABEL[info.via]}` : ''}`;
    case 'partial':
      return `আংশিক ${tk(info.paid)}`;
    case 'due':
      return `বাকি ${tk(info.remaining)}`;
  }
}
