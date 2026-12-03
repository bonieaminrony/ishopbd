// Website orders go through the server (api/place-order.php), which checks every price
// against the shop's own before saving. See that file for what is checked.

/** The server refused the order; `message` is a Bangla reason to show the customer. */
export class OrderRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrderRejectedError';
  }
}

/** Turns an order into plain JSON: drops Firestore placeholders (createdAt) and empty values. */
export function orderPayload(order: Record<string, any>): Record<string, any> {
  const { createdAt, ...rest } = order || {};
  return JSON.parse(JSON.stringify(rest));
}

/**
 * Sends the order to the server. Returns the saved order's id, or null when the server could
 * not be reached (the caller may then save it the old way). Throws OrderRejectedError when the
 * server checked the order and refused it.
 */
export async function placeOrderOnServer(
  orderId: string | null,
  order: Record<string, any>,
  getIdToken?: () => Promise<string | null | undefined>,
): Promise<string | null> {
  let token: string | null | undefined = null;
  try {
    token = getIdToken ? await getIdToken() : null;
  } catch {}
  let res: Response;
  try {
    res = await fetch('/api/place-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ orderId, order: orderPayload(order) }),
    });
  } catch {
    return null;
  }
  const data: any = await res.json().catch(() => null);
  if (res.ok && data?.success && data.id) return String(data.id);
  if (data && data.success === false && res.status >= 400 && res.status < 500 && res.status !== 404 && res.status !== 405) {
    throw new OrderRejectedError(String(data.error || 'অর্ডারটি সেভ করা যায়নি'));
  }
  return null;
}
