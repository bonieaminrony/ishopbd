import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import {
  getPaymentInfo,
  paymentShortLabel,
  PAID_VIA,
  PAID_VIA_LABEL,
  PAYMENT_STATE_LABEL,
  PaidVia,
  PaymentState,
  PaymentUpdate,
} from '../../utils/paymentStatus';

// Payment state badge + editor for the admin order screens.
// The badge colour shows what is left to collect; the editor sets state, method and amount together.

const PAY_TONE: Record<PaymentState, string> = {
  cod: 'tone-neutral',
  partial: 'tone-processing',
  paid: 'tone-confirmed',
  due: 'tone-cancelled',
};

const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-US')}`;

const isPosOrder = (order: any) =>
  Boolean(order?.isOffline) || String(order?.source || order?.orderSource || '').toLowerCase().includes('pos');

interface EditorProps {
  order: any;
  onSave: (update: PaymentUpdate) => Promise<void> | void;
  onCancel?: () => void;
}

export function PaymentEditor({ order, onSave, onCancel }: EditorProps) {
  const info = useMemo(() => getPaymentInfo(order), [order]);
  const [state, setState] = useState<PaymentState>(info.state);
  const [via, setVia] = useState<PaidVia>(info.via || 'bkash');
  const [amount, setAmount] = useState<string>(info.paid > 0 && info.paid < info.total ? String(info.paid) : '');
  const [transId, setTransId] = useState<string>(order?.transId && order.transId !== 'N/A' ? String(order.transId) : '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setState(info.state);
    setVia(info.via || 'bkash');
    setAmount(info.paid > 0 && info.paid < info.total ? String(info.paid) : '');
  }, [info.state, info.via, info.paid, info.total]);

  const states: PaymentState[] = isPosOrder(order) || info.state === 'due' ? ['cod', 'partial', 'paid', 'due'] : ['cod', 'partial', 'paid'];
  const methods: PaidVia[] = info.via && !PAID_VIA.includes(info.via) ? [...PAID_VIA, info.via] : PAID_VIA;
  const needsAmount = state === 'partial' || state === 'due';
  const paidNum = Math.max(0, Number(amount) || 0);
  const remaining = state === 'paid' ? 0 : state === 'cod' ? info.total : Math.max(0, info.total - paidNum);
  const amountError =
    state === 'partial' && (paidNum <= 0 || paidNum >= info.total)
      ? `০ থেকে ${tk(info.total)} এর মধ্যে লিখুন`
      : state === 'due' && paidNum >= info.total
        ? `${tk(info.total)} এর কম লিখুন`
        : '';

  const save = async () => {
    if (amountError || saving) return;
    setSaving(true);
    try {
      await onSave({
        state,
        via: state === 'cod' || (state === 'due' && paidNum === 0) ? null : via,
        paidAmount: needsAmount ? paidNum : undefined,
        transId: state !== 'cod' && via !== 'cash' ? transId : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const chip = (active: boolean) =>
    `h-9 px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
      active ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
    }`;

  return (
    <div className="space-y-3">
      <div>
        <p className="text-[11px] font-bold text-gray-500 mb-1.5">পেমেন্টের অবস্থা</p>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="পেমেন্টের অবস্থা">
          {states.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={state === s} onClick={() => setState(s)} className={chip(state === s)}>
              {PAYMENT_STATE_LABEL[s]}
            </button>
          ))}
        </div>
      </div>

      {state !== 'cod' && (state !== 'due' || paidNum > 0) && (
        <div>
          <p className="text-[11px] font-bold text-gray-500 mb-1.5">টাকা এসেছে</p>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="টাকা এসেছে">
            {methods.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={via === m} onClick={() => setVia(m)} className={chip(via === m)}>
                {PAID_VIA_LABEL[m]}
              </button>
            ))}
          </div>
        </div>
      )}

      {needsAmount && (
        <div>
          <label htmlFor="pay-amount" className="text-[11px] font-bold text-gray-500 mb-1.5 block">
            {state === 'partial' ? 'কত টাকা পেইড' : 'এখন কত টাকা দিয়েছে'}
          </label>
          <input
            id="pay-amount"
            type="number"
            inputMode="numeric"
            min={0}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
            className="w-full h-10 px-3 rounded-lg text-sm font-bold bg-white border border-gray-200 outline-none focus:ring-2 focus:ring-gray-300"
          />
          {amountError && <p className="text-[11px] font-bold text-rose-500 mt-1">{amountError}</p>}
        </div>
      )}

      {state !== 'cod' && via !== 'cash' && (state !== 'due' || paidNum > 0) && (
        <div>
          <label htmlFor="pay-trx" className="text-[11px] font-bold text-gray-500 mb-1.5 block">
            ট্রানজেকশন আইডি (ঐচ্ছিক)
          </label>
          <input
            id="pay-trx"
            type="text"
            value={transId}
            onChange={(e) => setTransId(e.target.value)}
            placeholder="TrxID"
            className="w-full h-10 px-3 rounded-lg text-sm font-bold bg-white border border-gray-200 outline-none focus:ring-2 focus:ring-gray-300"
          />
        </div>
      )}

      <div className="rounded-lg bg-gray-50 border border-gray-200 px-3 py-2 text-xs font-bold text-gray-700 flex flex-wrap gap-x-4 gap-y-1">
        <span>মোট {tk(info.total)}</span>
        <span>পেইড {tk(state === 'paid' ? info.total : state === 'cod' ? 0 : paidNum)}</span>
        <span>{state === 'due' ? 'বাকি' : 'কুরিয়ার নেবে'} {tk(remaining)}</span>
      </div>

      <div className="flex gap-2 pt-1">
        {onCancel && (
          <button type="button" onClick={onCancel} className="flex-1 h-10 rounded-lg text-sm font-bold bg-gray-100 text-gray-700 cursor-pointer">
            বাতিল
          </button>
        )}
        <button
          type="button"
          onClick={save}
          disabled={Boolean(amountError) || saving}
          className="flex-1 h-10 rounded-lg text-sm font-bold bg-gray-900 text-white disabled:opacity-50 cursor-pointer"
        >
          {saving ? 'সেভ হচ্ছে…' : 'পেমেন্ট সেভ করুন'}
        </button>
      </div>
    </div>
  );
}

interface BadgeProps {
  order: any;
  onSave: (update: PaymentUpdate) => Promise<void> | void;
  className?: string;
}

/** Small coloured chip; tap to change the payment in a popup. */
export function PaymentBadge({ order, onSave, className = '' }: BadgeProps) {
  const [open, setOpen] = useState(false);
  const info = getPaymentInfo(order);
  const title =
    info.state === 'partial'
      ? `পেইড ${tk(info.paid)} · কুরিয়ার নেবে ${tk(info.remaining)}`
      : info.state === 'due'
        ? `বাকি ${tk(info.remaining)}`
        : info.state === 'paid'
          ? 'পুরো টাকা পেইড'
          : 'ক্যাশ অন ডেলিভারি';
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        title={title}
        aria-label={`পেমেন্ট: ${paymentShortLabel(info)}. বদলাতে চাপুন`}
        className={`${PAY_TONE[info.state]} tone-chip inline-flex items-center h-8 px-2.5 text-[11px] font-bold whitespace-nowrap cursor-pointer ${className}`}
      >
        {paymentShortLabel(info)}
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-[700] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-label="পেমেন্ট"
              className="w-full sm:max-w-sm bg-white rounded-t-2xl sm:rounded-2xl border border-gray-200 p-4 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-sm font-black text-gray-900">পেমেন্ট</p>
                  <p className="text-[11px] font-bold text-gray-500">
                    #{order?.shortId || String(order?.orderId || order?.id || '').slice(-6)} · {order?.customerName || ''}
                  </p>
                </div>
                <button type="button" onClick={() => setOpen(false)} aria-label="বন্ধ করুন" className="w-8 h-8 flex items-center justify-center rounded-lg bg-gray-100 text-gray-600 cursor-pointer">
                  <X size={16} />
                </button>
              </div>
              <PaymentEditor
                order={order}
                onCancel={() => setOpen(false)}
                onSave={(u) => {
                  // The list updates at once; the save finishes in the background.
                  void onSave(u);
                  setOpen(false);
                }}
              />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** Line next to the badge in the order details; adds what the badge does not show. */
export function paymentSummaryText(order: any): string {
  const i = getPaymentInfo(order);
  const via = i.via ? ` (${PAID_VIA_LABEL[i.via]})` : '';
  switch (i.state) {
    case 'cod':
      return `কুরিয়ার নেবে ${tk(i.total)}`;
    case 'paid':
      return `কুরিয়ার নেবে ৳0`;
    case 'partial':
      return `${PAID_VIA_LABEL[i.via || 'cash']}-এ পেইড · কুরিয়ার নেবে ${tk(i.remaining)}`;
    case 'due':
      return i.paid > 0 ? `পেইড ${tk(i.paid)}${via}` : 'এখনো কিছু দেয়নি';
  }
}
