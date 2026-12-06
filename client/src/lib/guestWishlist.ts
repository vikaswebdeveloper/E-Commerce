/** Favourites kept by a signed-out shopper (product ids only). Merged into the account when they sign in. */
const KEY = 'guest-wishlist';
const MAX = 48;

export function readGuestWish(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && x.length <= 40))].slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function writeGuestWish(ids: string[]) {
  try {
    if (ids.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(ids.slice(0, MAX)));
  } catch {
    /* storage blocked: favourites then only live until the page closes */
  }
}
