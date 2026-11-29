import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Archive, CheckCircle2, Copy, MessageSquare, Package, Phone, Search, Send, ShoppingCart, Trash2, X } from 'lucide-react';
import OrderSourceBadge from './OrderSourceBadge';
import toast from 'react-hot-toast';
import { collection, doc, deleteDoc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { formatEnglishDateTime, getProductPath } from '../../utils/helpers';
import { normalizeBdPhone } from '../../utils/courierDisplay';
import IncompleteOrderModal, { CompleteIncompleteOrderPayload } from './IncompleteOrderModal';
import { ARCHIVE_REASON_LABEL, archiveIncomplete, cameBackAfterArchive, isIncompleteArchived, toMs } from '../../utils/incompleteArchive';
import { ArchiveDialog, CustomerHistoryDialog, NoteDialog, NotePreview, RecordActions } from './IncompleteOrderTools';

export function buildCartReminderMessage(order: any, products: any[] = []): string {
  const firstItem = order?.items?.[0];
  const matchedProduct = products.find((p: any) => p.id === firstItem?.id);
  const rawProdName = firstItem?.name || matchedProduct?.name || 'আপনার পছন্দের পণ্য';
  const cleanProdName = rawProdName.length > 30 ? rawProdName.substring(0, 30) + '...' : rawProdName;
  const prodPath = matchedProduct ? getProductPath(matchedProduct) : (firstItem?.id ? `/p/${firstItem.id}` : '');
  const shortUrl = prodPath ? `https://ishopbd.com${prodPath}` : 'https://ishopbd.com';
  const custName =
    order?.name && order?.name !== 'অজ্ঞাত ক্রেতা' && order?.name !== 'অজ্ঞাত কাস্টমার'
      ? `প্রিয় ${order.name}`
      : 'প্রিয় গ্রাহক';

  return `${custName}, আপনি iShop BD-তে "${cleanProdName}" কিনতে চেয়েছিলেন। আপনি কি প্রোডাক্টটি নিতে আগ্রহী? অর্ডারটি সম্পন্ন করতে ভিজিট করুন: ${shortUrl} ধন্যবাদ!`;
}

export interface IncompleteCustomerOrderStatus {
  isSameProduct: boolean;
  matchedOrder: any;
  totalCustomerOrders: number;
  activeOrdersCount: number;
}

function extractTimestampMs(record: any): number | null {
  const raw = record?.createdAt ?? record?.updatedAt ?? record?.timestamp;
  if (!raw) return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw?.seconds === 'number') return raw.seconds * 1000;
  if (typeof raw?.toMillis === 'function') return raw.toMillis();
  const parsed = Date.parse(String(raw));
  return Number.isFinite(parsed) ? parsed : null;
}

export function getIncompleteCustomerOrderStatus(order: any, orderHistory: any[] = []): IncompleteCustomerOrderStatus | null {
  const rawPhone = (order.phone || order.customerPhone || '').trim();
  const cleanDigits = normalizeBdPhone(rawPhone);
  if (!cleanDigits || cleanDigits.length < 6) return null;

  const customerOrders = orderHistory.filter((o: any) => {
    if (!o || o.deleted) return false;
    const oPhone = normalizeBdPhone(o.customerPhone || o.phone || '');
    return oPhone && (oPhone === cleanDigits || oPhone.endsWith(cleanDigits) || cleanDigits.endsWith(oPhone));
  });

  if (customerOrders.length === 0) return null;

  const activeOrders = customerOrders.filter((o: any) => o.status !== 'cancelled');
  if (activeOrders.length === 0) return null;

  const incItemIds = (order.items || []).map((it: any) => String(it.id || it.product?.id || '')).filter(Boolean);
  const incItemNames = (order.items || []).map((it: any) => String(it.name || it.product?.name || '').toLowerCase().trim()).filter(Boolean);
  const incTimeMs = extractTimestampMs(order);

  const sameProductOrder = activeOrders.find((o: any) => {
    const oTimeMs = extractTimestampMs(o);
    // Do not treat historical orders placed long before this incomplete session as "already ordered"
    if (incTimeMs !== null && oTimeMs !== null && oTimeMs < incTimeMs - 12 * 60 * 60 * 1000) {
      return false;
    }
    const oItems = o.items || [];
    return oItems.some((it: any) => {
      const pId = String(it.product?.id || it.id || '');
      const pName = String(it.product?.name || it.name || '').toLowerCase().trim();
      return (pId && incItemIds.includes(pId)) || (pName && incItemNames.some((incName: string) => incName && (pName.includes(incName) || incName.includes(pName))));
    });
  });

  return {
    isSameProduct: Boolean(sameProductOrder),
    matchedOrder: sameProductOrder || activeOrders[0],
    totalCustomerOrders: customerOrders.length,
    activeOrdersCount: activeOrders.length,
  };
}

export interface AdminIncompleteOrdersTabProps {
  incompleteOrders: any[];
  orderHistory?: any[];
  getCustomerStats: (phone: string) => { total: number; delivered: number };
  individualSmsOrder: any;
  setIndividualSmsOrder: (order: any) => void;
  individualSmsMessage: string;
  setIndividualSmsMessage: (msg: string) => void;
  handleSendIndividualSms: () => void;
  isSendingIndividualSms: boolean;
  products?: any[];
  getProductPrice?: (product: any, qty: number) => number;
  courierReports?: Record<string, any>;
  loadingCourierReports?: Record<string, boolean>;
  checkCourierReport?: (phone: string, forceRefresh?: boolean) => void;
  siteConfig?: any;
  onCompleteIncompleteOrder?: (
    incompleteOrder: any,
    payload: CompleteIncompleteOrderPayload,
  ) => Promise<void>;
}

export default function AdminIncompleteOrdersTab({
  incompleteOrders,
  orderHistory = [],
  getCustomerStats,
  individualSmsOrder,
  setIndividualSmsOrder,
  individualSmsMessage,
  setIndividualSmsMessage,
  handleSendIndividualSms,
  isSendingIndividualSms,
  products = [],
  getProductPrice,
  courierReports,
  loadingCourierReports,
  checkCourierReport,
  siteConfig,
  onCompleteIncompleteOrder,
}: AdminIncompleteOrdersTabProps) {
  const [verifyingOrder, setVerifyingOrder] = useState<any | null>(null);
  const [view, setView] = useState<'active' | 'archive'>('active');
  const [noteFor, setNoteFor] = useState<any | null>(null);
  const [archiveFor, setArchiveFor] = useState<any | null>(null);
  const [historyFor, setHistoryFor] = useState<any | null>(null);
  const [archivedList, setArchivedList] = useState<any[] | null>(null);
  const [archiveSearch, setArchiveSearch] = useState('');

  // The archive is loaded only when it is opened
  React.useEffect(() => {
    if (view !== 'archive') return;
    const q = query(collection(db, 'incomplete_orders'), where('archived', '==', true), limit(500));
    return onSnapshot(
      q,
      (snap) => setArchivedList(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))),
      () => setArchivedList([]),
    );
  }, [view]);

  const archivedShown = React.useMemo(() => {
    const term = archiveSearch.trim().toLowerCase();
    const termDigits = term.replace(/\D/g, '');
    return (archivedList || [])
      .filter(isIncompleteArchived)
      .filter((o) => {
        if (!term) return true;
        if (termDigits.length >= 4 && normalizeBdPhone(String(o.phone || '')).includes(termDigits)) return true;
        return [o.name, o.address, o.adminNote, ...(o.items || []).map((i: any) => i.name)]
          .filter(Boolean)
          .some((v: any) => String(v).toLowerCase().includes(term));
      })
      .sort((a, b) => toMs(b.archivedAt) - toMs(a.archivedAt));
  }, [archivedList, archiveSearch]);

  // Automatically filter out phoneless records and records where customer already ordered this product
  const activeIncompleteOrders = incompleteOrders.filter(inc => {
    const rawPhone = (inc.phone || inc.customerPhone || '').trim();
    const cleanDigits = normalizeBdPhone(rawPhone);
    const hasRealPhone = Boolean(
      rawPhone &&
      !rawPhone.includes('কার্টে') &&
      !rawPhone.includes('Cart') &&
      cleanDigits.length >= 6
    );
    if (!hasRealPhone) return false;
    if (isIncompleteArchived(inc)) return false;

    const status = getIncompleteCustomerOrderStatus(inc, orderHistory);
    return !status?.isSameProduct;
  });

  // Phoneless junk is removed; records of customers who already ordered go to the archive
  const archivingRef = React.useRef<Set<string>>(new Set());
  React.useEffect(() => {
    const junkOrAlreadyOrdered = incompleteOrders.filter(inc => {
      const rawPhone = (inc.phone || inc.customerPhone || '').trim();
      const cleanDigits = normalizeBdPhone(rawPhone);
      const hasRealPhone = Boolean(
        rawPhone &&
        !rawPhone.includes('কার্টে') &&
        !rawPhone.includes('Cart') &&
        cleanDigits.length >= 6
      );
      if (!hasRealPhone) return true;

      const status = getIncompleteCustomerOrderStatus(inc, orderHistory);
      return Boolean(status && status.isSameProduct);
    });

    junkOrAlreadyOrdered.forEach((inc) => {
      const rawPhone = (inc.phone || inc.customerPhone || '').trim();
      if (normalizeBdPhone(rawPhone).length < 6 || rawPhone.includes('কার্টে') || rawPhone.includes('Cart')) {
        // No phone number: nothing about the customer to keep
        deleteDoc(doc(db, 'incomplete_orders', inc.id)).catch(() => {});
      } else if (!isIncompleteArchived(inc) && !archivingRef.current.has(inc.id)) {
        // Already ordered: keep the record in the archive for the customer's history
        archivingRef.current.add(inc.id);
        const st = getIncompleteCustomerOrderStatus(inc, orderHistory);
        archiveIncomplete(inc.id, 'ordered', { convertedOrderId: st?.matchedOrder?.id }).catch(() => archivingRef.current.delete(inc.id));
      }
    });
  }, [incompleteOrders, orderHistory]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <ShoppingCart className="text-primary" size={22} /> Incomplete Orders
          </h2>
          <p className="text-xs text-gray-500 font-medium mt-0.5">
            Customers who added items to cart or entered contact details but abandoned checkout.
          </p>
        </div>
        <div className="flex bg-gray-50 border border-gray-200 rounded-xl p-1 w-full sm:w-auto" role="tablist" aria-label="Incomplete orders view">
          {([
            ['active', `চলমান (${activeIncompleteOrders.length})`],
            ['archive', `আর্কাইভ${archivedList ? ` (${archivedList.filter(isIncompleteArchived).length})` : ''}`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => setView(id)}
              className={`flex-1 sm:flex-none justify-center h-9 sm:h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                view === id ? 'bg-gray-900 text-white' : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              {id === 'archive' && <Archive size={13} />}
              {label}
            </button>
          ))}
        </div>
      </div>

      {view === 'archive' && (
        <div className="space-y-3">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={archiveSearch}
              onChange={(e) => setArchiveSearch(e.target.value)}
              placeholder="ফোন নম্বর, নাম বা প্রোডাক্ট দিয়ে খুঁজুন"
              aria-label="আর্কাইভে খুঁজুন"
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-gray-300"
            />
          </div>
          {archivedList === null ? (
            <p className="text-sm text-gray-400 p-6 text-center">লোড হচ্ছে…</p>
          ) : archivedShown.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center">
              <Archive className="mx-auto text-gray-300" size={28} />
              <p className="text-sm font-bold text-gray-600 mt-2">{archiveSearch ? 'কিছু পাওয়া যায়নি' : 'আর্কাইভ খালি'}</p>
              <p className="text-xs text-gray-400 mt-1">চলমান তালিকা থেকে "আর্কাইভ" চাপলে রেকর্ড এখানে জমা থাকবে।</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
              {archivedShown.map((order: any) => {
                const total =
                  order.totalAmount ||
                  order.items?.reduce((sum: number, it: any) => sum + (it.price || 0) * (it.quantity || 1), 0) ||
                  0;
                const name =
                  order.name && order.name !== 'অজ্ঞাত কাস্টমার' && order.name !== 'অজ্ঞাত ক্রেতা' ? order.name : 'Customer';
                const archivedMs = toMs(order.archivedAt);
                return (
                  <div key={order.id} className="tone-neutral tone-card rounded-xl p-3 flex flex-col gap-2">
                    <div className="flex gap-3 items-start">
                      <div className="w-12 h-12 rounded-lg overflow-hidden bg-gray-100 shrink-0">
                        <img loading="lazy" src={order.items?.[0]?.image || '/logo.png'} className="w-full h-full object-cover" alt="" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-gray-800 leading-snug line-clamp-2">
                          {order.items?.map((i: any) => `${i.name || 'Item'} x${i.quantity || 1}`).join(', ') || 'Incomplete Cart'}
                        </p>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          আর্কাইভ: {archivedMs ? new Date(archivedMs).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'}
                        </p>
                      </div>
                      <div className="text-[15px] font-extrabold text-gray-900 price-num shrink-0">৳{Number(total).toLocaleString()}</div>
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[13px] font-bold text-gray-900 truncate">{name}</span>
                          <OrderSourceBadge order={order} />
                        </div>
                        <div className="text-[12px] text-gray-500 price-num select-all">{order.phone}</div>
                      </div>
                      <span className="tone-neutral tone-chip px-2 py-0.5 text-[11px] font-bold shrink-0">
                        {ARCHIVE_REASON_LABEL[order.archiveReason] || 'আর্কাইভ'}
                      </span>
                    </div>
                    <NotePreview order={order} onEdit={() => setNoteFor(order)} />
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <RecordActions order={order} archived onNote={() => setNoteFor(order)} onHistory={() => setHistoryFor(order)} />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`${name} (${order.phone})-এর এই রেকর্ডটা একেবারে মুছে ফেলবেন? পরে আর ফেরত আনা যাবে না।`)) return;
                          try {
                            await deleteDoc(doc(db, 'incomplete_orders', order.id));
                            toast.success('রেকর্ড মুছে ফেলা হয়েছে');
                          } catch (err: any) {
                            toast.error('মোছা যায়নি: ' + (err?.message || ''));
                          }
                        }}
                        className="h-8 px-2.5 rounded-lg bg-gray-100 text-red-500 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                        title="একেবারে মুছে ফেলুন"
                      >
                        <Trash2 size={13} /> মুছুন
                      </button>
                      <span className="flex-1" />
                      {onCompleteIncompleteOrder && order.archiveReason !== 'ordered' && (
                        <button
                          type="button"
                          onClick={() => setVerifyingOrder(order)}
                          className="h-8 px-3 rounded-lg bg-primary text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 size={14} /> অর্ডার করুন
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {view === 'active' && (
      <div>
        {activeIncompleteOrders.length === 0 ? (
          <div className="p-10 lg:p-16 text-center text-gray-400 bg-white rounded-2xl border border-gray-200 lg:border-0">
            <div className="w-16 h-16 rounded-full bg-gray-50 flex items-center justify-center mx-auto mb-3">
              <ShoppingCart className="text-gray-300" size={32} />
            </div>
            <h3 className="text-base font-bold text-gray-600">No Incomplete Orders</h3>
            <p className="text-xs text-gray-400 mt-1">
              When someone adds items to cart or enters their contact, they will appear here instantly.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile View for Incomplete Orders */}
            <div className="lg:hidden space-y-2.5">
              {activeIncompleteOrders.map((order: any) => {
                const rawPhone = (order.phone || order.customerPhone || '').trim();
                const hasRealPhone =
                  rawPhone && !rawPhone.includes('কার্টে') && !rawPhone.includes('Cart') && rawPhone.length >= 6;
                const cleanDigits = rawPhone.replace(/\D/g, '');
                const waPhone = cleanDigits.startsWith('88')
                  ? cleanDigits
                  : cleanDigits.startsWith('01')
                  ? '88' + cleanDigits
                  : cleanDigits;
                const totalAmt =
                  order.totalAmount ||
                  order.items?.reduce((sum: number, it: any) => sum + (it.price || 0) * (it.quantity || 1), 0) ||
                  0;
                const customerName =
                  order.name && order.name !== 'অজ্ঞাত কাস্টমার' && order.name !== 'অজ্ঞাত ক্রেতা'
                    ? order.name
                    : hasRealPhone
                    ? 'Customer'
                    : 'Guest Shopper';
                const itemImage = order.items?.[0]?.image || order.items?.[0]?.product?.image || '/logo.png';
                const itemsTitle =
                  order.items?.map((i: any) => `${i.name || i.product?.name || 'Item'} x${i.quantity || 1}`).join(', ') ||
                  'Incomplete Cart';
                const fullAddress = [order.address, order.thana, order.district].filter(Boolean).join(', ');
                const stats = hasRealPhone ? getCustomerStats(rawPhone) : { total: 0, delivered: 0 };

                const sourceLabel =
                  order.type === 'cart_checkout' ? 'Cart Checkout' : order.type === 'inline_checkout' ? 'Product Page' : 'Landing Page';
                const statusInfo = getIncompleteCustomerOrderStatus(order, orderHistory);
                const savedAt = order.updatedAt || order.createdAt || order.date;
                const savedDate = savedAt?.seconds ? new Date(savedAt.seconds * 1000) : savedAt ? new Date(savedAt) : null;

                return (
                  <div key={order.id} className="tone-neutral tone-card rounded-xl p-3 flex flex-col gap-2">
                    {/* Row 1: photo + cart + amount */}
                    <div className="flex gap-3 items-start">
                      <div className="w-14 h-14 rounded-lg overflow-hidden bg-gray-100 shrink-0">
                        <img loading="lazy" src={itemImage} className="w-full h-full object-cover" alt="" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-gray-800 leading-snug line-clamp-2" title={itemsTitle}>
                          {itemsTitle}
                        </p>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          {sourceLabel}
                          {savedDate && !isNaN(savedDate.getTime())
                            ? ` · ${savedDate.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`
                            : ''}
                        </p>
                      </div>
                      <div className="text-[15px] font-extrabold text-gray-900 price-num shrink-0">৳{Number(totalAmt).toLocaleString()}</div>
                    </div>

                    {/* Row 2: customer + verify button */}
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[13px] font-bold text-gray-900 truncate" title={customerName}>{customerName}</span>
                          <OrderSourceBadge order={order} />
                        </div>
                        <div className="text-[12px] text-gray-500 price-num select-all">{hasRealPhone ? rawPhone : 'No phone provided'}</div>
                        <div className="text-[11px] text-gray-400 font-bold">
                          অর্ডার {stats.total || 0} · ডেলিভারি {stats.delivered || 0}
                        </div>
                      </div>
                      {onCompleteIncompleteOrder && (
                        <button
                          type="button"
                          onClick={() => setVerifyingOrder(order)}
                          className="h-8 px-3 rounded-lg bg-primary text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                          title="Verify & Place Order"
                        >
                          <CheckCircle2 size={14} /> Verify &amp; Order
                        </button>
                      )}
                    </div>

                    {/* Row 3: address */}
                    <div className="text-[12px] text-gray-500 truncate -mt-1" title={fullAddress}>
                      {fullAddress || 'No address entered'}
                    </div>

                    {cameBackAfterArchive(order) && (
                      <div className="tone-processing tone-chip px-2.5 py-1 text-[11px] font-bold">
                        আর্কাইভ করার পর কাস্টমার আবার এসেছেন ({ARCHIVE_REASON_LABEL[order.archiveReason] || 'আর্কাইভ'})
                      </div>
                    )}
                    <NotePreview order={order} onEdit={() => setNoteFor(order)} />

                    {/* Already ordered? */}
                    {statusInfo && (
                      <div
                        className={`${statusInfo.isSameProduct ? 'tone-delivered' : 'tone-returned'} tone-chip flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] font-bold`}
                      >
                        <span className="min-w-0">
                          {statusInfo.isSameProduct
                            ? `এই প্রোডাক্ট ইতোমধ্যে অর্ডার হয়েছে (#${String(statusInfo.matchedOrder?.id || '').slice(-6).toUpperCase()})`
                            : `অন্য একটি অর্ডার আছে (#${String(statusInfo.matchedOrder?.id || '').slice(-6).toUpperCase()})`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setArchiveFor(order)}
                          className="shrink-0 text-gray-700 font-bold px-2 py-0.5 rounded-md bg-gray-100 cursor-pointer"
                        >
                          আর্কাইভ
                        </button>
                      </div>
                    )}

                    {/* Row 4: note, history, archive + contact, all on one line */}
                    <div className="flex items-center gap-1.5">
                      <RecordActions
                        order={order}
                        onNote={() => setNoteFor(order)}
                        onHistory={() => setHistoryFor(order)}
                        onArchive={() => setArchiveFor(order)}
                      />
                      <span className="flex-1" />
                      {hasRealPhone && (
                        <a
                          href={`https://wa.me/${waPhone}?text=${encodeURIComponent(buildCartReminderMessage(order, products))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-8 h-8 flex items-center justify-center bg-gray-100 text-gray-700 rounded-lg hover:text-gray-900 transition-colors shrink-0"
                          title="WhatsApp-এ রিমাইন্ডার পাঠান"
                          aria-label="WhatsApp রিমাইন্ডার"
                        >
                          <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
                                </svg>
                        </a>
                      )}
                      {hasRealPhone && (
                        <a
                          href={`tel:${cleanDigits}`}
                          className="w-8 h-8 flex items-center justify-center bg-gray-100 text-gray-700 rounded-lg hover:text-gray-900 transition-colors"
                          title="Call"
                          aria-label="Call"
                        >
                          <Phone size={14} />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop View Table for Incomplete Orders */}
            <div className="hidden lg:block overflow-x-auto bg-white rounded-2xl shadow-sm border border-gray-200/80">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50/80 border-b border-gray-200 text-gray-500 font-bold uppercase tracking-wider">
                    <th className="p-4">Customer &amp; Mobile</th>
                    <th className="p-4">Cart Items</th>
                    <th className="p-4">Source (Step)</th>
                    <th className="p-4 text-right">Total Amount</th>
                    <th className="p-4">Date &amp; Time</th>
                    <th className="p-4 text-center">Contact &amp; Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-medium">
                  {activeIncompleteOrders.map((order: any) => {
                    const rawPhone = (order.phone || order.customerPhone || '').trim();
                    const hasRealPhone =
                      rawPhone && !rawPhone.includes('কার্টে') && !rawPhone.includes('Cart') && rawPhone.length >= 6;
                    const cleanDigits = rawPhone.replace(/\D/g, '');
                    const waPhone = cleanDigits.startsWith('88')
                      ? cleanDigits
                      : cleanDigits.startsWith('01')
                      ? '88' + cleanDigits
                      : cleanDigits;
                    const totalAmt =
                      order.totalAmount ||
                      order.items?.reduce((sum: number, it: any) => sum + (it.price || 0) * (it.quantity || 1), 0) ||
                      0;

                    return (
                      <tr key={order.id} className="hover:bg-red-50/20 transition-colors">
                        <td className="p-4">
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5">
                            <span className="font-bold text-gray-900 text-sm">
                                {order.name && order.name !== 'অজ্ঞাত কাস্টমার' && order.name !== 'অজ্ঞাত ক্রেতা'
                                  ? order.name
                                  : hasRealPhone
                                  ? 'Customer (Unnamed)'
                                  : 'Guest Shopper'}
                              </span>
                              <OrderSourceBadge order={order} />
                            </div>
                            {hasRealPhone ? (
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-emerald-700 font-mono font-black text-sm bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/60 select-all">
                                  {rawPhone}
                                </span>
                                <button
                                  onClick={() => {
                                    navigator.clipboard.writeText(rawPhone);
                                    toast.success('Phone number copied!');
                                  }}
                                  className="p-1 text-gray-400 hover:text-gray-700 rounded hover:bg-gray-100"
                                  title="Copy Phone Number"
                                >
                                  <Copy size={13} />
                                </button>
                              </div>
                            ) : (
                              <span className="text-gray-400 text-xs italic">
                                Items in cart (No phone provided)
                              </span>
                            )}
                            {(order.district || order.thana || order.address) && (
                              <span className="text-[11px] text-gray-500 mt-1 max-w-xs truncate">
                                📍 {[order.address, order.thana, order.district].filter(Boolean).join(', ')}
                              </span>
                            )}
                            {(() => {
                              const orderStatusInfo = getIncompleteCustomerOrderStatus(order, orderHistory);
                              if (!orderStatusInfo) return null;
                              return (
                                <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold mt-1.5 border w-fit ${
                                  orderStatusInfo.isSameProduct
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                    : 'bg-amber-50 text-amber-800 border-amber-300'
                                }`}>
                                  <span>
                                    {orderStatusInfo.isSameProduct
                                      ? `✅ অলরেডি এই প্রোডাক্ট অর্ডার করেছেন (#${String(orderStatusInfo.matchedOrder?.id || '').slice(-6).toUpperCase()})`
                                      : `⚠️ কাস্টমারের অন্য অর্ডার রয়েছে (#${String(orderStatusInfo.matchedOrder?.id || '').slice(-6).toUpperCase()})`}
                                  </span>
                                </div>
                              );
                            })()}
                            {cameBackAfterArchive(order) && (
                              <span className="tone-processing tone-chip px-2 py-0.5 text-[11px] font-bold mt-1.5 w-fit">
                                আর্কাইভের পর আবার এসেছেন
                              </span>
                            )}
                            <div className="mt-2 max-w-xs space-y-1.5">
                              <NotePreview order={order} onEdit={() => setNoteFor(order)} />
                              <RecordActions
                                order={order}
                                onNote={() => setNoteFor(order)}
                                onHistory={() => setHistoryFor(order)}
                                onArchive={() => setArchiveFor(order)}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="p-4 max-w-xs">
                          <div className="space-y-1.5">
                            {order.items?.map((item: any, idx: number) => (
                              <div
                                key={idx}
                                className="flex items-center gap-2.5 bg-gray-50/80 p-1.5 rounded-xl border border-gray-100"
                              >
                                {item.image ? (
                                  <img
                                    loading="lazy"
                                    src={item.image}
                                    alt={item.name}
                                    className="w-9 h-9 rounded-lg object-cover bg-white shrink-0 border border-gray-200"
                                  />
                                ) : (
                                  <div className="w-9 h-9 rounded-lg bg-gray-200 flex items-center justify-center shrink-0">
                                    <Package size={16} className="text-gray-400" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-gray-800 truncate">{item.name}</p>
                                  <p className="text-[11px] text-gray-500">
                                    <span className="text-gray-700 font-bold">৳{item.price}</span> × {item.quantity || 1}
                                    {(item.color || item.size) && (
                                      <span className="text-gray-400 ml-1">
                                        ({[item.color, item.size].filter(Boolean).join(', ')})
                                      </span>
                                    )}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="p-4">
                          <span className="tone-neutral tone-chip inline-block whitespace-nowrap px-2 py-0.5 text-[10px] font-bold">
                            {order.type === 'cart_checkout'
                              ? 'Cart Checkout'
                              : order.type === 'inline_checkout'
                              ? 'Product Page'
                              : 'Landing Page'}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <span className="font-black text-sm text-gray-900">
                            ৳{Number(totalAmt).toLocaleString()}
                          </span>
                        </td>
                        <td className="p-4 text-gray-500 whitespace-nowrap text-xs">
                          {(() => {
                            const raw = order.date || order.updatedAt || order.createdAt;
                            const d = raw?.seconds ? new Date(raw.seconds * 1000) : typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(raw) ? new Date(raw) : null;
                            if (!d || isNaN(d.getTime())) return formatEnglishDateTime(raw);
                            return (
                              <>
                                <div className="font-semibold text-gray-700">{d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                                <div className="text-[11px] text-gray-500">{d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</div>
                              </>
                            );
                          })()}
                        </td>
                        <td className="p-4">
                          <div className="flex items-center justify-center gap-1.5 flex-wrap" onClick={(e) => e.stopPropagation()}>
                            {onCompleteIncompleteOrder && (
                              <button
                                type="button"
                                onClick={() => setVerifyingOrder(order)}
                                className="inline-flex items-center justify-center gap-1 bg-indigo-600 text-white px-2.5 py-1.5 rounded-xl text-xs font-bold hover:bg-indigo-700 transition-all shadow-xs shadow-indigo-600/20 active:scale-95 cursor-pointer"
                                title="Verify, Edit & Place Order"
                              >
                                <CheckCircle2 size={13} /> Verify &amp; Order
                              </button>
                            )}
                            {hasRealPhone ? (
                              <>
                                <a
                                  href={`tel:${cleanDigits}`}
                                  className="inline-flex items-center justify-center gap-1 bg-emerald-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold hover:bg-emerald-700 transition-all shadow-xs shadow-emerald-600/20 active:scale-95"
                                  title="Call Directly"
                                >
                                  <Phone size={13} /> Call
                                </a>

                                <a
                                  href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                                    buildCartReminderMessage(order, products)
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center justify-center gap-1 bg-green-500 text-white px-2.5 py-1.5 rounded-xl text-xs font-bold hover:bg-green-600 transition-all shadow-xs shadow-green-500/20 active:scale-95"
                                  title="Message on WhatsApp"
                                >
                                  <MessageSquare size={13} /> WA
                                </a>

                                <div className="relative">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setIndividualSmsOrder(individualSmsOrder?.id === order.id ? null : order);
                                      setIndividualSmsMessage(buildCartReminderMessage(order, products));
                                    }}
                                    className={`inline-flex items-center justify-center gap-1 text-white px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all shadow-xs ${
                                      individualSmsOrder?.id === order.id
                                        ? 'bg-purple-600 shadow-purple-600/20'
                                        : 'bg-purple-500 hover:bg-purple-600 shadow-purple-500/20'
                                    }`}
                                    title="Send SMS"
                                  >
                                    <Send size={13} /> SMS
                                  </button>

                                  <AnimatePresence>
                                    {individualSmsOrder?.id === order.id && (
                                      <motion.div
                                        initial={{ opacity: 0, scale: 0.95, y: -10 }}
                                        animate={{ opacity: 1, scale: 1, y: 0 }}
                                        exit={{ opacity: 0, scale: 0.95, y: -10 }}
                                        className="absolute top-[120%] right-0 bg-white rounded-2xl w-80 shadow-2xl border border-gray-200 z-[200] origin-top-right cursor-default text-left p-4"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <div className="flex justify-between items-center mb-2 pb-2 border-b border-gray-100">
                                          <p className="text-xs text-gray-500 font-medium">
                                            Recipient: <span className="font-bold text-gray-800 font-mono">{rawPhone}</span>
                                          </p>
                                          <button
                                            onClick={() => setIndividualSmsOrder(null)}
                                            className="text-gray-400 hover:text-red-500 p-1"
                                          >
                                            <X size={15} />
                                          </button>
                                        </div>
                                        <textarea
                                          value={individualSmsMessage}
                                          onChange={(e) => setIndividualSmsMessage(e.target.value)}
                                          placeholder="Type SMS message..."
                                          rows={3}
                                          className="w-full p-2.5 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none mb-3 font-medium outline-none"
                                        />
                                        <button
                                          onClick={handleSendIndividualSms}
                                          disabled={isSendingIndividualSms || !individualSmsMessage.trim()}
                                          className="bg-purple-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-purple-700 disabled:opacity-50 transition-all active:scale-95 w-full shadow-md shadow-purple-600/20"
                                        >
                                          {isSendingIndividualSms ? (
                                            'Sending...'
                                          ) : (
                                            <>
                                              <Send size={13} /> Send SMS
                                            </>
                                          )}
                                        </button>
                                      </motion.div>
                                    )}
                                  </AnimatePresence>
                                </div>
                              </>
                            ) : (
                              <span className="text-[11px] text-gray-400 italic">No phone</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      )}

      {noteFor && <NoteDialog order={noteFor} onClose={() => setNoteFor(null)} />}
      {archiveFor && <ArchiveDialog order={archiveFor} onClose={() => setArchiveFor(null)} />}
      {historyFor && (
        <CustomerHistoryDialog
          order={historyFor}
          orderHistory={orderHistory}
          onClose={() => setHistoryFor(null)}
          onOpenRecord={(rec) => {
            setHistoryFor(null);
            setNoteFor(rec);
          }}
        />
      )}

      {verifyingOrder && onCompleteIncompleteOrder && (
        <IncompleteOrderModal
          order={verifyingOrder}
          onClose={() => setVerifyingOrder(null)}
          products={products}
          getProductPrice={getProductPrice}
          getCustomerStats={getCustomerStats}
          courierReports={courierReports}
          loadingCourierReports={loadingCourierReports}
          checkCourierReport={checkCourierReport}
          siteConfig={siteConfig}
          onCompleteOrder={onCompleteIncompleteOrder}
        />
      )}
    </div>
  );
}
