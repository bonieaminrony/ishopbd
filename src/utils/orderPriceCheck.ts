// Website orders are priced in the customer's browser and saved straight to the database,
// so a tampered order (a lower price, a bigger discount) would look like any other.
// This compares each website order with the shop's own prices and coupons, so the admin
// sees a warning before confirming it.

import { Coupon, couponCoversItem, deliveryTypeOf, discountTypeOf } from './coupons';

const num = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const taka = (n: number) => `৳${Math.round(n).toLocaleString('en-IN')}`;

/** Orders made by the admin (POS, phone or Create Order) carry prices the admin chose. */
export function isWebsiteOrder(order: any): boolean {
  if (!order) return false;
  if (order.isOffline || /pos/i.test(String(order.source || ''))) return false;
  if (order.createdByAdmin || order.orderReference || order.orderType === 'phone_order' || order.source === 'admin_phone_order') return false;
  return true;
}

/** The lowest price the shop sells this product for (normal, wholesale, landing page or package price). */
export function lowestPrice(product: any): number {
  const prices = [num(product?.price)];
  for (const t of Array.isArray(product?.wholesaleTiers) ? product.wholesaleTiers : []) {
    if (num(t?.price) > 0) prices.push(num(t.price));
  }
  // A landing page may sell it at its own price or in packages
  const l = product?.landingConfig || {};
  if (num(l.priceOverride) > 0) prices.push(num(l.priceOverride));
  for (const p of Array.isArray(l.packages) ? l.packages : []) {
    if (num(p?.price) > 0) prices.push(num(p.price));
  }
  const ok = prices.filter((p) => p > 0);
  return ok.length ? Math.min(...ok) : 0;
}

const unitPriceOf = (item: any) => num(item?.price ?? item?.product?.price);
const hasUnitPrice = (item: any) => Number.isFinite(Number(item?.price ?? item?.product?.price)) && (item?.price ?? item?.product?.price) !== null && (item?.price ?? item?.product?.price) !== '';

/** Problems found in a website order; empty when everything adds up. Bangla, one line each. */
export function orderPriceProblems(order: any, products: any[], coupons: Coupon[] = []): string[] {
  if (!isWebsiteOrder(order)) return [];
  const items = Array.isArray(order?.items) ? order.items : [];
  if (!items.length) return [];
  const out: string[] = [];

  // Very old orders may not have kept item prices or the delivery charge: only check what is there
  const pricesKnown = items.every(hasUnitPrice);
  let itemsSum = 0;
  for (const item of items) {
    if (!hasUnitPrice(item)) continue;
    const qty = num(item?.quantity) || 1;
    const unit = unitPriceOf(item);
    itemsSum += unit * qty;
    const id = String(item?.product?.id || item?.productId || '');
    const product = (products || []).find((p: any) => String(p?.id) === id);
    if (!product) continue;
    const least = lowestPrice(product);
    // 15% leeway: the shop may have raised the price after this order was placed
    if (least > 0 && unit < least * 0.85) {
      const name = String(product.name || item?.product?.name || 'প্রোডাক্ট');
      out.push(`${name}: অর্ডারে দাম ${taka(unit)}, সাইটে সবচেয়ে কম দাম ${taka(least)}`);
    }
  }

  if (pricesKnown && order.subtotal != null && Math.abs(num(order.subtotal) - itemsSum) > 1) {
    out.push(`প্রোডাক্টগুলোর দাম যোগ করলে ${taka(itemsSum)}, কিন্তু অর্ডারে সাবটোটাল ${taka(num(order.subtotal))}`);
  }

  const discount = num(order.discount);
  const points = num(order.pointsDiscount ?? order.pointsUsed);
  const delivery = num(order.deliveryCharge);
  const expected = itemsSum + delivery - discount - points;
  if (pricesKnown && order.total != null && order.deliveryCharge != null && Math.abs(num(order.total) - expected) > 1) {
    out.push(`হিসাব মেলে না: দাম ${taka(itemsSum)} + ডেলিভারি ${taka(delivery)} − ছাড় ${taka(discount + points)} = ${taka(expected)}, কিন্তু অর্ডারে মোট ${taka(num(order.total))}`);
  }

  const code = String(order.couponCode || '').toUpperCase();
  if (code) {
    const coupon = (coupons || []).find((c) => String(c?.code || '').toUpperCase() === code);
    if (!coupon) {
      out.push(`কুপন ${code} এখন কুপনের তালিকায় নেই (মুছে ফেলা হয়ে থাকলে ঠিক আছে)`);
    } else {
      let covered = 0;
      let percentCut = 0;
      const pct = Math.min(90, Math.max(0, num(coupon.percent)));
      for (const item of items) {
        if (!couponCoversItem(coupon, item)) continue;
        const line = unitPriceOf(item) * (num(item?.quantity) || 1);
        covered += line;
        percentCut += Math.floor((line * pct) / 100);
      }
      const type = discountTypeOf(coupon);
      const most = type === 'percent' ? percentCut : type === 'fixed' ? Math.min(Math.floor(num(coupon.amount)), Math.floor(covered)) : 0;
      if (discount > most + 1) out.push(`কুপন ${code} দিয়ে সর্বোচ্চ ${taka(most)} ছাড় হয়, অর্ডারে ছাড় ${taka(discount)}`);
      if (deliveryTypeOf(coupon) === 'normal' && num(order.couponDeliverySaving) > 0) {
        out.push(`কুপন ${code}-এ ডেলিভারি ছাড় নেই, অথচ অর্ডারে ডেলিভারিতে ${taka(num(order.couponDeliverySaving))} কম ধরা হয়েছে`);
      }
    }
  }
  // A discount without a coupon is one the admin typed in the order editor: nothing to check
  return out;
}
