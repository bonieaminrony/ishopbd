import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Pencil, Plus, Power, Search, Ticket, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { doc, setDoc } from 'firebase/firestore';
import { useAdminCoupons } from '../../utils/adminCoupons';
import { db } from '../../lib/firebase';
import { cleanCouponCode, Coupon, CouponDeliveryType, CouponDiscountType, couponLabel, deliveryTypeOf, discountTypeOf, isCouponLive } from '../../utils/coupons';

// Coupons: a code that gives one product, several, or all of them a discount (percent or taka)
// and/or a delivery offer (free delivery or a set delivery charge).
// Saved in admin_config/coupons, which only admins can read: customers cannot list the codes.
// The shop asks the server about one code at a time (api/check-coupon.php).
// Older versions kept them in config/siteConfig.coupons (public): moved over once, then cleared there.

interface Props {
  /** coupons still in the old public place, moved to the private one on first open */
  legacyCoupons?: Coupon[];
  products: any[];
  orderHistory: any[];
}

const field = 'w-full h-10 px-3 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-gray-300';
const chip = (on: boolean) =>
  `h-9 px-3 rounded-lg text-xs font-bold border cursor-pointer ${on ? 'bg-primary text-white border-transparent ring-2 ring-gray-400' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}`;

const newId = () => `cp_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const randomCode = () => `ISHOP${Math.floor(10 + Math.random() * 90)}`;

async function saveCoupons(list: Coupon[]) {
  await setDoc(doc(db, 'admin_config', 'coupons'), { list, updatedAt: new Date().toISOString() }, { merge: true });
}


function statusOf(c: Coupon): { label: string; tone: string } {
  if (!c.active) return { label: 'বন্ধ', tone: 'tone-neutral' };
  if (!isCouponLive(c)) return { label: 'মেয়াদ শেষ', tone: 'tone-returned' };
  return { label: 'চালু', tone: 'tone-confirmed' };
}

function CouponForm({
  initial,
  products,
  existingCodes,
  onCancel,
  onSave,
}: {
  initial: Coupon;
  products: any[];
  existingCodes: string[];
  onCancel: () => void;
  onSave: (c: Coupon) => Promise<void>;
}) {
  const [code, setCode] = useState(initial.code);
  const [discountType, setDiscountType] = useState<CouponDiscountType>(discountTypeOf(initial));
  const [percent, setPercent] = useState(String(initial.percent || ''));
  const [amount, setAmount] = useState(String(initial.amount || ''));
  const [delivery, setDelivery] = useState<CouponDeliveryType>(deliveryTypeOf(initial));
  const [deliveryCharge, setDeliveryCharge] = useState(initial.deliveryCharge != null ? String(initial.deliveryCharge) : '');
  const [allProducts, setAllProducts] = useState(!initial.productIds?.length && Boolean(initial.code));
  const [picked, setPicked] = useState<string[]>((initial.productIds || []).map(String));
  const [expiresOn, setExpiresOn] = useState(initial.expiresOn || '');
  const [note, setNote] = useState(initial.note || '');
  const [active, setActive] = useState(initial.active);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p: any) => !p.deleted)
      .filter((p: any) => !q || String(p.name || '').toLowerCase().includes(q) || String(p.productCode || p.sku || '').toLowerCase().includes(q))
      .slice(0, 200);
  }, [products, search]);

  const clean = cleanCouponCode(code);
  const pct = Number(percent);
  const errors: string[] = [];
  if (clean.length < 3) errors.push('কোড কমপক্ষে ৩ অক্ষরের দিন');
  else if (existingCodes.includes(clean)) errors.push('এই কোড আগেই আছে');
  const amt = Number(amount);
  const dCharge = Number(deliveryCharge);
  if (discountType === 'percent' && !(pct >= 1 && pct <= 90)) errors.push('ছাড় ১% থেকে ৯০% এর মধ্যে দিন');
  if (discountType === 'fixed' && !(amt >= 1)) errors.push('ছাড়ের টাকা লিখুন (কমপক্ষে ৳১)');
  if (delivery === 'custom' && (deliveryCharge.trim() === '' || !(dCharge >= 0))) errors.push('ডেলিভারি চার্জ কত টাকা হবে লিখুন');
  if (discountType === 'none' && delivery === 'normal') errors.push('ছাড় বা ডেলিভারি অফার, অন্তত একটা দিন');
  if (!allProducts && picked.length === 0) errors.push('অন্তত একটি প্রোডাক্ট বাছুন');

  const toggle = (id: string) => setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (errors.length) return;
        setSaving(true);
        try {
          await onSave({
            ...initial,
            code: clean,
            discountType,
            percent: discountType === 'percent' ? Math.round(pct * 10) / 10 : 0,
            amount: discountType === 'fixed' ? Math.floor(amt) : 0,
            delivery,
            deliveryCharge: delivery === 'custom' ? Math.floor(dCharge) : 0,
            productIds: allProducts ? [] : picked,
            expiresOn: expiresOn || null,
            note: note.trim(),
            active,
            updatedAt: new Date().toISOString(),
          });
        } finally {
          setSaving(false);
        }
      }}
      className="bg-white border border-gray-200 rounded-2xl p-4 md:p-5 space-y-4"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-base font-extrabold text-gray-900">{initial.code ? 'কুপন এডিট' : 'নতুন কুপন'}</h3>
        <button type="button" onClick={onCancel} aria-label="বন্ধ করুন" className="w-8 h-8 rounded-lg bg-gray-100 text-gray-600 flex items-center justify-center cursor-pointer">
          <X size={16} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label htmlFor="cp-code" className="text-[11px] font-bold text-gray-500 mb-1.5 block">
            কুপন কোড
          </label>
          <div className="flex gap-2">
            <input
              id="cp-code"
              value={code}
              onChange={(e) => setCode(cleanCouponCode(e.target.value))}
              placeholder="যেমন KOTI10"
              className={`${field} font-extrabold tracking-wider uppercase`}
            />
            <button type="button" onClick={() => setCode(randomCode())} className="h-10 px-3 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-700 shrink-0 cursor-pointer">
              বানিয়ে দিন
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <fieldset className="border border-gray-200 rounded-xl p-3 space-y-2.5">
          <legend className="text-[11px] font-bold text-gray-500 px-1">ছাড়</legend>
          <div className="flex gap-1.5 flex-wrap" role="radiogroup" aria-label="ছাড়ের ধরন">
            {([
              ['percent', 'শতাংশ (%)'],
              ['fixed', 'নির্দিষ্ট টাকা (৳)'],
              ['none', 'ছাড় নেই'],
            ] as [CouponDiscountType, string][]).map(([v, label]) => (
              <button key={v} type="button" role="radio" aria-checked={discountType === v} onClick={() => setDiscountType(v)} className={chip(discountType === v)}>
                {label}
              </button>
            ))}
          </div>
          {discountType === 'percent' && (
            <div className="flex gap-2 items-center">
              <div className="w-20 shrink-0">
                <input id="cp-pct" aria-label="ছাড় (%)" type="number" inputMode="decimal" min={1} max={90} value={percent} onChange={(e) => setPercent(e.target.value)} placeholder="10" className={field} />
              </div>
              <div className="flex gap-1.5 flex-wrap">
                {[5, 10, 15, 20].map((n) => (
                  <button key={n} type="button" onClick={() => setPercent(String(n))} className={chip(pct === n)}>
                    {n}%
                  </button>
                ))}
              </div>
            </div>
          )}
          {discountType === 'fixed' && (
            <div>
              <div className="flex gap-2 items-center">
                <div className="w-28 shrink-0">
                  <input id="cp-amt" aria-label="ছাড়ের টাকা" type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="100" className={field} />
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {[50, 100, 200].map((n) => (
                    <button key={n} type="button" onClick={() => setAmount(String(n))} className={chip(amt === n)}>
                      ৳{n}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-[11px] text-gray-500 mt-1.5">পুরো অর্ডারে একবার এই টাকা কমবে (বাছাই করা প্রোডাক্টের দামের বেশি নয়)</p>
            </div>
          )}
          {discountType === 'none' && <p className="text-[11px] text-gray-500">প্রোডাক্টের দামে কোনো ছাড় নেই, শুধু ডেলিভারি অফার</p>}
        </fieldset>

        <fieldset className="border border-gray-200 rounded-xl p-3 space-y-2.5">
          <legend className="text-[11px] font-bold text-gray-500 px-1">ডেলিভারি চার্জ</legend>
          <div className="flex gap-1.5 flex-wrap" role="radiogroup" aria-label="ডেলিভারি চার্জ">
            {([
              ['normal', 'স্বাভাবিক'],
              ['free', 'ফ্রি ডেলিভারি'],
              ['custom', 'নিজের মতো চার্জ'],
            ] as [CouponDeliveryType, string][]).map(([v, label]) => (
              <button key={v} type="button" role="radio" aria-checked={delivery === v} onClick={() => setDelivery(v)} className={chip(delivery === v)}>
                {label}
              </button>
            ))}
          </div>
          {delivery === 'custom' && (
            <div>
              <div className="flex gap-2 items-center">
                <div className="w-28 shrink-0">
                  <input id="cp-dc" aria-label="ডেলিভারি চার্জ (৳)" type="number" inputMode="numeric" min={0} value={deliveryCharge} onChange={(e) => setDeliveryCharge(e.target.value)} placeholder="50" className={field} />
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {[30, 50, 60].map((n) => (
                    <button key={n} type="button" onClick={() => setDeliveryCharge(String(n))} className={chip(deliveryCharge !== '' && dCharge === n)}>
                      ৳{n}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-[11px] text-gray-500 mt-1.5">ঢাকার ভেতরে-বাইরে সব জায়গায় এই চার্জ। স্বাভাবিক চার্জ এর চেয়ে কম হলে কম টাই থাকবে।</p>
            </div>
          )}
          {delivery === 'normal' && <p className="text-[11px] text-gray-500">যেমন আছে তেমন ডেলিভারি চার্জ লাগবে</p>}
          {delivery === 'free' && <p className="text-[11px] text-gray-500">এই কুপনে ডেলিভারি চার্জ লাগবে না</p>}
        </fieldset>
      </div>

      <div>
        <p className="text-[11px] font-bold text-gray-500 mb-1.5">কোন প্রোডাক্টে</p>
        <div className="flex gap-1.5 mb-2" role="radiogroup" aria-label="কোন প্রোডাক্টে">
          <button type="button" role="radio" aria-checked={!allProducts} onClick={() => setAllProducts(false)} className={chip(!allProducts)}>
            নির্দিষ্ট প্রোডাক্ট {picked.length ? `(${picked.length})` : ''}
          </button>
          <button type="button" role="radio" aria-checked={allProducts} onClick={() => setAllProducts(true)} className={chip(allProducts)}>
            সব প্রোডাক্ট
          </button>
        </div>
        {!allProducts && (
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <div className="p-2 border-b border-gray-200 flex items-center gap-2">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input type="search" aria-label="প্রোডাক্ট খুঁজুন" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="নাম বা কোড দিয়ে খুঁজুন" className={`${field} pl-8 h-9`} />
              </div>
              {picked.length > 0 && (
                <button type="button" onClick={() => setPicked([])} className="text-[11px] font-bold text-gray-500 underline shrink-0 cursor-pointer">
                  সব বাদ
                </button>
              )}
            </div>
            <ul className="max-h-72 overflow-y-auto divide-y divide-gray-100">
              {list.map((p: any) => {
                const on = picked.includes(String(p.id));
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => toggle(String(p.id))}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-left cursor-pointer ${on ? 'bg-gray-50' : 'hover:bg-gray-50'}`}
                    >
                      <span className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${on ? 'bg-gray-900 border-gray-900 text-white' : 'border-gray-300'}`}>
                        {on && <Check size={12} />}
                      </span>
                      <img src={p.image || '/logo.png'} alt="" loading="lazy" className="w-9 h-9 rounded-lg object-cover bg-gray-100 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-gray-900 truncate">{p.name}</span>
                        <span className="block text-[11px] text-gray-500">৳{Number(p.price) || 0}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
              {list.length === 0 && <li className="p-4 text-center text-xs text-gray-500">কোনো প্রোডাক্ট পাওয়া যায়নি</li>}
            </ul>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label htmlFor="cp-exp" className="text-[11px] font-bold text-gray-500 mb-1.5 block">
            শেষ তারিখ (ঐচ্ছিক)
          </label>
          <input id="cp-exp" type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} className={field} />
        </div>
        <div>
          <label htmlFor="cp-note" className="text-[11px] font-bold text-gray-500 mb-1.5 block">
            নোট (ঐচ্ছিক, শুধু আপনার জন্য)
          </label>
          <input id="cp-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="যেমন: ঈদ অফার, ফেসবুক পোস্টে দেওয়া" className={field} />
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm font-bold text-gray-800 cursor-pointer w-fit">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="w-4 h-4" />
        চালু রাখুন (বন্ধ থাকলে কাস্টমার কোডটি ব্যবহার করতে পারবেন না)
      </label>

      {errors.length > 0 && <p className="text-xs font-bold text-red-500">{errors[0]}</p>}

      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="h-11 px-5 rounded-xl bg-gray-100 text-gray-700 text-sm font-bold cursor-pointer">
          বাতিল
        </button>
        <button type="submit" disabled={saving || errors.length > 0} className="flex-1 h-11 rounded-xl bg-primary text-white text-sm font-bold disabled:opacity-50 cursor-pointer">
          {saving ? 'সেভ হচ্ছে…' : 'কুপন সেভ করুন'}
        </button>
      </div>
    </form>
  );
}

export default function AdminCouponsTab({ legacyCoupons = [], products, orderHistory }: Props) {
  const [editing, setEditing] = useState<Coupon | null>(null);
  const privateList = useAdminCoupons(true);
  const legacy = Array.isArray(legacyCoupons) ? legacyCoupons : [];
  // Until the private list has loaded, show what the old public place holds
  const list = privateList ?? legacy;

  // One-time move: coupons in the public settings go to the private list, then are removed there
  useEffect(() => {
    if (privateList === null || legacy.length === 0) return;
    (async () => {
      try {
        if (privateList.length === 0) await saveCoupons(legacy);
        await setDoc(doc(db, 'config', 'siteConfig'), { coupons: [] }, { merge: true });
      } catch {}
    })();
  }, [privateList, legacy.length]);
  const productName = (id: string) => products.find((p: any) => String(p.id) === String(id))?.name || 'মুছে ফেলা প্রোডাক্ট';
  const usedCount = (code: string) => (orderHistory || []).filter((o: any) => !o.deleted && cleanCouponCode(o.couponCode || '') === code).length;

  const persist = async (next: Coupon[], message: string) => {
    try {
      await saveCoupons(next);
      toast.success(message);
    } catch (err: any) {
      toast.error('সেভ করা যায়নি: ' + (err?.message || ''));
      throw err;
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8">
      <div className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <h3 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
              <Ticket size={22} /> Coupons
            </h3>
            <p className="text-sm text-gray-500 mt-1">কোড দিলে কাস্টমার বাছাই করা প্রোডাক্টে ছাড় বা ডেলিভারি অফার পাবেন</p>
          </div>
          {!editing && (
            <button
              type="button"
              onClick={() => setEditing({ id: newId(), code: '', percent: 10, productIds: [], active: true, createdAt: new Date().toISOString() })}
              className="h-11 px-5 rounded-xl bg-primary text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus size={16} /> নতুন কুপন
            </button>
          )}
        </div>

        {editing && (
          <CouponForm
            initial={editing}
            products={products}
            existingCodes={list.filter((c) => c.id !== editing.id).map((c) => cleanCouponCode(c.code))}
            onCancel={() => setEditing(null)}
            onSave={async (c) => {
              const exists = list.some((x) => x.id === c.id);
              const next = exists ? list.map((x) => (x.id === c.id ? c : x)) : [c, ...list];
              await persist(next, exists ? 'কুপন আপডেট হয়েছে' : `কুপন ${c.code} তৈরি হয়েছে`);
              setEditing(null);
            }}
          />
        )}

        {list.length === 0 && !editing ? (
          <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center">
            <Ticket className="mx-auto text-gray-300" size={32} />
            <p className="text-sm font-bold text-gray-700 mt-2">এখনো কোনো কুপন নেই</p>
            <p className="text-xs text-gray-500 mt-1">"নতুন কুপন" চেপে কোড, ছাড় আর প্রোডাক্ট বাছাই করুন।</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {list.map((c) => {
              const st = statusOf(c);
              const used = usedCount(cleanCouponCode(c.code));
              return (
                <div key={c.id} className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-lg font-black tracking-wider text-gray-900">{c.code}</span>
                        <button
                          type="button"
                          onClick={() => navigator.clipboard?.writeText(c.code).then(() => toast.success('কোড কপি হয়েছে'))}
                          aria-label="কোড কপি করুন"
                          className="w-7 h-7 rounded-md bg-gray-100 text-gray-600 flex items-center justify-center cursor-pointer"
                        >
                          <Copy size={13} />
                        </button>
                        <span className={`${st.tone} tone-chip px-2 py-0.5 text-[11px] font-bold`}>{st.label}</span>
                      </div>
                      {c.note && <p className="text-xs text-gray-500 mt-0.5">{c.note}</p>}
                    </div>
                    <div className="text-right shrink-0 max-w-[50%]">
                      <div className="text-base md:text-lg font-black text-gray-900 leading-tight">{couponLabel(c)}</div>
                    </div>
                  </div>

                  <div className="text-xs text-gray-700">
                    {c.productIds?.length ? (
                      <>
                        <span className="font-bold">{c.productIds.length}টি প্রোডাক্টে:</span>{' '}
                        {c.productIds.slice(0, 3).map(productName).join(', ')}
                        {c.productIds.length > 3 ? ` এবং আরো ${c.productIds.length - 3}টি` : ''}
                      </>
                    ) : (
                      <span className="font-bold">সব প্রোডাক্টে</span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-gray-500">
                    <span>ব্যবহার হয়েছে {used} বার</span>
                    {c.expiresOn && <span>শেষ তারিখ {c.expiresOn}</span>}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-gray-100">
                    <button type="button" onClick={() => setEditing(c)} className="h-9 px-3 rounded-lg bg-gray-100 text-gray-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                      <Pencil size={13} /> এডিট
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        persist(
                          list.map((x) => (x.id === c.id ? { ...x, active: !x.active, updatedAt: new Date().toISOString() } : x)),
                          c.active ? `${c.code} বন্ধ করা হয়েছে` : `${c.code} চালু করা হয়েছে`,
                        ).catch(() => {})
                      }
                      className="h-9 px-3 rounded-lg bg-gray-100 text-gray-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Power size={13} /> {c.active ? 'বন্ধ করুন' : 'চালু করুন'}
                    </button>
                    <span className="flex-1" />
                    <button
                      type="button"
                      onClick={() => {
                        if (!window.confirm(`${c.code} কুপনটি মুছে ফেলবেন? আগের অর্ডারের ছাড় যেমন আছে থাকবে।`)) return;
                        persist(list.filter((x) => x.id !== c.id), 'কুপন মুছে ফেলা হয়েছে').catch(() => {});
                      }}
                      className="h-9 px-3 rounded-lg bg-gray-100 text-red-500 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 size={13} /> মুছুন
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
