import React from 'react';
import { Search, X } from 'lucide-react';
import { partnerIdsOf } from '../../utils/freeDeliveryPartners';

interface Props {
  /** The product being edited (may be new, without an id). */
  product: any;
  products: any[];
  onChange: (patch: { freeDeliveryPartnerIds?: string[]; freeDeliveryPartnerEnabled?: boolean; _partnersEdited?: boolean }) => void;
}

/**
 * Product editor section "ফ্রি ডেলিভারি পার্টনার প্রোডাক্ট": pick partner products and switch the
 * offer on or off. A link set on the other product shows here too (links work both ways).
 */
export default function FreeDeliveryPartnersField({ product, products, onChange }: Props) {
  const selfId = product?.id ? String(product.id) : '';
  const own = partnerIdsOf(product);
  const reverse = product?._partnersEdited || !selfId
    ? []
    : (products || []).filter((p) => partnerIdsOf(p).includes(selfId)).map((p) => String(p.id));
  const selected = Array.from(new Set([...own, ...reverse])).filter((id) => id !== selfId);
  const enabled = product?.freeDeliveryPartnerEnabled === true;

  const [query, setQuery] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const boxRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const close = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const byId = new Map((products || []).map((p) => [String(p.id), p]));
  const q = query.trim().toLowerCase();
  const options = (products || [])
    .filter((p) => p && !p.deleted && String(p.id) !== selfId && !selected.includes(String(p.id)))
    .filter((p) => !q || `${p.name || ''} ${p.code || ''} ${p.category || ''} ${p.subcategory || ''}`.toLowerCase().includes(q))
    .slice(0, 30);

  const setList = (ids: string[]) => onChange({ freeDeliveryPartnerIds: ids, _partnersEdited: true });
  const add = (id: string) => {
    const next = [...selected, id];
    // Picking the first partner switches the offer on
    onChange({ freeDeliveryPartnerIds: next, _partnersEdited: true, ...(selected.length === 0 ? { freeDeliveryPartnerEnabled: true } : {}) });
    setQuery('');
    setOpen(false);
  };

  return (
    <div className="py-2.5 px-3 rounded-xl border border-gray-200 bg-gray-50/70 mt-1">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-bold text-gray-800">🚚 ফ্রি ডেলিভারি পার্টনার প্রোডাক্ট</p>
          <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">
            কাস্টমার এই প্রোডাক্টের সাথে পার্টনার প্রোডাক্টও নিলে ঢাকার ভেতরে ও বাইরে ডেলিভারি চার্জ ৳0।
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="ফ্রি ডেলিভারি অফার চালু/বন্ধ"
          onClick={() => onChange({ freeDeliveryPartnerEnabled: !enabled })}
          // Colours set directly: the admin day/night themes repaint the usual colour classes
          style={{ backgroundColor: enabled ? '#059669' : '#9ca3af' }}
          className="relative shrink-0 w-11 h-6 rounded-full transition-colors"
        >
          <span
            className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${enabled ? 'translate-x-5' : ''}`}
          />
        </button>
      </div>
      <p className={`text-[11px] font-semibold mt-1.5 ${enabled ? 'text-emerald-700' : 'text-gray-500'}`}>
        {enabled ? 'অফার চালু' : 'অফার বন্ধ'}
      </p>

      {selected.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1.5">
          {selected.map((id) => {
            const p = byId.get(id);
            return (
              <li key={id} className="flex items-center gap-2 min-w-0 rounded-lg bg-white border border-gray-200 px-2 py-1.5">
                {p?.image ? (
                  <img src={p.image} alt="" className="w-8 h-8 rounded object-cover shrink-0 border border-gray-100" />
                ) : (
                  <span className="w-8 h-8 rounded bg-gray-100 shrink-0" />
                )}
                <span className="flex-1 min-w-0 truncate text-[12px] font-semibold text-gray-800">{p?.name || id}</span>
                {p && <span className="text-[11px] text-gray-500 shrink-0">৳{p.price}</span>}
                <button
                  type="button"
                  onClick={() => setList(selected.filter((x) => x !== id))}
                  aria-label="বাদ দিন"
                  className="shrink-0 w-7 h-7 rounded-md flex items-center justify-center text-gray-400 hover:text-red-600 hover:bg-red-50"
                >
                  <X size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div ref={boxRef} className="relative mt-2">
        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="পার্টনার প্রোডাক্ট খুঁজুন ও বাছুন"
          className="w-full bg-white border border-gray-200 rounded-xl py-2 pl-8 pr-3 outline-none focus:ring-2 focus:ring-primary/30 text-xs font-semibold"
        />
        {open && (
          <ul className="absolute z-30 left-0 right-0 mt-1 max-h-60 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
            {options.length === 0 ? (
              <li className="px-3 py-2.5 text-[12px] text-gray-500">কোনো প্রোডাক্ট পাওয়া যায়নি</li>
            ) : (
              options.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => add(String(p.id))}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-gray-50"
                  >
                    {p.image ? (
                      <img src={p.image} alt="" className="w-7 h-7 rounded object-cover shrink-0 border border-gray-100" />
                    ) : (
                      <span className="w-7 h-7 rounded bg-gray-100 shrink-0" />
                    )}
                    <span className="flex-1 min-w-0 truncate text-[12px] text-gray-800">{p.name}</span>
                    <span className="text-[11px] text-gray-500 shrink-0">৳{p.price}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
      </div>
      <p className="text-[10px] text-gray-500 mt-1.5">
        * লিংক দুই দিকেই কাজ করে: এখানে কেটলি বাছলে কেটলির পেজেও এই প্রোডাক্ট দেখাবে। দুই প্রোডাক্টেই অফার চালু থাকতে হবে।
      </p>
    </div>
  );
}
