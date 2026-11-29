/**
 * Size chart data and the size recommender, shared by the product page and the admin form.
 * A product's own chart is saved on the product as `sizeGuideData: { rows: SizeRow[] }`.
 * Measurements are typed in inches; centimetres are worked out from them.
 */

export interface SizeRow {
  size: string;
  chestIn: string;
  lengthIn: string;
  sleeveIn: string;
  weightKg: string;
  /** Older saved charts may carry their own cm text. */
  chestCm?: string;
  lengthCm?: string;
  sleeveCm?: string;
}

export const STANDARD_SIZE_CHART: SizeRow[] = [
  { size: 'S', chestIn: '36 - 38', lengthIn: '25.5', sleeveIn: '23.5', weightKg: '42 - 52' },
  { size: 'M', chestIn: '38 - 40', lengthIn: '26.5', sleeveIn: '24', weightKg: '50 - 62' },
  { size: 'L', chestIn: '40 - 42', lengthIn: '27.5', sleeveIn: '24.5', weightKg: '63 - 72' },
  { size: 'XL', chestIn: '42 - 44', lengthIn: '28.5', sleeveIn: '25', weightKg: '73 - 82' },
  { size: 'XXL', chestIn: '44 - 46', lengthIn: '29.5', sleeveIn: '25.5', weightKg: '83 - 95' },
  { size: '3XL', chestIn: '46 - 48', lengthIn: '30.5', sleeveIn: '26', weightKg: '95 - 110' },
];

/**
 * Fashionable Coaty (koti): the shop's own measurements. No sleeves.
 * Weight ranges are the usual ones, only used by the size recommender.
 */
export const KOTI_SIZE_CHART: SizeRow[] = [
  { size: 'M', chestIn: '40', lengthIn: '26', sleeveIn: '', weightKg: '50 - 62' },
  { size: 'L', chestIn: '42', lengthIn: '27', sleeveIn: '', weightKg: '63 - 72' },
  { size: 'XL', chestIn: '44', lengthIn: '28', sleeveIn: '', weightKg: '73 - 82' },
  { size: 'XXL', chestIn: '46', lengthIn: '29', sleeveIn: '', weightKg: '83 - 95' },
  { size: '3XL', chestIn: '48', lengthIn: '30', sleeveIn: '', weightKg: '95 - 110' },
];

/** Koti / coaty / sleeveless vest products use the koti chart unless they have their own. */
export const isKotiProduct = (name?: string) => /\bkoti\b|coaty|coati|কোটি|sleeveless/i.test(String(name || ''));

const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL'];

export const normalizeSizeLabel = (s: string) => {
  const t = String(s || '').trim().toUpperCase().replace(/\s+/g, '');
  if (t === '2XL') return 'XXL';
  if (t === 'XXXL') return '3XL';
  return t;
};

const sizeRank = (s: string) => {
  const i = SIZE_ORDER.indexOf(normalizeSizeLabel(s));
  if (i >= 0) return i;
  const n = parseFloat(s);
  return Number.isFinite(n) ? 100 + n : 1000;
};

/** Numbers inside a text like `36" - 38"` or `42-52 kg`. */
export const numbersIn = (text: string): number[] =>
  (String(text || '').match(/\d+(?:\.\d+)?/g) || []).map(Number).filter((n) => Number.isFinite(n));

const round = (n: number) => (Math.round(n * 10) / 10).toString().replace(/\.0$/, '');

/** `36 - 38` (inches) -> `91–97` (cm); falls back to the saved cm text. */
export function toCm(inchText: string, savedCm?: string): string {
  const nums = numbersIn(inchText);
  if (nums.length === 0) return savedCm || '';
  return nums.map((n) => Math.round(n * 2.54)).join('–');
}

export function showInches(inchText: string): string {
  const nums = numbersIn(inchText);
  if (nums.length === 0) return String(inchText || '');
  return `${nums.map(round).join('–')}"`;
}

export function showKg(text: string): string {
  const nums = numbersIn(text);
  if (nums.length === 0) return String(text || '');
  return nums.map(round).join('–');
}

/** Keep only filled rows with a size, in S..3XL order. */
export function cleanSizeRows(rows: any): SizeRow[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r: any) => ({
      size: String(r?.size || '').trim(),
      chestIn: String(r?.chestIn || '').trim(),
      lengthIn: String(r?.lengthIn || '').trim(),
      sleeveIn: String(r?.sleeveIn || '').trim(),
      weightKg: String(r?.weightKg || '').trim(),
      ...(r?.chestCm ? { chestCm: String(r.chestCm) } : {}),
      ...(r?.lengthCm ? { lengthCm: String(r.lengthCm) } : {}),
      ...(r?.sleeveCm ? { sleeveCm: String(r.sleeveCm) } : {}),
    }))
    .filter((r) => r.size !== '')
    .sort((a, b) => sizeRank(a.size) - sizeRank(b.size));
}

/** The chart for a product: its own rows if saved, otherwise the koti chart for kotis, otherwise the standard chart. */
export function chartForProduct(sizeGuideData: any, productName?: string): { rows: SizeRow[]; isCustom: boolean } {
  const own = cleanSizeRows(sizeGuideData?.rows);
  if (own.length > 0) return { rows: own, isCustom: true };
  return { rows: isKotiProduct(productName) ? KOTI_SIZE_CHART : STANDARD_SIZE_CHART, isCustom: false };
}

/** Rows to show: only the sizes this product sells, when it lists any. */
export function rowsForAvailableSizes(rows: SizeRow[], availableSizes: string[] = []): SizeRow[] {
  if (!availableSizes.length) return rows;
  const wanted = new Set(availableSizes.map(normalizeSizeLabel));
  const matched = rows.filter((r) => wanted.has(normalizeSizeLabel(r.size)));
  return matched.length ? matched : rows;
}

export interface Recommendation {
  size: string;
  /** False when the best size by measurement is not sold; `size` is then the closest sold size. */
  exact: boolean;
}

/**
 * Recommend a size from height and weight.
 * Uses the chart's weight ranges, moves one size up for tall people (5'10" and over) or for a
 * loose fit, and always answers with a size the product actually sells.
 */
export function recommendSize(opts: {
  heightInches: number;
  weightKg: number;
  loose?: boolean;
  rows: SizeRow[];
  availableSizes?: string[];
}): Recommendation | null {
  const { heightInches, weightKg, loose, availableSizes = [] } = opts;
  if (!Number.isFinite(weightKg) || weightKg < 30 || weightKg > 180) return null;
  const rows = [...opts.rows].sort((a, b) => sizeRank(a.size) - sizeRank(b.size));
  if (rows.length === 0) return null;

  // 1. By weight: the first row whose range holds the weight (or the nearest one).
  const ranges = rows.map((r) => {
    const n = numbersIn(r.weightKg);
    return n.length ? { lo: Math.min(...n), hi: Math.max(...n) } : null;
  });
  let index = -1;
  if (ranges.some(Boolean)) {
    index = ranges.findIndex((r) => r && weightKg >= r.lo && weightKg <= r.hi);
    if (index === -1) {
      let best = Infinity;
      ranges.forEach((r, i) => {
        if (!r) return;
        const d = weightKg < r.lo ? r.lo - weightKg : weightKg - r.hi;
        if (d < best) { best = d; index = i; }
      });
    }
  } else {
    index = Math.floor(rows.length / 2);
  }

  // 2. Tall build or loose fit: one size up.
  if (heightInches >= 70) index += 1;
  if (loose) index += 1;
  index = Math.max(0, Math.min(rows.length - 1, index));
  const ideal = rows[index].size;

  // 3. Answer with a size that is on sale.
  if (!availableSizes.length) return { size: ideal, exact: true };
  const sold = availableSizes.map((s) => ({ label: s, rank: sizeRank(s) }));
  const exactMatch = sold.find((s) => normalizeSizeLabel(s.label) === normalizeSizeLabel(ideal));
  if (exactMatch) return { size: exactMatch.label, exact: true };
  const target = sizeRank(ideal);
  const nearest = sold.reduce((a, b) => (Math.abs(b.rank - target) < Math.abs(a.rank - target) ? b : a));
  return { size: nearest.label, exact: false };
}
