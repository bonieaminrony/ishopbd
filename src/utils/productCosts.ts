// Product-level accounting: what each product sold, what it cost to buy, and what was spent
// on it (boosting, packaging ...). General shop expenses stay outside these numbers.

export type CostCategory = 'boost' | 'packaging' | 'delivery' | 'content' | 'sample' | 'other';

export const COST_CATEGORIES: { id: CostCategory; label: string }[] = [
  { id: 'boost', label: 'বুস্টিং / অ্যাড' },
  { id: 'packaging', label: 'প্যাকেজিং' },
  { id: 'delivery', label: 'ডেলিভারি / কুরিয়ার' },
  { id: 'content', label: 'ফটো / ভিডিও' },
  { id: 'sample', label: 'স্যাম্পল / গিফট' },
  { id: 'other', label: 'অন্যান্য' },
];
export const COST_CATEGORY_LABEL: Record<string, string> = Object.fromEntries(COST_CATEGORIES.map((c) => [c.id, c.label]));

export interface SaleRow {
  productId?: string;
  productName: string;
  quantity: number;
  sellPrice: number; // per unit
  buyPrice: number; // per unit
}

export interface ProductLedger {
  key: string;
  productId?: string;
  name: string;
  qty: number;
  revenue: number;
  buyCost: number;
  grossProfit: number;
  boost: number;
  otherCosts: number;
  byCategory: Record<string, number>;
  netProfit: number;
  /** sales taka per 1 taka of boosting; null when nothing was spent on boosting */
  roas: number | null;
  expenses: any[];
}

export function buildProductLedger(rows: SaleRow[], expenses: any[], products: any[] = []): ProductLedger[] {
  const nameById = new Map<string, string>(products.map((p: any) => [String(p.id), p.name]));
  const idByName = new Map<string, string>(products.map((p: any) => [String(p.name), String(p.id)]));
  const map = new Map<string, ProductLedger>();
  const get = (productId: string | undefined, name: string) => {
    const id = productId || idByName.get(name);
    const key = id ? `id:${id}` : `name:${name}`;
    let l = map.get(key);
    if (!l) {
      l = {
        key,
        productId: id,
        name: (id && nameById.get(id)) || name || 'Unknown',
        qty: 0, revenue: 0, buyCost: 0, grossProfit: 0, boost: 0, otherCosts: 0,
        byCategory: {}, netProfit: 0, roas: null, expenses: [],
      };
      map.set(key, l);
    }
    return l;
  };
  for (const r of rows) {
    const l = get(r.productId, r.productName);
    const q = Number(r.quantity) || 0;
    l.qty += q;
    l.revenue += (Number(r.sellPrice) || 0) * q;
    l.buyCost += (Number(r.buyPrice) || 0) * q;
  }
  for (const e of expenses) {
    if (!e?.productId) continue; // general expense
    const l = get(String(e.productId), e.productName || '');
    const amt = Number(e.amount) || 0;
    const cat = e.category || 'other';
    l.byCategory[cat] = (l.byCategory[cat] || 0) + amt;
    if (cat === 'boost') l.boost += amt;
    else l.otherCosts += amt;
    l.expenses.push(e);
  }
  for (const l of map.values()) {
    l.grossProfit = l.revenue - l.buyCost;
    l.netProfit = l.grossProfit - l.boost - l.otherCosts;
    l.roas = l.boost > 0 ? l.revenue / l.boost : null;
  }
  return Array.from(map.values()).sort((a, b) => b.netProfit - a.netProfit);
}
