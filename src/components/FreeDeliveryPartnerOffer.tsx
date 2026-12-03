import React from 'react';
import { cleanProductName } from '../seo/seo';
import {
  PartnerLine,
  choicesOf,
  defaultChoice,
  findFreeDeliveryPair,
  partnerSuggestions,
} from '../utils/freeDeliveryPartners';

interface Props {
  /** Everything in the order right now (main product and anything already added). */
  lines: PartnerLine[];
  /** Adds the partner to the order. */
  onAdd: (product: any, color?: string, size?: string) => void;
  /** Partner lines this form added itself and can take out again (product page, landing page). */
  added?: PartnerLine[];
  onRemove?: (productId: string) => void;
  getPrice: (product: any) => number;
  className?: string;
}

const money = (n: number) => `৳${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const shortName = (p: any) => cleanProductName(String(p?.name || ''));

/**
 * One small line by the order form: "🚚 X একসাথে অর্ডার করলে ... ডেলিভারি চার্জ একদম ফ্রি!"
 * with the partner's picture, name, price and "+ যোগ করুন". Once the pair is in the order it
 * turns into "ডেলিভারি চার্জ: ফ্রি ✅".
 */
export default function FreeDeliveryPartnerOffer({ lines, onAdd, added = [], onRemove, getPrice, className = '' }: Props) {
  const pair = findFreeDeliveryPair(lines);
  const suggestions = partnerSuggestions(lines);
  const [picked, setPicked] = React.useState<Record<string, number>>({});

  if (pair) {
    return (
      <div
        role="status"
        className={`rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] text-emerald-900 ${className}`}
      >
        <p className="font-semibold">ডেলিভারি চার্জ: ফ্রি ✅</p>
        <p className="mt-0.5 text-[12px] text-emerald-800">
          {shortName(pair[0])} আর {shortName(pair[1])} একসাথে নিচ্ছেন, তাই সারা বাংলাদেশে ডেলিভারি ফ্রি।
        </p>
        {onRemove && added.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1.5">
            {added.map((l) => (
              <li key={String(l.product?.id)} className="flex items-center gap-2 min-w-0">
                <img
                  src={l.product?.image}
                  alt=""
                  loading="lazy"
                  className="w-9 h-9 rounded-md object-cover border border-emerald-200 bg-white shrink-0"
                />
                <span className="flex-1 min-w-0 truncate text-[12px] text-gray-800">
                  {shortName(l.product)}
                  {[l.color, l.size].filter(Boolean).length > 0 && (
                    <span className="text-gray-500"> ({[l.color, l.size].filter(Boolean).join(' · ')})</span>
                  )}
                </span>
                <span className="text-[12px] font-semibold text-gray-900 shrink-0">{money(getPrice(l.product))}</span>
                <button
                  type="button"
                  onClick={() => onRemove(String(l.product?.id))}
                  className="shrink-0 h-8 px-2.5 rounded-lg text-[12px] font-semibold text-gray-600 hover:bg-white active:bg-white"
                >
                  সরান
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (suggestions.length === 0) return null;

  const names = suggestions.map(shortName).join(' বা ');
  return (
    <div className={`rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 ${className}`}>
      <p className="text-[13px] leading-snug text-gray-800">
        <span aria-hidden="true">🚚 </span>
        <span className="font-semibold text-secondary">{names}</span> একসাথে অর্ডার করলে সারা বাংলাদেশে ডেলিভারি চার্জ একদম ফ্রি!
      </p>
      <ul className="mt-2.5 flex flex-col gap-2">
        {suggestions.map((p) => {
          const choices = choicesOf(p);
          const idx = picked[p.id] ?? 0;
          const choice = choices.length ? choices[Math.min(idx, choices.length - 1)] : defaultChoice(p);
          return (
            <li key={p.id} className="flex items-center gap-2.5 min-w-0 rounded-lg bg-white border border-gray-200 p-2">
              <img
                src={p.image}
                alt=""
                loading="lazy"
                className="w-11 h-11 rounded-md object-cover border border-gray-100 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <p className="text-[12.5px] font-medium text-gray-900 leading-tight line-clamp-2">{shortName(p)}</p>
                <div className="mt-0.5 flex items-center gap-2 min-w-0">
                  <span className="text-[13px] font-semibold text-secondary shrink-0">{money(getPrice(p))}</span>
                  {choices.length > 1 && (
                    <select
                      aria-label="অপশন বাছুন"
                      value={idx}
                      onChange={(e) => setPicked((prev) => ({ ...prev, [p.id]: Number(e.target.value) }))}
                      className="min-w-0 max-w-[9rem] h-7 rounded-md border border-gray-200 bg-white px-1.5 text-[12px] text-gray-700"
                    >
                      {choices.map((c, i) => (
                        <option key={c.label} value={i}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onAdd(p, choice.color, choice.size)}
                className="shrink-0 h-9 px-3 rounded-lg bg-secondary text-white text-[13px] font-semibold active:scale-[0.98]"
              >
                + যোগ করুন
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
