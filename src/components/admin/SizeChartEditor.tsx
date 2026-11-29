import React from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { KOTI_SIZE_CHART, STANDARD_SIZE_CHART, SizeRow, isKotiProduct, normalizeSizeLabel } from '../../utils/sizeGuide';

/**
 * The product's own size chart, typed once in the product form and saved with the product
 * (sizeGuideData.rows). Measurements in inches; the shop page works out centimetres.
 */
export default function SizeChartEditor({
  value,
  onChange,
  variantSizes,
  productName,
}: {
  value: any;
  onChange: (next: { rows: SizeRow[] } | null) => void;
  variantSizes: string[];
  productName?: string;
}) {
  const rows: SizeRow[] = Array.isArray(value?.rows) ? value.rows : [];

  const setRows = (next: SizeRow[]) => onChange(next.length ? { rows: next } : null);
  const update = (i: number, key: keyof SizeRow, v: string) =>
    setRows(rows.map((r, idx) => (idx === i ? { ...r, [key]: v } : r)));

  const fillFrom = (chart: SizeRow[]) => {
    const wanted = variantSizes.map(normalizeSizeLabel);
    const base = wanted.length ? chart.filter((r) => wanted.includes(normalizeSizeLabel(r.size))) : chart;
    const missing = variantSizes.filter((s) => !base.some((r) => normalizeSizeLabel(r.size) === normalizeSizeLabel(s)));
    setRows([
      ...base.map((r) => ({ ...r })),
      ...missing.map((s) => ({ size: s, chestIn: '', lengthIn: '', sleeveIn: '', weightKg: '' })),
    ]);
  };

  const input = 'w-full h-9 bg-gray-50 border border-gray-200 rounded-lg px-2 text-xs font-semibold outline-none focus:ring-2 focus:ring-primary/30';
  const cols: Array<{ key: keyof SizeRow; label: string; ph: string }> = [
    { key: 'size', label: 'সাইজ', ph: 'M' },
    { key: 'chestIn', label: 'বুক (ইঞ্চি)', ph: '38 - 40' },
    { key: 'lengthIn', label: 'লম্বা (ইঞ্চি)', ph: '26.5' },
    { key: 'sleeveIn', label: 'হাতা (ইঞ্চি)', ph: '24' },
    { key: 'weightKg', label: 'ওজন (কেজি)', ph: '50 - 62' },
  ];

  return (
    <div className="mx-3 mb-2 rounded-xl border border-gray-200 bg-white p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-gray-800">এই পণ্যের সাইজ চার্ট</p>
          <p className="text-[11px] text-gray-500">
            {rows.length
              ? 'সেভ করলে পণ্যের সাথে থেকে যাবে; পরে এডিট করলেও এখানে দেখা যাবে।'
              : isKotiProduct(productName)
                ? 'খালি রাখলে কোটির চার্ট (M–3XL) দেখাবে।'
                : 'খালি রাখলে সাধারণ চার্ট দেখাবে।'}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => fillFrom(KOTI_SIZE_CHART)}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-gray-200 bg-gray-50 text-[11px] font-bold text-gray-700 hover:bg-gray-100"
          >
            <RotateCcw size={12} /> কোটির চার্ট দিয়ে ভরুন
          </button>
          <button
            type="button"
            onClick={() => fillFrom(STANDARD_SIZE_CHART)}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-gray-200 bg-gray-50 text-[11px] font-bold text-gray-700 hover:bg-gray-100"
          >
            <RotateCcw size={12} /> সাধারণ চার্ট দিয়ে ভরুন
          </button>
        </div>
      </div>

      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left">
            <thead>
              <tr>
                {cols.map((c) => (
                  <th key={c.key} className="pb-1 pr-1.5 text-[10px] font-bold uppercase text-gray-500">{c.label}</th>
                ))}
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {cols.map((c) => (
                    <td key={c.key} className={`py-0.5 pr-1.5 ${c.key === 'size' ? 'w-[72px]' : ''}`}>
                      <input
                        aria-label={`${c.label} ${i + 1}`}
                        value={(r as any)[c.key] || ''}
                        placeholder={c.ph}
                        onChange={(e) => update(i, c.key, e.target.value)}
                        className={input}
                      />
                    </td>
                  ))}
                  <td className="py-0.5">
                    <button
                      type="button"
                      onClick={() => setRows(rows.filter((_, idx) => idx !== i))}
                      className="w-8 h-9 inline-flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50"
                      title="সারি মুছুন"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setRows([...rows, { size: '', chestIn: '', lengthIn: '', sleeveIn: '', weightKg: '' }])}
          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-dashed border-gray-300 text-[11px] font-bold text-gray-600 hover:bg-gray-50"
        >
          <Plus size={12} /> সারি যোগ করুন
        </button>
        {rows.length > 0 && (
          <button
            type="button"
            onClick={() => setRows([])}
            className="h-8 px-2.5 rounded-lg text-[11px] font-bold text-gray-500 hover:text-red-500"
          >
            চার্ট মুছে সাধারণ চার্টে ফিরুন
          </button>
        )}
      </div>
    </div>
  );
}
