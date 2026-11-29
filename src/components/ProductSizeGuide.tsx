import React, { useMemo, useState } from 'react';
import { Check, Ruler, X } from 'lucide-react';
import {
  chartForProduct, normalizeSizeLabel, recommendSize, rowsForAvailableSizes, showInches, showKg, toCm,
} from '../utils/sizeGuide';

export interface ProductSizeGuideInlineProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSize?: (size: string) => void;
  selectedSize?: string;
  availableSizes?: string[];
  productName?: string;
  sizeGuideData?: any;
}

/**
 * Size guide on the product page. Always the same order:
 * 1. the measurement chart (this product's own chart if the admin saved one),
 * 2. the size recommender (height + weight -> a size the product sells).
 */
export const ProductSizeGuideInline: React.FC<ProductSizeGuideInlineProps> = ({
  isOpen,
  onClose,
  onSelectSize,
  selectedSize,
  availableSizes = [],
  sizeGuideData,
  productName,
}) => {
  const [unit, setUnit] = useState<'in' | 'cm'>('in');
  const [heightFeet, setHeightFeet] = useState(5);
  const [heightInches, setHeightInches] = useState(6);
  const [weightKg, setWeightKg] = useState('');
  const [loose, setLoose] = useState(false);

  const chart = useMemo(() => chartForProduct(sizeGuideData, productName), [sizeGuideData, productName]);
  const rows = useMemo(() => rowsForAvailableSizes(chart.rows, availableSizes), [chart.rows, availableSizes]);
  const hasSleeve = rows.some((r) => r.sleeveIn || r.sleeveCm);
  const hasLength = rows.some((r) => r.lengthIn || r.lengthCm);
  const hasWeight = rows.some((r) => r.weightKg);

  const result = useMemo(() => {
    const w = parseFloat(weightKg);
    if (!weightKg || Number.isNaN(w)) return null;
    return recommendSize({ heightInches: heightFeet * 12 + heightInches, weightKg: w, loose, rows: chart.rows, availableSizes });
  }, [heightFeet, heightInches, weightKg, loose, chart.rows, availableSizes]);

  if (!isOpen) return null;

  const isSelected = (size: string) => normalizeSizeLabel(selectedSize || '') === normalizeSizeLabel(size);
  const select = 'w-full h-11 bg-white border border-gray-300 text-gray-900 text-[14px] font-medium rounded-xl px-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/15';
  const seg = (on: boolean) =>
    `h-9 px-3 rounded-lg text-[13px] font-semibold transition-colors ${on ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`;

  return (
    <section className="w-full mt-3 rounded-2xl border border-gray-200 bg-white" aria-label="সাইজ গাইড">
      <header className="flex items-center justify-between gap-2 px-4 pt-4">
        <h3 className="flex items-center gap-2 text-[16px] font-semibold text-secondary">
          <Ruler size={17} /> সাইজ গাইড
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg text-[13px] font-semibold text-gray-500 hover:bg-gray-100 hover:text-gray-800"
        >
          বন্ধ করুন <X size={15} />
        </button>
      </header>

      {/* 1. Measurement chart */}
      <div className="px-4 pt-3">
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-[14px] font-semibold text-gray-900">১. পরিমাপ চার্ট</p>
          <div className="inline-flex rounded-xl bg-gray-100 p-0.5" role="group" aria-label="মাপের একক">
            <button type="button" className={seg(unit === 'in')} onClick={() => setUnit('in')}>ইঞ্চি</button>
            <button type="button" className={seg(unit === 'cm')} onClick={() => setUnit('cm')}>সেমি</button>
          </div>
        </div>
        <div className="overflow-x-auto rounded-xl border border-gray-200">
          <table className="w-full text-[12.5px] text-left whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="py-2.5 px-2 font-semibold">সাইজ</th>
                <th className="py-2.5 px-2 font-semibold">বুক</th>
                {hasLength && <th className="py-2.5 px-2 font-semibold">লম্বা</th>}
                {hasSleeve && <th className="py-2.5 px-2 font-semibold">হাতা</th>}
                {hasWeight && <th className="py-2.5 px-2 font-semibold text-right">ওজন</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-800">
              {rows.map((row) => {
                const on = isSelected(row.size);
                return (
                  <tr
                    key={row.size}
                    onClick={() => onSelectSize?.(row.size)}
                    className={`${onSelectSize ? 'cursor-pointer hover:bg-gray-50' : ''} ${on ? 'bg-primary/5' : ''}`}
                  >
                    <td className={`py-2.5 px-2 font-bold ${on ? 'text-primary' : 'text-gray-900'}`}>
                      <span className="inline-flex items-center gap-1">{row.size}{on && <Check size={13} strokeWidth={3} />}</span>
                    </td>
                    <td className="py-2.5 px-2">{unit === 'in' ? showInches(row.chestIn) : toCm(row.chestIn, row.chestCm)}</td>
                    {hasLength && <td className="py-2.5 px-2">{unit === 'in' ? showInches(row.lengthIn) : toCm(row.lengthIn, row.lengthCm)}</td>}
                    {hasSleeve && <td className="py-2.5 px-2">{unit === 'in' ? showInches(row.sleeveIn) : toCm(row.sleeveIn, row.sleeveCm)}</td>}
                    {hasWeight && <td className="py-2.5 px-2 text-right text-gray-600">{showKg(row.weightKg)}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-1.5 text-[12px] text-gray-500">
          {chart.isCustom ? 'এই পণ্যের নিজস্ব মাপ।' : 'সাধারণ মাপ, পণ্যভেদে সামান্য কমবেশি হতে পারে।'}{hasWeight ? ' ওজন কেজিতে।' : ''}
          {onSelectSize ? ' সারিতে চাপ দিলে সেই সাইজ বাছাই হবে।' : ''}
        </p>
      </div>

      {/* 2. Size recommender */}
      <div className="px-4 pt-4 pb-4 mt-3 border-t border-gray-100">
        <p className="text-[14px] font-semibold text-gray-900 mb-2">২. আপনার সাইজ খুঁজুন</p>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label htmlFor="sg-feet" className="block text-[12px] font-semibold text-gray-600 mb-1">উচ্চতা (ফুট)</label>
            <select id="sg-feet" value={heightFeet} onChange={(e) => setHeightFeet(parseInt(e.target.value))} className={select}>
              {[4, 5, 6].map((ft) => <option key={ft} value={ft}>{ft} ফুট</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="sg-inch" className="block text-[12px] font-semibold text-gray-600 mb-1">ইঞ্চি</label>
            <select id="sg-inch" value={heightInches} onChange={(e) => setHeightInches(parseInt(e.target.value))} className={select}>
              {Array.from({ length: 12 }, (_, i) => <option key={i} value={i}>{i} ইঞ্চি</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="sg-weight" className="block text-[12px] font-semibold text-gray-600 mb-1">ওজন (কেজি)</label>
            <input
              id="sg-weight"
              type="number"
              inputMode="numeric"
              min={30}
              max={180}
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="যেমন 65"
              className={select}
            />
          </div>
        </div>

        <div className="mt-2 inline-flex rounded-xl bg-gray-100 p-0.5" role="group" aria-label="ফিটিং">
          <button type="button" className={seg(!loose)} onClick={() => setLoose(false)}>স্বাভাবিক ফিট</button>
          <button type="button" className={seg(loose)} onClick={() => setLoose(true)}>একটু ঢিলেঢালা</button>
        </div>

        <div className="mt-3 rounded-xl bg-gray-50 px-3.5 py-3 min-h-[60px] flex items-center justify-between gap-3">
          {result ? (
            <>
              <div>
                <p className="text-[12px] text-gray-500">আপনার জন্য উপযুক্ত সাইজ</p>
                <p className="text-[20px] font-bold text-gray-900 leading-tight">{result.size}</p>
                {!result.exact && (
                  <p className="text-[12px] text-gray-500">আপনার মাপের সাইজ নেই, সবচেয়ে কাছের সাইজটা দেখানো হলো।</p>
                )}
              </div>
              {onSelectSize && (
                isSelected(result.size) ? (
                  <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary"><Check size={15} /> বাছাই করা হয়েছে</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => { onSelectSize(result.size); onClose(); }}
                    className="h-11 px-4 rounded-xl bg-primary text-white text-[14px] font-semibold hover:bg-primary-dark"
                  >
                    {result.size} বাছাই করুন
                  </button>
                )
              )}
            </>
          ) : (
            <p className="text-[13px] text-gray-500">উচ্চতা ও ওজন দিলে এখানে আপনার সাইজ দেখাবে।</p>
          )}
        </div>
      </div>
    </section>
  );
};

export default ProductSizeGuideInline;
