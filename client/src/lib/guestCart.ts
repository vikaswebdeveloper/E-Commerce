/** A signed-out shopper's cart. Only product / variant ids and quantities are kept (prices always come from the server). */
const KEY = 'guest-cart';
export type GuestLine = { productId: string; variantId: string | null; quantity: number };

export function readGuestCart(): GuestLine[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v)
      ? v
          .filter((x) => x && typeof x.productId === 'string' && Number.isInteger(x.quantity) && x.quantity > 0)
          .slice(0, 20)
          .map((x) => ({ productId: x.productId, variantId: typeof x.variantId === 'string' ? x.variantId : null, quantity: Math.min(x.quantity, 20) }))
      : [];
  } catch {
    return [];
  }
}

export function writeGuestCart(lines: GuestLine[]) {
  try {
    if (lines.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    /* storage blocked: the cart then only lives until the page closes */
  }
}

export const sameLine = (a: { productId: string; variantId: string | null }, b: { productId: string; variantId: string | null }) =>
  a.productId === b.productId && (a.variantId ?? null) === (b.variantId ?? null);
