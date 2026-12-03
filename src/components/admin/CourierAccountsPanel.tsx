import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Loader2, RefreshCw, Upload, X } from 'lucide-react';
import { collection, doc, getDoc, getDocs, updateDoc } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { db } from '../../lib/firebase';
import { getAdminAuthHeaders } from '../../utils/adminAuth';
import { accountForOrder, groupByPeriod, summarize, type OrderAccount } from '../../utils/courierAccounting';
import { IMPORT_FIELDS, detectColumns, planImport, type ImportField, type ImportPlan } from '../../utils/courierImport';
import { readSheetFile, type SheetRows } from '../../utils/sheetReader';

interface Props {
  orders: any[];
  products: any[];
}

const money = (n: number) => `${n < 0 ? '−' : ''}৳${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

type Range = 'this_month' | 'last_month' | 'last_30' | 'all' | 'custom';
type Filter = 'all' | 'alerts' | 'loss' | 'delivery_loss' | 'mismatch' | 'returned' | 'unpaid' | 'estimate';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'alerts', label: 'Alerts' },
  { key: 'loss', label: 'Loss' },
  { key: 'delivery_loss', label: 'Delivery loss' },
  { key: 'mismatch', label: 'Mismatch' },
  { key: 'returned', label: 'Returned' },
  { key: 'unpaid', label: 'Not paid yet' },
  { key: 'estimate', label: 'No courier data' },
];

function rangeBounds(range: Range, from: string, to: string): [Date | null, Date | null] {
  const now = new Date();
  if (range === 'this_month') return [new Date(now.getFullYear(), now.getMonth(), 1), null];
  if (range === 'last_month') return [new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 1)];
  if (range === 'last_30') return [new Date(now.getTime() - 30 * 86400000), null];
  if (range === 'custom') {
    const a = from ? new Date(`${from}T00:00:00`) : null;
    const b = to ? new Date(new Date(`${to}T00:00:00`).getTime() + 86400000) : null;
    return [a, b];
  }
  return [null, null];
}

function Card({ label, value, tone = 'plain', note }: { label: string; value: string; tone?: 'plain' | 'good' | 'bad'; note?: string }) {
  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-3.5 md:p-4 min-w-0">
      <p className="text-[11px] md:text-xs font-bold text-gray-500 leading-tight">{label}</p>
      <p className={`mt-1 text-lg md:text-xl font-extrabold tabular-nums truncate ${tone === 'good' ? 'text-emerald-600' : tone === 'bad' ? 'text-red-600' : 'text-gray-900'}`}>
        {value}
      </p>
      {note && <p className="mt-0.5 text-[10.5px] text-gray-500 leading-snug">{note}</p>}
    </div>
  );
}

/** Every order, read once per visit to this tab (the admin keeps only the newest ones in memory). */
let allOrdersCache: any[] | null = null;

export default function CourierAccountsPanel({ orders: liveOrders, products }: Props) {
  const [fullOrders, setFullOrders] = useState<any[] | null>(allOrdersCache);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const loadAllOrders = async () => {
    setLoadingOrders(true);
    try {
      const snap = await getDocs(collection(db, 'orders'));
      allOrdersCache = snap.docs.map((d) => ({ ...(d.data() as any), id: d.id }));
      setFullOrders(allOrdersCache);
    } catch (err: any) {
      toast.error(`Could not load all orders: ${err?.message || err}`);
    } finally {
      setLoadingOrders(false);
    }
  };
  useEffect(() => {
    if (!allOrdersCache) loadAllOrders();
  }, []);
  // Newest copies from the live list win over the once-read copies
  const orders = useMemo(() => {
    const map = new Map<string, any>();
    for (const o of fullOrders || []) map.set(String(o.id), o);
    for (const o of liveOrders || []) map.set(String(o.id), o);
    return [...map.values()];
  }, [fullOrders, liveOrders]);

  const [range, setRange] = useState<Range>('this_month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [courier, setCourier] = useState<'all' | 'Steadfast' | 'Pathao'>('all');
  const [filter, setFilter] = useState<Filter>('all');
  const [groupBy, setGroupBy] = useState<'day' | 'month'>('day');
  const [showRows, setShowRows] = useState(50);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [syncing, setSyncing] = useState(false);

  // Excel/CSV import
  const fileRef = useRef<HTMLInputElement>(null);
  const [importCourier, setImportCourier] = useState<'Steadfast' | 'Pathao'>('Steadfast');
  const [sheet, setSheet] = useState<{ name: string; rows: SheetRows } | null>(null);
  const [headerRow, setHeaderRow] = useState(0);
  const [mapping, setMapping] = useState<Partial<Record<ImportField, number>>>({});
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    getDoc(doc(db, 'admin_config', 'courier_payouts'))
      .then((snap) => setPayouts(Array.isArray(snap.data()?.list) ? snap.data()!.list : []))
      .catch(() => {});
  }, []);

  const allRows = useMemo(
    () => (orders || []).map((o) => accountForOrder(o, products)).filter(Boolean) as OrderAccount[],
    [orders, products],
  );

  const rows = useMemo(() => {
    const [a, b] = rangeBounds(range, from, to);
    return allRows.filter((r) => {
      if (courier !== 'all' && r.courier.toLowerCase() !== courier.toLowerCase()) return false;
      if (!r.date) return range === 'all';
      if (a && r.date < a) return false;
      if (b && r.date >= b) return false;
      return true;
    });
  }, [allRows, range, from, to, courier]);

  const s = useMemo(() => summarize(rows), [rows]);
  const periods = useMemo(() => groupByPeriod(rows, groupBy), [rows, groupBy]);

  const shown = useMemo(() => {
    const pick = (r: OrderAccount) => {
      switch (filter) {
        case 'alerts': return r.flags.loss || r.flags.deliveryLoss || r.flags.codMismatch || r.flags.payoutMismatch;
        case 'loss': return r.flags.loss;
        case 'delivery_loss': return r.flags.deliveryLoss;
        case 'mismatch': return r.flags.codMismatch || r.flags.payoutMismatch;
        case 'returned': return r.outcome === 'returned';
        case 'unpaid': return !r.paid;
        case 'estimate': return !r.courierKnown;
        default: return true;
      }
    };
    return rows
      .filter(pick)
      .sort((x, y) => (y.date?.getTime() || 0) - (x.date?.getTime() || 0));
  }, [rows, filter]);

  const syncPayouts = async () => {
    setSyncing(true);
    try {
      const headers = await getAdminAuthHeaders(true);
      const res = await fetch('/api/admin/courier/sync-payouts', { method: 'POST', headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || `HTTP ${res.status}`);
      if (Array.isArray(data.payouts)) setPayouts(data.payouts);
      if (data.report?.matched) loadAllOrders();
      const rep = data.report || {};
      toast.success(`Steadfast: ${rep.payouts || 0} payouts, ${rep.matched || 0} parcels matched${rep.unmatched?.length ? `, ${rep.unmatched.length} not found` : ''}`, { duration: 6000 });
    } catch (err: any) {
      toast.error(`Payout sync failed: ${err?.message || err}`);
    } finally {
      setSyncing(false);
    }
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const sheetRows = await readSheetFile(file);
      if (sheetRows.length < 2) throw new Error('ফাইলে কোনো সারি পাওয়া যায়নি');
      const guess = detectColumns(sheetRows);
      setSheet({ name: file.name, rows: sheetRows });
      setHeaderRow(guess.headerRow);
      setMapping(guess.mapping);
    } catch (err: any) {
      toast.error(err?.message || 'ফাইল পড়া যায়নি');
    }
  };

  const plan: ImportPlan | null = useMemo(
    () => (sheet ? planImport(sheet.rows, headerRow, mapping, orders, importCourier) : null),
    [sheet, headerRow, mapping, orders, importCourier],
  );
  const canApply = Boolean(plan && plan.matches.length > 0 && (mapping.invoice !== undefined || mapping.consignment !== undefined));

  const applyImport = async () => {
    if (!plan) return;
    setApplying(true);
    let ok = 0;
    let failed = 0;
    for (const m of plan.matches) {
      const patch: Record<string, any> = {};
      for (const [k, v] of Object.entries(m.account)) patch[`courierAccount.${k}`] = v;
      try {
        await updateDoc(doc(db, 'orders', m.orderDocId), patch);
        ok++;
      } catch {
        failed++;
      }
    }
    setApplying(false);
    if (failed) toast.error(`${ok} orders updated, ${failed} failed`);
    else toast.success(`${ok} orders updated from ${sheet?.name}`);
    setSheet(null);
    loadAllOrders();
  };

  const headers = sheet ? sheet.rows[headerRow] || [] : [];

  return (
    <div className="space-y-4 md:space-y-5 font-sans">
      {/* Period and courier */}
      <div className="bg-white border border-gray-100 rounded-2xl p-3 md:p-4 flex flex-wrap items-center gap-2">
        {([
          ['this_month', 'This month'],
          ['last_month', 'Last month'],
          ['last_30', 'Last 30 days'],
          ['all', 'All time'],
          ['custom', 'Custom'],
        ] as [Range, string][]).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setRange(k)}
            className={`h-9 px-3 rounded-xl text-xs font-bold ${range === k ? 'bg-[#4f46e5]/10 text-[#4f46e5]' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            {label}
          </button>
        ))}
        {range === 'custom' && (
          <div className="flex items-center gap-1.5">
            <input type="date" value={from} max={to || dayKey(new Date())} onChange={(e) => setFrom(e.target.value)} aria-label="From" className="h-9 rounded-xl border border-gray-200 bg-white px-2 text-xs" />
            <span className="text-xs text-gray-400">–</span>
            <input type="date" value={to} min={from} max={dayKey(new Date())} onChange={(e) => setTo(e.target.value)} aria-label="To" className="h-9 rounded-xl border border-gray-200 bg-white px-2 text-xs" />
          </div>
        )}
        <button
          type="button"
          onClick={loadAllOrders}
          disabled={loadingOrders}
          title="Read all orders again"
          className="ml-auto h-9 px-2.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 flex items-center gap-1.5 disabled:opacity-60"
        >
          <RefreshCw size={13} className={loadingOrders ? 'animate-spin' : ''} />
          {loadingOrders ? 'Loading orders…' : `${orders.length} orders`}
        </button>
        <select
          value={courier}
          onChange={(e) => setCourier(e.target.value as any)}
          aria-label="Courier"
          className="h-9 rounded-xl border border-gray-200 bg-white px-2.5 text-xs font-bold text-gray-700"
        >
          <option value="all">All couriers</option>
          <option value="Steadfast">Steadfast</option>
          <option value="Pathao">Pathao</option>
        </select>
      </div>

      {/* Courier in / out ledger */}
      <section>
        <h3 className="text-sm font-extrabold text-gray-900 mb-2">Courier ledger</h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 md:gap-3">
          <Card label="Collected by courier" value={money(s.collected)} note="from customers" />
          <Card label="Courier charges" value={money(s.courierCharges)} tone="bad" note="delivery + COD + return" />
          <Card label="Paid to us" value={money(s.received)} tone="good" note="in Steadfast payouts / file" />
          <Card label="Still with courier" value={money(s.pendingWithCourier)} note="not paid out yet" />
        </div>
      </section>

      {/* Profit and loss */}
      <section>
        <h3 className="text-sm font-extrabold text-gray-900 mb-2">Profit & loss</h3>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 md:gap-3">
          <Card label={`Sales (${s.delivered + s.partial} delivered)`} value={money(s.sales)} />
          <Card label="Product buying cost" value={money(s.productCost)} />
          <Card label="Delivery profit / loss" value={money(s.deliveryPL)} tone={s.deliveryPL < 0 ? 'bad' : 'good'} note="customer charge − courier charge" />
          <Card label={`Return loss (${s.returned})`} value={money(-s.returnLoss)} tone={s.returnLoss > 0 ? 'bad' : 'plain'} />
          <Card label="Net profit" value={money(s.net)} tone={s.net < 0 ? 'bad' : 'good'} note="before shop expenses" />
        </div>
        {(s.missingCourierData > 0 || s.missingBuyingPrice > 0) && (
          <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-[12px] text-gray-700">
            <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-600" />
            <p className="min-w-0">
              {s.missingCourierData > 0 && (
                <>
                  <b>{s.missingCourierData}</b> orders have no courier figures yet: their courier charge is taken as the customer's delivery
                  charge until Steadfast sends it or you upload the courier's Excel/CSV.{' '}
                </>
              )}
              {s.missingBuyingPrice > 0 && (
                <>
                  <b>{s.missingBuyingPrice}</b> orders have a product without a buying price (set it in Products), so their profit is too high.
                </>
              )}
            </p>
          </div>
        )}
      </section>

      {/* Sync and upload */}
      <section className="bg-white border border-gray-100 rounded-2xl p-3.5 md:p-4">
        <h3 className="text-sm font-extrabold text-gray-900">Courier data</h3>
        <p className="text-[12px] text-gray-500 mt-0.5">
          New Steadfast parcels fill in automatically from the webhook. Payouts and older parcels: sync or upload the courier's file.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={syncPayouts}
            disabled={syncing}
            className="h-10 px-3.5 rounded-xl bg-[#4f46e5] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-60"
          >
            {syncing ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Sync Steadfast payouts
          </button>
          <div className="flex items-center gap-1.5">
            <select
              value={importCourier}
              onChange={(e) => setImportCourier(e.target.value as any)}
              aria-label="Courier of the file"
              className="h-10 rounded-xl border border-gray-200 bg-white px-2.5 text-xs font-bold text-gray-700"
            >
              <option value="Steadfast">Steadfast file</option>
              <option value="Pathao">Pathao file</option>
            </select>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="h-10 px-3.5 rounded-xl border border-gray-200 bg-white text-gray-800 text-xs font-bold flex items-center gap-2 hover:bg-gray-50"
            >
              <Upload size={15} /> Upload Excel / CSV
            </button>
            <input ref={fileRef} type="file" accept=".xlsx,.csv,.txt" onChange={onFile} className="hidden" />
          </div>
          {payouts.length > 0 && (
            <span className="text-[11px] text-gray-500">
              Last payout: {payouts[0].paymentId} · {money(Number(payouts[0].amount) || 0)} {payouts[0].paidAt ? `· ${String(payouts[0].paidAt).slice(0, 10)}` : ''}
            </span>
          )}
        </div>

        {sheet && plan && (
          <div className="mt-4 rounded-xl border border-gray-200 p-3 md:p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-gray-900 flex items-center gap-1.5 min-w-0">
                  <FileSpreadsheet size={15} className="shrink-0" /> <span className="truncate">{sheet.name}</span>
                </p>
                <p className="text-[11px] text-gray-500 mt-0.5">Check the columns, then apply. Rows are matched by invoice, then by consignment id.</p>
              </div>
              <button type="button" onClick={() => setSheet(null)} aria-label="Close" className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-50">
                <X size={16} />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex items-center gap-2 text-[12px] min-w-0">
                <span className="w-40 shrink-0 font-bold text-gray-700">Header row</span>
                <select value={headerRow} onChange={(e) => setHeaderRow(Number(e.target.value))} className="flex-1 min-w-0 h-8 rounded-lg border border-gray-200 bg-white px-2 text-[12px]">
                  {sheet.rows.slice(0, 10).map((r, i) => (
                    <option key={i} value={i}>{`Row ${i + 1}: ${r.filter(Boolean).slice(0, 4).join(', ')}`.slice(0, 60)}</option>
                  ))}
                </select>
              </label>
              {IMPORT_FIELDS.map((f) => (
                <label key={f.key} className="flex items-center gap-2 text-[12px] min-w-0" title={f.hint}>
                  <span className="w-40 shrink-0 font-bold text-gray-700 truncate">{f.label}</span>
                  <select
                    value={mapping[f.key] ?? ''}
                    onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value === '' ? undefined : Number(e.target.value) }))}
                    className="flex-1 min-w-0 h-8 rounded-lg border border-gray-200 bg-white px-2 text-[12px]"
                  >
                    <option value="">— not in file —</option>
                    {headers.map((h, i) => (
                      <option key={i} value={i}>{h || `Column ${i + 1}`}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
              <span className="font-bold text-emerald-700">{plan.matches.length} {plan.matches.length === 1 ? 'order' : 'orders'} matched</span>
              {plan.unmatched.length > 0 && (
                <span className="text-red-600 font-bold" title={plan.unmatched.slice(0, 20).map((u) => `row ${u.row}: ${u.key}`).join('\n')}>
                  {plan.unmatched.length} {plan.unmatched.length === 1 ? 'row' : 'rows'} not found on the site
                </span>
              )}
              {plan.skipped > 0 && <span className="text-gray-500">{plan.skipped} {plan.skipped === 1 ? 'row' : 'rows'} without invoice / consignment</span>}
            </div>
            {plan.matches.length > 0 && (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[560px] text-[11.5px]">
                  <thead>
                    <tr className="text-left text-gray-500">
                      <th className="py-1 pr-2 font-bold">Order</th>
                      <th className="py-1 pr-2 font-bold">Status</th>
                      <th className="py-1 pr-2 font-bold text-right">Collected</th>
                      <th className="py-1 pr-2 font-bold text-right">Charge</th>
                      <th className="py-1 pr-2 font-bold text-right">COD fee</th>
                      <th className="py-1 pr-2 font-bold text-right">Return</th>
                      <th className="py-1 font-bold text-right">Payout</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.matches.slice(0, 6).map((m) => (
                      <tr key={m.orderDocId} className="border-t border-gray-100">
                        <td className="py-1 pr-2 font-bold text-gray-800">{m.orderLabel}</td>
                        <td className="py-1 pr-2">{m.account.parcelStatus || '—'}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">{m.account.collected ?? '—'}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">{m.account.charge ?? '—'}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">{m.account.codFee ?? '—'}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">{m.account.returnCharge ?? '—'}</td>
                        <td className="py-1 text-right tabular-nums">{m.account.payout ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <button
              type="button"
              onClick={applyImport}
              disabled={!canApply || applying}
              className="mt-3 h-10 px-4 rounded-xl bg-[#4f46e5] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50"
            >
              {applying ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} Apply to {plan.matches.length} orders
            </button>
          </div>
        )}
      </section>

      {/* Orders */}
      <section className="bg-white border border-gray-100 rounded-2xl p-3.5 md:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-gray-900">
            Orders <span className="text-gray-400 font-bold">({shown.length})</span>
          </h3>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar max-w-full">
            {FILTERS.map((f) => {
              const count = f.key === 'alerts' ? s.alerts : undefined;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => { setFilter(f.key); setShowRows(50); }}
                  className={`shrink-0 h-8 px-2.5 rounded-lg text-[11.5px] font-bold ${filter === f.key ? 'bg-[#4f46e5]/10 text-[#4f46e5]' : 'text-gray-600 hover:bg-gray-50'}`}
                >
                  {f.label}
                  {count ? <span className="ml-1 text-red-600">{count}</span> : null}
                </button>
              );
            })}
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[880px] text-[12px]">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100">
                <th className="py-2 pr-2 font-bold">Date</th>
                <th className="py-2 pr-2 font-bold">Order</th>
                <th className="py-2 pr-2 font-bold">Parcel</th>
                <th className="py-2 pr-2 font-bold text-right">Sale</th>
                <th className="py-2 pr-2 font-bold text-right">Customer delivery</th>
                <th className="py-2 pr-2 font-bold text-right">Courier cost</th>
                <th className="py-2 pr-2 font-bold text-right">Delivery P/L</th>
                <th className="py-2 pr-2 font-bold text-right">Buying cost</th>
                <th className="py-2 pr-2 font-bold text-right">Net</th>
                <th className="py-2 font-bold">Payout</th>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, showRows).map((r) => {
                const alert = r.flags.loss || r.flags.deliveryLoss || r.flags.codMismatch || r.flags.payoutMismatch;
                return (
                  <tr key={r.id} className={`border-b border-gray-50 align-top ${alert ? 'bg-red-50/60' : ''}`}>
                    <td className="py-2 pr-2 whitespace-nowrap text-gray-600">{r.date ? r.date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '—'}</td>
                    <td className="py-2 pr-2">
                      <p className="font-bold text-gray-900">{r.orderId}</p>
                      <p className="text-[11px] text-gray-500 truncate max-w-[9rem]">{r.customer}</p>
                    </td>
                    <td className="py-2 pr-2">
                      <p className={`font-bold ${r.outcome === 'returned' ? 'text-red-600' : r.outcome === 'partial' ? 'text-gray-800' : 'text-emerald-700'}`}>
                        {r.outcome === 'delivered' ? 'Delivered' : r.outcome === 'partial' ? 'Partial' : 'Returned'}
                      </p>
                      <p className="text-[11px] text-gray-500">{r.courier || '—'}</p>
                    </td>
                    <td className="py-2 pr-2 text-right tabular-nums">{r.outcome === 'returned' ? '—' : money(r.outcome === 'delivered' ? r.productRevenue : Math.max(0, r.income - r.customerDelivery))}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{money(r.customerDelivery)}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">
                      {money(r.courierCost)}
                      {!r.courierKnown && <p className="text-[10px] text-gray-400">estimate</p>}
                    </td>
                    <td className={`py-2 pr-2 text-right tabular-nums font-bold ${r.deliveryPL < 0 ? 'text-red-600' : r.deliveryPL > 0 ? 'text-emerald-600' : 'text-gray-500'}`}>
                      {r.outcome === 'delivered' ? money(r.deliveryPL) : '—'}
                    </td>
                    <td className="py-2 pr-2 text-right tabular-nums">{r.productCost ? money(r.productCost) : r.outcome === 'returned' ? '—' : <span className="text-red-600">not set</span>}</td>
                    <td className={`py-2 pr-2 text-right tabular-nums font-extrabold ${r.net < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{money(r.net)}</td>
                    <td className="py-2 text-[11px]">
                      {r.paid ? (
                        <span className="font-bold text-emerald-700">Paid{r.paymentId ? ` · ${r.paymentId}` : ''}</span>
                      ) : (
                        <span className="text-gray-500">{r.expectedPayout !== null ? `Due ${money(r.expectedPayout)}` : 'Waiting'}</span>
                      )}
                      {r.flags.codMismatch && <p className="font-bold text-red-600">Collected {money(r.collected || 0)} ≠ COD {money(r.expectedCod)}</p>}
                      {r.flags.payoutMismatch && <p className="font-bold text-red-600">Payout ≠ expected {money(r.expectedPayout || 0)}</p>}
                    </td>
                  </tr>
                );
              })}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-gray-500">No orders here for this period.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {shown.length > showRows && (
          <button type="button" onClick={() => setShowRows((n) => n + 100)} className="mt-3 h-9 px-3 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50">
            Show more ({shown.length - showRows})
          </button>
        )}
      </section>

      {/* P&L by day / month */}
      <section className="bg-white border border-gray-100 rounded-2xl p-3.5 md:p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-gray-900">P&L by {groupBy === 'day' ? 'day' : 'month'}</h3>
          <div className="flex gap-1">
            {(['day', 'month'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroupBy(g)}
                className={`h-8 px-3 rounded-lg text-[11.5px] font-bold ${groupBy === g ? 'bg-[#4f46e5]/10 text-[#4f46e5]' : 'text-gray-600 hover:bg-gray-50'}`}
              >
                {g === 'day' ? 'Daily' : 'Monthly'}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-[12px]">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100">
                <th className="py-2 pr-2 font-bold">{groupBy === 'day' ? 'Day' : 'Month'}</th>
                <th className="py-2 pr-2 font-bold text-right">Orders</th>
                <th className="py-2 pr-2 font-bold text-right">Sales</th>
                <th className="py-2 pr-2 font-bold text-right">Buying cost</th>
                <th className="py-2 pr-2 font-bold text-right">Delivery P/L</th>
                <th className="py-2 pr-2 font-bold text-right">Return loss</th>
                <th className="py-2 font-bold text-right">Net profit</th>
              </tr>
            </thead>
            <tbody>
              {periods.map((p) => (
                <tr key={p.key} className="border-b border-gray-50">
                  <td className="py-2 pr-2 font-bold text-gray-800 whitespace-nowrap">{p.key === 'no-date' ? 'No date' : p.key}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">{p.summary.orders}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">{money(p.summary.sales)}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">{money(p.summary.productCost)}</td>
                  <td className={`py-2 pr-2 text-right tabular-nums ${p.summary.deliveryPL < 0 ? 'text-red-600' : 'text-gray-800'}`}>{money(p.summary.deliveryPL)}</td>
                  <td className={`py-2 pr-2 text-right tabular-nums ${p.summary.returnLoss > 0 ? 'text-red-600' : 'text-gray-800'}`}>{money(-p.summary.returnLoss)}</td>
                  <td className={`py-2 text-right tabular-nums font-extrabold ${p.summary.net < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{money(p.summary.net)}</td>
                </tr>
              ))}
              {periods.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-gray-500">Nothing to show for this period.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Payouts list */}
      {payouts.length > 0 && (
        <section className="bg-white border border-gray-100 rounded-2xl p-3.5 md:p-4">
          <h3 className="text-sm font-extrabold text-gray-900">Steadfast payouts</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-[12px]">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-100">
                  <th className="py-2 pr-2 font-bold">Payment</th>
                  <th className="py-2 pr-2 font-bold">Date</th>
                  <th className="py-2 pr-2 font-bold">Method</th>
                  <th className="py-2 pr-2 font-bold text-right">Parcels</th>
                  <th className="py-2 pr-2 font-bold text-right">Charges</th>
                  <th className="py-2 font-bold text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {payouts.slice(0, 30).map((p) => (
                  <tr key={p.paymentId} className="border-b border-gray-50">
                    <td className="py-2 pr-2 font-bold text-gray-800">{p.paymentId}</td>
                    <td className="py-2 pr-2 whitespace-nowrap">{String(p.paidAt || p.createdAt || '').slice(0, 10) || '—'}</td>
                    <td className="py-2 pr-2">{p.method || '—'}{p.status ? <span className="text-gray-500"> · {p.status}</span> : null}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">
                      {p.parcelCount ?? '—'}
                      {p.parcelCount > 0 && p.parcelsMatched < p.parcelCount ? <span className="text-red-600"> ({p.parcelCount - p.parcelsMatched} not found)</span> : null}
                    </td>
                    <td className="py-2 pr-2 text-right tabular-nums">{money(Number(p.charges) || 0)}</td>
                    <td className="py-2 text-right tabular-nums font-bold">{money(Number(p.amount) || 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
