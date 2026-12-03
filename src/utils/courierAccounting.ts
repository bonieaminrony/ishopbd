/**
 * Courier money and real profit per order.
 *
 * Every order can carry `courierAccount`, filled by the Steadfast webhook, the Steadfast payout
 * sync or an Excel/CSV upload (Steadfast or Pathao):
 *   collected     what the courier took from the customer
 *   charge        the courier's real delivery charge
 *   codFee        the COD / collection fee (Steadfast: 1%)
 *   returnCharge  extra charge for a returned parcel
 *   payout        what the courier paid us for this parcel (once paid)
 *   paymentId / paidAt   the payout it was paid in
 *
 * Rules (as asked):
 *   delivered: income = product sale + delivery charge from the customer
 *              cost   = product buying price + courier charge + COD fee (+ return charge)
 *   returned:  never a profit; the courier's charges are a loss (product goes back to stock)
 *   partial:   income = what was collected; buying price only for the share kept (estimate)
 * Orders without courier figures yet count the courier charge as equal to the customer's
 * delivery charge and are marked `estimated` until real figures arrive.
 */

export interface CourierAccount {
  courier?: string;
  consignmentId?: string;
  parcelStatus?: string;
  collected?: number | null;
  charge?: number | null;
  codFee?: number | null;
  returnCharge?: number | null;
  payout?: number | null;
  paymentId?: string;
  paidAt?: string;
  source?: string;
  updatedAt?: string;
}

export type ParcelOutcome = 'delivered' | 'partial' | 'returned';

export interface OrderAccount {
  id: string;
  orderId: string;
  date: Date | null;
  customer: string;
  courier: string;
  outcome: ParcelOutcome;
  productRevenue: number;
  customerDelivery: number;
  productCost: number;
  /** courier charge + COD fee + return charge (estimated when not known yet) */
  courierCost: number;
  courierKnown: boolean;
  /** customer delivery charge − courier charge (delivered parcels) */
  deliveryPL: number;
  income: number;
  expense: number;
  net: number;
  expectedCod: number;
  collected: number | null;
  /** what the courier owes us for this parcel: collected − its charges */
  expectedPayout: number | null;
  received: number;
  paid: boolean;
  paymentId?: string;
  estimated: boolean;
  missingBuyingPrice: boolean;
  flags: { loss: boolean; deliveryLoss: boolean; codMismatch: boolean; payoutMismatch: boolean };
}

const num = (v: any): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const known = (v: any): boolean => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
const round = (n: number) => Math.round(n * 100) / 100;

export function orderDate(order: any): Date | null {
  const c = order?.createdAt;
  if (c && typeof c === 'object' && typeof c.seconds === 'number') return new Date(c.seconds * 1000);
  const raw = order?.date || (typeof c === 'string' ? c : null);
  if (raw) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
}

/** Delivered, partly delivered or returned — or null when the parcel is not finished yet. */
export function parcelOutcome(order: any): ParcelOutcome | null {
  const acc: CourierAccount = order?.courierAccount || {};
  const s = String(acc.parcelStatus || '').toLowerCase();
  if (s.startsWith('partial')) return 'partial';
  if (s === 'returned' || s.startsWith('cancel') || s.includes('return')) return 'returned';
  if (s.startsWith('deliver')) return 'delivered';
  const st = String(order?.status || '').toLowerCase();
  if (st === 'delivered') return 'delivered';
  if (st === 'partial' || st === 'partial_delivered' || st === 'partially_delivered') return 'partial';
  if (st === 'returned') return 'returned';
  // Cancelled after it was handed to the courier = came back
  if (st === 'cancelled' && (order?.courierConsignmentId || order?.courierTrackingId || acc.charge != null)) return 'returned';
  return null;
}

function buyingPriceOf(item: any, products: any[]): number {
  let buy = num(item?.product?.buyingPrice || item?.buyingPrice);
  if (!buy) {
    const id = item?.product?.id || item?.id;
    const name = item?.product?.name || item?.name;
    const p = (products || []).find((x) => x?.id === id) || (name ? (products || []).find((x) => x?.name === name) : null);
    buy = num(p?.buyingPrice);
  }
  return buy;
}

export function accountForOrder(order: any, products: any[] = []): OrderAccount | null {
  if (!order || order.deleted) return null;
  const outcome = parcelOutcome(order);
  if (!outcome) return null;
  const acc: CourierAccount = order.courierAccount || {};
  const items: any[] = Array.isArray(order.items) ? order.items : [];

  const customerDelivery = num(order.deliveryCharge);
  const itemsTotal = items.reduce((s, it) => s + num(it?.price ?? it?.product?.price) * num(it?.quantity || 1), 0);
  const total = known(order.total) ? num(order.total) : itemsTotal + customerDelivery;
  // What the customer paid for the products after discounts
  const productRevenue = Math.max(0, total - customerDelivery);
  let missingBuyingPrice = false;
  const productCostFull = items.reduce((s, it) => {
    const b = buyingPriceOf(it, products);
    if (!b) missingBuyingPrice = true;
    return s + b * num(it?.quantity || 1);
  }, 0);
  const expectedCod = known(order.codAmount) ? num(order.codAmount) : Math.max(0, total - num(order.paidAmount));

  const courierKnown = known(acc.charge);
  const charge = courierKnown ? num(acc.charge) : outcome === 'returned' ? customerDelivery : customerDelivery;
  const codFee = known(acc.codFee) ? num(acc.codFee) : 0;
  const returnCharge = known(acc.returnCharge) ? num(acc.returnCharge) : 0;
  const courierCost = charge + codFee + returnCharge;
  const collected = known(acc.collected) ? num(acc.collected) : null;

  let income = 0;
  let productCost = 0;
  let estimated = !courierKnown;
  if (outcome === 'delivered') {
    income = productRevenue + customerDelivery;
    productCost = productCostFull;
  } else if (outcome === 'returned') {
    // Nothing sold; a customer who paid the rider something (e.g. the delivery charge) still counts
    income = collected ?? 0;
    productCost = 0;
  } else {
    const got = collected ?? 0;
    income = got;
    const keptShare = productRevenue > 0 ? Math.min(1, Math.max(0, (got - customerDelivery) / productRevenue)) : 0;
    productCost = productCostFull * keptShare;
    estimated = true;
  }
  const expense = productCost + courierCost;
  const net = income - expense;
  const deliveryPL = outcome === 'delivered' ? customerDelivery - (charge + codFee) : 0;

  const expectedPayout = collected !== null ? collected - courierCost : null;
  const paid = Boolean(acc.paymentId || acc.paidAt);
  const received = paid ? (known(acc.payout) ? num(acc.payout) : expectedPayout ?? 0) : 0;

  const codMismatch = outcome === 'delivered' && collected !== null && Math.abs(collected - expectedCod) > 1;
  const payoutMismatch = paid && known(acc.payout) && expectedPayout !== null && Math.abs(num(acc.payout) - expectedPayout) > 1;

  return {
    id: String(order.id || ''),
    orderId: String(order.orderId || order.id || ''),
    date: orderDate(order),
    customer: String(order.customerName || ''),
    courier: String(acc.courier || order.courierName || (order.courierConsignmentId ? 'Steadfast' : '') || ''),
    outcome,
    productRevenue: round(productRevenue),
    customerDelivery: round(customerDelivery),
    productCost: round(productCost),
    courierCost: round(courierCost),
    courierKnown,
    deliveryPL: round(deliveryPL),
    income: round(income),
    expense: round(expense),
    net: round(net),
    expectedCod: round(expectedCod),
    collected,
    expectedPayout: expectedPayout === null ? null : round(expectedPayout),
    received: round(received),
    paid,
    paymentId: acc.paymentId,
    estimated,
    missingBuyingPrice: outcome !== 'returned' && missingBuyingPrice,
    flags: {
      loss: net < 0,
      deliveryLoss: courierKnown && deliveryPL < 0,
      codMismatch,
      payoutMismatch: Boolean(payoutMismatch),
    },
  };
}

export interface LedgerSummary {
  orders: number;
  delivered: number;
  returned: number;
  partial: number;
  sales: number;
  customerDelivery: number;
  productCost: number;
  courierCost: number;
  deliveryPL: number;
  returnLoss: number;
  net: number;
  collected: number;
  courierCharges: number;
  received: number;
  pendingWithCourier: number;
  missingCourierData: number;
  missingBuyingPrice: number;
  alerts: number;
}

export function summarize(rows: OrderAccount[]): LedgerSummary {
  const s: LedgerSummary = {
    orders: rows.length, delivered: 0, returned: 0, partial: 0, sales: 0, customerDelivery: 0, productCost: 0,
    courierCost: 0, deliveryPL: 0, returnLoss: 0, net: 0, collected: 0, courierCharges: 0, received: 0,
    pendingWithCourier: 0, missingCourierData: 0, missingBuyingPrice: 0, alerts: 0,
  };
  for (const r of rows) {
    s[r.outcome] += 1;
    if (r.outcome !== 'returned') {
      s.sales += r.outcome === 'delivered' ? r.productRevenue : Math.max(0, r.income - r.customerDelivery);
      s.customerDelivery += r.customerDelivery;
    }
    s.productCost += r.productCost;
    s.courierCost += r.courierCost;
    s.deliveryPL += r.deliveryPL;
    if (r.outcome === 'returned') s.returnLoss += Math.max(0, -r.net);
    s.net += r.net;
    if (r.collected !== null) {
      s.collected += r.collected;
      s.courierCharges += r.courierKnown ? r.courierCost : 0;
    }
    s.received += r.received;
    if (!r.paid && r.expectedPayout !== null) s.pendingWithCourier += r.expectedPayout;
    if (!r.courierKnown) s.missingCourierData += 1;
    if (r.missingBuyingPrice) s.missingBuyingPrice += 1;
    if (r.flags.loss || r.flags.deliveryLoss || r.flags.codMismatch || r.flags.payoutMismatch) s.alerts += 1;
  }
  for (const k of Object.keys(s) as (keyof LedgerSummary)[]) s[k] = round(s[k]);
  return s;
}

/** Groups rows by day (YYYY-MM-DD) or month (YYYY-MM) for the P&L table, newest first. */
export function groupByPeriod(rows: OrderAccount[], by: 'day' | 'month'): { key: string; summary: LedgerSummary }[] {
  const groups = new Map<string, OrderAccount[]>();
  for (const r of rows) {
    const d = r.date;
    const key = d
      ? by === 'day'
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      : 'no-date';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }
  return [...groups.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([key, list]) => ({ key, summary: summarize(list) }));
}
