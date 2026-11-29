import React from 'react';
import { getOrderSource, OrderSourceKey } from '../../utils/orderSource';

// Small text badge (no brand logos): the colour hints at the channel, the text says it.
const TONE: Record<OrderSourceKey, string> = {
  facebook: 'bg-[#1877f2] text-white',
  messenger: 'bg-[#0084ff] text-white',
  instagram: 'bg-[#d62976] text-white',
  tiktok: 'bg-black text-white ring-1 ring-white/30',
  youtube: 'bg-[#ff0000] text-white',
  google: 'bg-white text-gray-900 ring-1 ring-gray-300',
  whatsapp: 'bg-[#25d366] text-white',
  imo: 'bg-[#0a74da] text-white',
  phone: 'bg-gray-200 text-gray-800',
  pos: 'bg-gray-200 text-gray-800',
};

export default function OrderSourceBadge({ order }: { order: any }) {
  const src = getOrderSource(order);
  if (!src) return null;
  return (
    <span
      className={`inline-flex items-center h-[18px] px-1.5 rounded-full text-[9.5px] font-black leading-none tracking-wide shrink-0 ${TONE[src.key]}`}
      title={`অর্ডার এসেছে: ${src.label}`}
      aria-label={`অর্ডার এসেছে: ${src.label}`}
    >
      {src.short}
    </span>
  );
}
