import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { Icon } from '../components/icons';
import { readGuestWish, writeGuestWish } from '../lib/guestWishlist';
import { readGuestCart, sameLine, writeGuestCart, type GuestLine } from '../lib/guestCart';

export type User = { id: string; name: string; email: string; role: 'CUSTOMER' | 'ADMIN'; createdAt?: string; emailVerified: boolean; totpEnabled: boolean };
export type CartItem = {
  id: string; productId: string; variantId: string | null; variantLabel: string | null; quantity: number; available: boolean;
  product: { id: string; name: string; slug: string; price: number; mrp: number; stock: number; images: string[] };
};
export type Cart = { items: CartItem[]; subtotal: number; count: number };
type Toast = { id: number; msg: string; type: 'ok' | 'err' };

type Ctx = {
  user: User | null;
  loading: boolean;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
  cart: Cart;
  /** True until the signed-in user's cart has been fetched (so pages show a skeleton, not a false "empty cart"). */
  cartLoading: boolean;
  refreshCart: () => Promise<void>;
  setCart: (c: Cart) => void;
  /** Adds to the cart (asks to sign in first if needed) and opens the mini-cart. */
  addToCart: (productId: string, quantity?: number, opts?: { openDrawer?: boolean; variantId?: string | null }) => Promise<boolean>;
  /** Changes the quantity of one cart line (works for members and for guests). */
  updateItem: (item: Pick<CartItem, 'productId' | 'variantId'>, quantity: number) => Promise<void>;
  removeItem: (item: Pick<CartItem, 'productId' | 'variantId'>) => Promise<void>;
  cartOpen: boolean;
  setCartOpen: (o: boolean) => void;
  wishlist: Set<string>;
  toggleWish: (productId: string) => Promise<boolean>;
  toast: (msg: string, type?: 'ok' | 'err') => void;
};

const empty: Cart = { items: [], subtotal: 0, count: 0 };
const AppCtx = createContext<Ctx>(null as any);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }: { children: ReactNode }) {
  const nav = useNavigate();
  const loc = useLocation();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState<Cart>(empty);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartUserId, setCartUserId] = useState<string | null>(null);
  const [guestReady, setGuestReady] = useState(false);
  const [wishlist, setWishlist] = useState<Set<string>>(() => new Set(readGuestWish()));
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((msg: string, type: 'ok' | 'err' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  const refreshCart = useCallback(async () => {
    try {
      setCart(await api.get('/api/cart'));
    } catch {
      setCart(empty);
    }
  }, []);

  useEffect(() => {
    api.get('/api/auth/me').then((r) => setUser(r.user)).catch(() => setUser(null)).finally(() => setLoading(false));
  }, []);

  /** Prices and stock-checks the browser-held guest cart on the server. */
  const quoteGuest = useCallback(async (lines: GuestLine[]) => {
    if (lines.length === 0) return setCart(empty);
    try {
      const q: Cart = await api.post('/api/cart/quote', { items: lines });
      setCart(q);
      // Drop lines the server no longer sells, so the stored cart does not keep ghosts.
      const kept = lines.filter((l) => q.items.some((i) => sameLine(i, l)));
      if (kept.length !== lines.length) writeGuestCart(kept);
    } catch {
      setCart(empty);
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      setWishlist(new Set(readGuestWish()));
      setCartUserId(null);
      setGuestReady(false);
      quoteGuest(readGuestCart()).finally(() => setGuestReady(true));
      return;
    }
    // Signing in: move whatever the visitor had in their guest cart into their account cart.
    const pending = readGuestCart();
    (async () => {
      for (const l of pending) await api.post('/api/cart', l).catch(() => undefined);
      writeGuestCart([]);
      await refreshCart();
      setCartUserId(user.id);
    })();
    // Same for favourites saved while signed out.
    const favs = readGuestWish();
    (async () => {
      for (const id of favs) await api.post(`/api/wishlist/${id}`).catch(() => undefined);
      writeGuestWish([]);
      api.get('/api/wishlist').then((r) => setWishlist(new Set(r.items.map((i: any) => i.product.id)))).catch(() => undefined);
    })();
  }, [user, loading, refreshCart, quoteGuest]);

  // Close the mini-cart whenever the page changes.
  useEffect(() => {
    setCartOpen(false);
  }, [loc.pathname]);

  const logout = useCallback(async () => {
    await api.post('/api/auth/logout').catch(() => undefined);
    setUser(null);
  }, []);

  const addToCart = useCallback(
    async (productId: string, quantity = 1, opts: { openDrawer?: boolean; variantId?: string | null } = {}) => {
      const variantId = opts.variantId ?? null;
      try {
        if (!user) {
          const lines = readGuestCart();
          const at = lines.findIndex((l) => sameLine(l, { productId, variantId }));
          if (at >= 0) lines[at].quantity = Math.min(lines[at].quantity + quantity, 20);
          else if (lines.length >= 20) throw new Error('Your cart is full. Please check out first.');
          else lines.push({ productId, variantId, quantity });
          const q: Cart = await api.post('/api/cart/quote', { items: lines });
          const line = q.items.find((i) => sameLine(i, { productId, variantId }));
          if (!line) throw new Error(variantId ? 'That option is not available' : 'Please choose an option first');
          if (!line.available) throw new Error(line.product.stock === 0 ? 'Out of stock' : `Only ${line.product.stock} left in stock`);
          writeGuestCart(lines);
          setCart(q);
        } else {
          setCart(await api.post('/api/cart', { productId, quantity, variantId }));
        }
        if (opts.openDrawer !== false) setCartOpen(true);
        else toast('Added to cart');
        return true;
      } catch (e: any) {
        toast(e.message, 'err');
        return false;
      }
    },
    [user, toast],
  );

  const updateItem = useCallback(
    async (item: Pick<CartItem, 'productId' | 'variantId'>, quantity: number) => {
      try {
        if (!user) {
          const lines = readGuestCart().map((l) => (sameLine(l, item) ? { ...l, quantity } : l));
          writeGuestCart(lines);
          await quoteGuest(lines);
        } else {
          setCart(await api.put(`/api/cart/${item.productId}`, { quantity, variantId: item.variantId }));
        }
      } catch (e: any) {
        toast(e.message, 'err');
      }
    },
    [user, quoteGuest, toast],
  );

  const removeItem = useCallback(
    async (item: Pick<CartItem, 'productId' | 'variantId'>) => {
      try {
        if (!user) {
          const lines = readGuestCart().filter((l) => !sameLine(l, item));
          writeGuestCart(lines);
          await quoteGuest(lines);
        } else {
          setCart(await api.del(`/api/cart/${item.productId}${item.variantId ? `?variantId=${encodeURIComponent(item.variantId)}` : ''}`));
        }
      } catch (e: any) {
        toast(e.message, 'err');
      }
    },
    [user, quoteGuest, toast],
  );

  const toggleWish = useCallback(
    async (productId: string) => {
      const has = wishlist.has(productId);
      if (!user) {
        // Signed out: keep favourites in this browser; they move into the account on sign-in.
        const next = new Set(wishlist);
        has ? next.delete(productId) : next.add(productId);
        if (!has && next.size > 48) { toast('Your favourites list is full. Sign in to save more.', 'err'); return false; }
        writeGuestWish([...next]);
        setWishlist(next);
        toast(has ? 'Removed from favourites' : 'Saved to favourites. Sign in to keep them across devices.');
        return true;
      }
      try {
        if (has) await api.del(`/api/wishlist/${productId}`);
        else await api.post(`/api/wishlist/${productId}`);
        setWishlist((w) => {
          const n = new Set(w);
          has ? n.delete(productId) : n.add(productId);
          return n;
        });
        toast(has ? 'Removed from wishlist' : 'Saved to wishlist');
      } catch (e: any) {
        toast(e.message, 'err');
      }
      return true;
    },
    [user, wishlist, toast],
  );

  const cartLoading = loading || (user ? cartUserId !== user.id : !guestReady);
  const value = useMemo(
    () => ({ user, loading, setUser, logout, cart, cartLoading, refreshCart, setCart, addToCart, updateItem, removeItem, cartOpen, setCartOpen, wishlist, toggleWish, toast }),
    [user, loading, logout, cart, cartLoading, refreshCart, addToCart, updateItem, removeItem, cartOpen, wishlist, toggleWish, toast],
  );

  return (
    <AppCtx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[100] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:px-6" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-medium shadow-pop animate-fade-up ${t.type === 'ok' ? 'bg-slate-900 text-slate-50' : 'bg-red-600 text-white'}`}>
            <Icon name={t.type === 'ok' ? 'checkCircle' : 'alert'} className="h-4 w-4 shrink-0" /> {t.msg}
          </div>
        ))}
      </div>
    </AppCtx.Provider>
  );
}
