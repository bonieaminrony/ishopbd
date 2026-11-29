import React, { useMemo, useState } from 'react';
import { ChevronDown, Plus, Search, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { addDoc, collection, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { buildProductLedger, COST_CATEGORIES, COST_CATEGORY_LABEL, CostCategory, SaleRow } from '../../utils/productCosts';

// Per-product accounting inside Accounts: write down what was spent on a product
// (boosting, packaging ...) and see each product's real profit after those costs.

const tk = (n: number) => `${n < 0 ? '-' : ''}৳${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;
const todayKey = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const field = 'w-full h-10 px-3 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-gray-300';

interface Props {
  rows: SaleRow[];
  /** expenses of the chosen period */
  expenses: any[];
  products: any[];
  periodLabel: string;
}

export default function ProductCostsPanel({ rows, expenses, products, periodLabel }: Props) {
  const [productId, setProductId] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [category, setCategory] = useState<CostCategory>('boost');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayKey());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [listSearch, setListSearch] = useState('');

  const ledger = useMemo(() => buildProductLedger(rows, expenses, products), [rows, expenses, products]);
  const shown = ledger.filter((l) => !listSearch.trim() || l.name.toLowerCase().includes(listSearch.trim().toLowerCase()));
  const totals = ledger.reduce(
    (t, l) => ({ revenue: t.revenue + l.revenue, gross: t.gross + l.grossProfit, boost: t.boost + l.boost, other: t.other + l.otherCosts, net: t.net + l.netProfit }),
    { revenue: 0, gross: 0, boost: 0, other: 0, net: 0 },
  );

  const productOptions = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return [...products]
      .filter((p: any) => !q || String(p.name || '').toLowerCase().includes(q))
      .sort((a: any, b: any) => String(a.name).localeCompare(String(b.name)))
      .slice(0, 200);
  }, [products, productSearch]);
  const selectedProduct = products.find((p: any) => String(p.id) === productId);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!selectedProduct || !(amt > 0) || !date) return;
    setSaving(true);
    try {
      const label = COST_CATEGORY_LABEL[category];
      await addDoc(collection(db, 'expenses'), {
        description: `${label} · ${selectedProduct.name}${note.trim() ? ` – ${note.trim()}` : ''}`,
        amount: amt,
        date,
        productId: String(selectedProduct.id),
        productName: selectedProduct.name,
        category,
        note: note.trim(),
        createdAt: serverTimestamp(),
      });
      toast.success(`${label}: ${tk(amt)} লেখা হয়েছে`);
      setAmount('');
      setNote('');
    } catch (err: any) {
      toast.error('খরচ সেভ হয়নি: ' + (err?.message || ''));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (exp: any) => {
    if (!exp?.id || !window.confirm(`${tk(Number(exp.amount) || 0)} খরচটা মুছে ফেলবেন?`)) return;
    try {
      await deleteDoc(doc(db, 'expenses', exp.id));
      toast.success('খরচ মুছে ফেলা হয়েছে');
    } catch (err: any) {
      toast.error('মোছা যায়নি: ' + (err?.message || ''));
    }
  };

  return (
    <div className="grid grid-cols-1 2xl:grid-cols-[360px_1fr] gap-5 items-start">
      {/* Add a cost */}
      <form onSubmit={save} className="bg-white border border-gray-200 rounded-2xl p-4 md:p-5 space-y-3 min-w-0 2xl:sticky 2xl:top-0">
        <div>
          <h3 className="text-base font-extrabold text-gray-900">প্রোডাক্টের খরচ লিখুন</h3>
          <p className="text-xs text-gray-500 mt-0.5">বুস্টিং বা অন্য যেকোনো খরচ যে প্রোডাক্টের জন্য করেছেন</p>
        </div>

        <div>
          <label htmlFor="pc-search" className="text-[11px] font-bold text-gray-500 mb-1.5 block">
            প্রোডাক্ট
          </label>
          <div className="relative mb-1.5">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              id="pc-search"
              type="search"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="নাম লিখে খুঁজুন"
              className={`${field} pl-8`}
            />
          </div>
          <select aria-label="প্রোডাক্ট বাছুন" required value={productId} onChange={(e) => setProductId(e.target.value)} className={field}>
            <option value="">প্রোডাক্ট বাছুন ({productOptions.length})</option>
            {productOptions.map((p: any) => (
              <option key={p.id} value={String(p.id)}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <p className="text-[11px] font-bold text-gray-500 mb-1.5">খরচের ধরন</p>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="খরচের ধরন">
            {COST_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={category === c.id}
                onClick={() => setCategory(c.id)}
                className={`h-9 px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                  category === c.id ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="pc-amount" className="text-[11px] font-bold text-gray-500 mb-1.5 block">
              টাকা
            </label>
            <input id="pc-amount" type="number" inputMode="numeric" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className={field} />
          </div>
          <div>
            <label htmlFor="pc-date" className="text-[11px] font-bold text-gray-500 mb-1.5 block">
              তারিখ
            </label>
            <input id="pc-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={field} />
          </div>
        </div>

        <div>
          <label htmlFor="pc-note" className="text-[11px] font-bold text-gray-500 mb-1.5 block">
            নোট (ঐচ্ছিক)
          </label>
          <input id="pc-note" type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="যেমন: ফেসবুক ৩ দিনের বুস্ট" className={field} />
        </div>

        <button
          type="submit"
          disabled={saving || !selectedProduct || !(Number(amount) > 0)}
          className="w-full h-11 rounded-xl bg-primary text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          <Plus size={16} /> {saving ? 'সেভ হচ্ছে…' : 'খরচ যোগ করুন'}
        </button>
      </form>

      {/* Each product's profit after its own costs */}
      <div className="space-y-3 min-w-0">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {[
            ['বিক্রি', totals.revenue],
            ['কেনা দাম বাদে লাভ', totals.gross],
            ['প্রোডাক্টের খরচ', totals.boost + totals.other],
            ['আসল লাভ', totals.net],
          ].map(([label, v]) => (
            <div key={String(label)} className="bg-white border border-gray-200 rounded-xl px-3 py-2.5">
              <div className="text-[11px] font-bold text-gray-500">{label}</div>
              <div className={`text-lg font-extrabold price-num ${(v as number) < 0 ? 'text-red-500' : 'text-gray-900'}`}>{tk(v as number)}</div>
            </div>
          ))}
        </div>

        <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
          <div className="p-3 md:p-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-gray-900">প্রোডাক্ট অনুযায়ী হিসাব</h3>
              <p className="text-[11px] text-gray-500">{periodLabel} · শুধু ডেলিভারি হওয়া অর্ডার ধরা হয়েছে</p>
            </div>
            <div className="relative sm:w-56">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input type="search" aria-label="তালিকায় খুঁজুন" value={listSearch} onChange={(e) => setListSearch(e.target.value)} placeholder="প্রোডাক্ট খুঁজুন" className={`${field} pl-8 h-9`} />
            </div>
          </div>

          {shown.length === 0 ? (
            <p className="p-8 text-center text-sm text-gray-500">এই সময়ে কোনো বিক্রি বা খরচ নেই।</p>
          ) : (
            <ul className="divide-y divide-gray-200">
              {/* header for computers */}
              <li className="hidden md:grid grid-cols-[1fr_70px_110px_110px_100px_100px_110px_28px] gap-2 px-4 py-2 text-[11px] font-bold text-gray-500">
                <span>প্রোডাক্ট</span>
                <span className="text-right">বিক্রি</span>
                <span className="text-right">বিক্রির টাকা</span>
                <span className="text-right">কেনা দাম বাদে</span>
                <span className="text-right">বুস্টিং</span>
                <span className="text-right">অন্য খরচ</span>
                <span className="text-right">আসল লাভ</span>
                <span />
              </li>
              {shown.map((l) => {
                const open = openKey === l.key;
                return (
                  <li key={l.key}>
                    <button
                      type="button"
                      onClick={() => setOpenKey(open ? null : l.key)}
                      aria-expanded={open}
                      className="w-full text-left px-3 md:px-4 py-3 hover:bg-gray-50 cursor-pointer md:grid md:grid-cols-[1fr_70px_110px_110px_100px_100px_110px_28px] md:gap-2 md:items-center"
                    >
                      <div className="flex items-start justify-between gap-2 md:block min-w-0">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-gray-900 truncate">{l.name}</p>
                          {l.roas !== null && (
                            <p className="text-[11px] text-gray-500">বুস্টের ১ টাকায় বিক্রি ৳{l.roas.toFixed(1)}</p>
                          )}
                        </div>
                        <span className={`md:hidden text-base font-extrabold price-num shrink-0 ${l.netProfit < 0 ? 'text-red-500' : 'text-gray-900'}`}>{tk(l.netProfit)}</span>
                      </div>
                      {/* phone: compact line */}
                      <p className="md:hidden text-[11px] text-gray-500 mt-1">
                        {l.qty} পিস · বিক্রি {tk(l.revenue)} · বুস্ট {tk(l.boost)} · অন্য {tk(l.otherCosts)}
                      </p>
                      <span className="hidden md:block text-right text-sm price-num">{l.qty}</span>
                      <span className="hidden md:block text-right text-sm price-num">{tk(l.revenue)}</span>
                      <span className="hidden md:block text-right text-sm price-num">{tk(l.grossProfit)}</span>
                      <span className="hidden md:block text-right text-sm price-num">{l.boost ? tk(l.boost) : '—'}</span>
                      <span className="hidden md:block text-right text-sm price-num">{l.otherCosts ? tk(l.otherCosts) : '—'}</span>
                      <span className={`hidden md:block text-right text-sm font-extrabold price-num ${l.netProfit < 0 ? 'text-red-500' : 'text-gray-900'}`}>{tk(l.netProfit)}</span>
                      <ChevronDown size={15} className={`hidden md:block text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                    {open && (
                      <div className="px-3 md:px-4 pb-3 space-y-2">
                        <div className="text-[11px] text-gray-500 flex flex-wrap gap-x-3">
                          <span>কেনা দাম {tk(l.buyCost)}</span>
                          {Object.entries(l.byCategory).map(([c, v]) => (
                            <span key={c}>
                              {COST_CATEGORY_LABEL[c] || c} {tk(Number(v))}
                            </span>
                          ))}
                        </div>
                        {l.expenses.length === 0 ? (
                          <p className="text-xs text-gray-500">এই সময়ে এই প্রোডাক্টে আলাদা কোনো খরচ লেখা নেই।</p>
                        ) : (
                          <ul className="space-y-1">
                            {[...l.expenses]
                              .sort((a, b) => String(b.date).localeCompare(String(a.date)))
                              .map((e) => (
                                <li key={e.id} className="flex items-center gap-2 rounded-lg border border-gray-200 px-2.5 py-1.5">
                                  <span className="text-[11px] text-gray-500 w-20 shrink-0">{e.date}</span>
                                  <span className="text-xs text-gray-800 flex-1 min-w-0 truncate">
                                    {COST_CATEGORY_LABEL[e.category] || 'খরচ'}
                                    {e.note ? ` · ${e.note}` : ''}
                                  </span>
                                  <span className="text-xs font-bold text-gray-900 price-num">{tk(Number(e.amount) || 0)}</span>
                                  <button type="button" onClick={() => remove(e)} aria-label="খরচ মুছুন" className="w-7 h-7 rounded-md text-gray-400 hover:text-red-500 flex items-center justify-center cursor-pointer">
                                    <Trash2 size={13} />
                                  </button>
                                </li>
                              ))}
                          </ul>
                        )}
                        {l.productId && (
                          <button
                            type="button"
                            onClick={() => {
                              setProductId(l.productId!);
                              setProductSearch('');
                              window.scrollTo?.({ top: 0, behavior: 'smooth' });
                            }}
                            className="text-[11px] font-bold text-gray-700 underline cursor-pointer"
                          >
                            এই প্রোডাক্টে খরচ যোগ করুন
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
