import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Coupon } from './coupons';

/** The private (admin only) coupon list in admin_config/coupons, live; null until it has loaded (or when it cannot be read). */
export function useAdminCoupons(enabled = true): Coupon[] | null {
  const [list, setList] = useState<Coupon[] | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    try {
      return onSnapshot(
        doc(db, 'admin_config', 'coupons'),
        (snap) => {
          const data: any = snap.exists() ? snap.data() : null;
          setList(Array.isArray(data?.list) ? data.list : []);
        },
        () => {},
      );
    } catch {
      return undefined;
    }
  }, [enabled]);
  return list;
}
