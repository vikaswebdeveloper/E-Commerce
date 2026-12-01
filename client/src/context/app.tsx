import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { Icon } from '../components/icons';

export type User = { id: string; name: string; email: string; role: 'CUSTOMER' | 'ADMIN'; createdAt?: string; emailVerified: boolean; totpEnabled: boolean };
export type CartItem = {
  id: string; productId: string; quantity: number; available: boolean;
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
  addToCart: (productId: string, quantity?: number, opts?: { openDrawer?: boolean }) => Promise<boolean>;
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
  const [wishlist, setWishlist] = useState<Set<string>>(new Set());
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

  useEffect(() => {
    if (!user) {
      setCart(empty);
      setWishlist(new Set());
      setCartUserId(null);
      return;
    }
    refreshCart().finally(() => setCartUserId(user.id));
    api.get('/api/wishlist').then((r) => setWishlist(new Set(r.items.map((i: any) => i.product.id)))).catch(() => undefined);
  }, [user, refreshCart]);

  // Close the mini-cart whenever the page changes.
  useEffect(() => {
    setCartOpen(false);
  }, [loc.pathname]);

  const logout = useCallback(async () => {
    await api.post('/api/auth/logout').catch(() => undefined);
    setUser(null);
  }, []);

  const addToCart = useCallback(
    async (productId: string, quantity = 1, opts: { openDrawer?: boolean } = {}) => {
      if (!user) {
        toast('Please sign in to add items to your cart', 'err');
        nav('/login', { state: { from: loc.pathname + loc.search } });
        return false;
      }
      try {
        setCart(await api.post('/api/cart', { productId, quantity }));
        if (opts.openDrawer !== false) setCartOpen(true);
        else toast('Added to cart');
        return true;
      } catch (e: any) {
        toast(e.message, 'err');
        return false;
      }
    },
    [user, nav, loc.pathname, loc.search, toast],
  );

  const toggleWish = useCallback(
    async (productId: string) => {
      if (!user) {
        toast('Please sign in to save items to your wishlist', 'err');
        nav('/login', { state: { from: loc.pathname + loc.search } });
        return false;
      }
      const has = wishlist.has(productId);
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
    [user, wishlist, toast, nav, loc.pathname, loc.search],
  );

  const cartLoading = loading || (!!user && cartUserId !== user.id);
  const value = useMemo(
    () => ({ user, loading, setUser, logout, cart, cartLoading, refreshCart, setCart, addToCart, cartOpen, setCartOpen, wishlist, toggleWish, toast }),
    [user, loading, logout, cart, cartLoading, refreshCart, addToCart, cartOpen, wishlist, toggleWish, toast],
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
