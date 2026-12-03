/**
 * "Order together, free delivery" offer.
 *
 * In the admin product editor a product can name partner products (`freeDeliveryPartnerIds`)
 * and switch the offer on or off (`freeDeliveryPartnerEnabled`). Saving writes the link on both
 * products, so a heater linked to a kettle also shows the heater on the kettle.
 *
 * A pair is live when both products have the offer switched on and at least one of them names the
 * other. When an order holds a live pair, its delivery charge is ৳0 inside and outside Dhaka.
 */

export interface PartnerLine {
  product: any;
  quantity?: number;
  color?: string;
  size?: string;
}

/** Latest product data by id (cart items saved on the phone can be old copies). */
let catalog = new Map<string, any>();

export function setFreeDeliveryCatalog(products: any[] | null | undefined): void {
  const next = new Map<string, any>();
  for (const p of Array.isArray(products) ? products : []) {
    if (p && p.id) next.set(String(p.id), p);
  }
  catalog = next;
}

function live(product: any): any {
  if (!product) return product;
  const fresh = catalog.get(String(product.id));
  return fresh ? { ...product, ...fresh } : product;
}

export function partnerIdsOf(product: any): string[] {
  const ids = product?.freeDeliveryPartnerIds;
  return Array.isArray(ids) ? ids.map(String).filter(Boolean) : [];
}

export function isOfferOn(product: any): boolean {
  return product?.freeDeliveryPartnerEnabled === true && partnerIdsOf(product).length > 0;
}

/** True when the two products make a live free-delivery pair. */
export function arePartners(a: any, b: any): boolean {
  if (!a || !b || String(a.id) === String(b.id)) return false;
  const pa = live(a);
  const pb = live(b);
  if (pa?.freeDeliveryPartnerEnabled !== true || pb?.freeDeliveryPartnerEnabled !== true) return false;
  return partnerIdsOf(pa).includes(String(pb.id)) || partnerIdsOf(pb).includes(String(pa.id));
}

/** The first live pair in the order, or null. */
export function findFreeDeliveryPair(lines: PartnerLine[] | null | undefined): [any, any] | null {
  const products = (Array.isArray(lines) ? lines : []).map((l) => l?.product).filter(Boolean);
  for (let i = 0; i < products.length; i++) {
    for (let j = i + 1; j < products.length; j++) {
      if (arePartners(products[i], products[j])) return [live(products[i]), live(products[j])];
    }
  }
  return null;
}

/** Can a customer order this product right now? */
export function isOrderable(product: any): boolean {
  if (!product) return false;
  if (product.deleted || product.isHidden || product.isComingSoon) return false;
  if (product.isPublished === false) return false;
  const variantStock = Array.isArray(product.variants) && product.variants.length > 0
    ? product.variants.reduce((s: number, v: any) => s + (Number(v?.stock) || 0), 0)
    : null;
  const stock = variantStock !== null ? variantStock : product.stock;
  if (stock !== undefined && stock !== null && Number(stock) <= 0) return false;
  return true;
}

/**
 * Partner products to offer for the products already in the order: live pairs only, in stock,
 * not already in the order. Nothing when the order already has a pair (delivery is free already).
 */
export function partnerSuggestions(lines: PartnerLine[] | null | undefined, max = 2): any[] {
  const inOrder = (Array.isArray(lines) ? lines : []).map((l) => l?.product).filter(Boolean);
  if (findFreeDeliveryPair(lines)) return [];
  const have = new Set(inOrder.map((p) => String(p.id)));
  const out: any[] = [];
  for (const p of inOrder) {
    const me = live(p);
    if (me?.freeDeliveryPartnerEnabled !== true) continue;
    const ids = new Set(partnerIdsOf(me));
    // Links written only on the other product count too
    for (const other of catalog.values()) {
      if (partnerIdsOf(other).includes(String(me.id))) ids.add(String(other.id));
    }
    for (const id of ids) {
      if (have.has(id) || out.some((o) => String(o.id) === id)) continue;
      const partner = catalog.get(id);
      if (partner && arePartners(me, partner) && isOrderable(partner)) out.push(partner);
      if (out.length >= max) return out;
    }
  }
  return out;
}

/** Colour / size to use when the partner is added with one tap: the first one in stock. */
export function defaultChoice(product: any): { color?: string; size?: string } {
  const variants: any[] = Array.isArray(product?.variants) ? product.variants : [];
  const v = variants.find((x) => (Number(x?.stock) || 0) > 0) || variants[0];
  if (v) {
    const color = v.name && v.name !== 'Default' ? String(v.name) : undefined;
    const size = v.size && v.size !== 'N/A' ? String(v.size) : undefined;
    return { color, size };
  }
  const colors: any[] = Array.isArray(product?.colors) ? product.colors : [];
  return { color: colors.length ? String(colors[0]) : undefined };
}

/** Choices a customer can pick between for the partner (empty when there is only one). */
export function choicesOf(product: any): { label: string; color?: string; size?: string }[] {
  const variants: any[] = Array.isArray(product?.variants) ? product.variants : [];
  const list = variants
    .filter((v) => (Number(v?.stock) || 0) > 0)
    .map((v) => {
      const color = v.name && v.name !== 'Default' ? String(v.name) : undefined;
      const size = v.size && v.size !== 'N/A' ? String(v.size) : undefined;
      return { label: [color, size].filter(Boolean).join(' · '), color, size };
    })
    .filter((c) => c.label);
  if (list.length > 1) return list;
  const colors: any[] = Array.isArray(product?.colors) ? product.colors : [];
  if (!variants.length && colors.length > 1) return colors.map((c) => ({ label: String(c), color: String(c) }));
  return [];
}

/** Text kept on the order so admin, courier and SMS staff see why delivery is ৳0. */
export function freeDeliveryOfferNote(lines: PartnerLine[] | null | undefined): string | null {
  const pair = findFreeDeliveryPair(lines);
  if (!pair) return null;
  const short = (p: any) => String(p?.smsName || p?.name || '').trim().slice(0, 40);
  return `${short(pair[0])} + ${short(pair[1])}`;
}

/**
 * New partner lists after saving `productId` with `partnerIds`: every product whose list must
 * change (both directions). The saved product's own entry is included.
 */
export function partnerLinkUpdates(
  productId: string,
  partnerIds: string[],
  enabled: boolean,
  products: any[],
): { id: string; freeDeliveryPartnerIds: string[]; freeDeliveryPartnerEnabled?: boolean }[] {
  const me = String(productId);
  const wanted = Array.from(new Set(partnerIds.map(String).filter((id) => id && id !== me)));
  const updates: { id: string; freeDeliveryPartnerIds: string[]; freeDeliveryPartnerEnabled?: boolean }[] = [
    { id: me, freeDeliveryPartnerIds: wanted, freeDeliveryPartnerEnabled: enabled },
  ];
  for (const p of Array.isArray(products) ? products : []) {
    const id = String(p?.id || '');
    if (!id || id === me) continue;
    const list = partnerIdsOf(p);
    const has = list.includes(me);
    const should = wanted.includes(id);
    if (should && !has) {
      // A product joining its first pair gets the offer switched on with it
      updates.push({
        id,
        freeDeliveryPartnerIds: [...list, me],
        ...(list.length === 0 ? { freeDeliveryPartnerEnabled: true } : {}),
      });
    } else if (!should && has) {
      updates.push({ id, freeDeliveryPartnerIds: list.filter((x) => x !== me) });
    }
  }
  return updates;
}
