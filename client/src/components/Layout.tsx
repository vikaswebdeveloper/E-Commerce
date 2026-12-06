import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/app';
import { api } from '../lib/api';
import { money } from '../lib/format';
import { clearSearches, pushSearch, readSearches } from '../lib/recent';
import { BRAND } from '../lib/brand';
import CompareBar from './CompareBar';
import CartDrawer from './CartDrawer';
import Logo from './Logo';
import { Icon } from './icons';
import ThemeToggle from './ThemeToggle';
import { Drawer, Img, PageSkeleton, Skeleton, useAsync } from './ui';

const TRENDING = ['Headphones', 'Sneakers', 'Smart watch', 'Backpack', 'Serum'];

const linkCls = ({ isActive }: { isActive: boolean }) =>
  `relative rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${isActive ? 'text-brand-700' : 'text-slate-600 hover:text-slate-900'}`;

/* ---------------------------------------------------------------- announcement + verify banners */

function AnnouncementBar() {
  const [hidden, setHidden] = useState(() => {
    try { return sessionStorage.getItem('ann-dismissed') === '1'; } catch { return false; }
  });
  if (hidden) return null;
  return (
    <div data-announcement role="region" aria-label="Announcement" className="relative bg-ink-900 text-white/90">
      <div className="container-x flex items-center justify-center gap-2 py-2 pr-8 text-center text-xs sm:text-[13px]">
        <Icon name="truck" className="hidden h-4 w-4 text-brand-200 sm:block" />
        <span>Free delivery over <b>₹999</b> · Use code <b className="rounded bg-white/10 px-1.5 py-0.5 tracking-wide">WELCOME10</b> for 10% off your first order</span>
      </div>
      <button className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-300 hover:bg-white/10" aria-label="Dismiss announcement" onClick={() => { setHidden(true); try { sessionStorage.setItem('ann-dismissed', '1'); } catch { /* ignore */ } }}>
        <Icon name="x" className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function VerifyBanner() {
  const { user, toast } = useApp();
  const [sent, setSent] = useState(false);
  if (!user || user.emailVerified) return null;
  return (
    <div className="border-b border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/20">
      <div className="container-x flex flex-wrap items-center justify-center gap-x-3 gap-y-1 py-2 text-sm">
        <span className="inline-flex items-center gap-1.5"><Icon name="mail" className="h-4 w-4" /> Please confirm your email address ({user.email}).</span>
        <button
          disabled={sent}
          className="font-semibold underline disabled:no-underline disabled:opacity-70"
          onClick={async () => {
            try { await api.post('/api/auth/resend-verification'); setSent(true); toast('Confirmation email sent'); } catch (e: any) { toast(e.message, 'err'); }
          }}
        >
          {sent ? 'Email sent ✓' : 'Resend email'}
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- search overlay */

/** Full-width search bar that sweeps in from the search icon and covers the navbar. */
function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [sugg, setSugg] = useState<any[]>([]);
  const [suggLoading, setSuggLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQ(sp.get('q') ?? '');
    setRecent(readSearches());
    const t = setTimeout(() => input.current?.focus(), 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open || q.trim().length < 2) {
      setSugg([]);
      setSuggLoading(false);
      return;
    }
    setSuggLoading(true);
    const t = setTimeout(() => api.get('/api/products/suggest', { q: q.trim() }).then((r) => setSugg(r.items)).catch(() => setSugg([])).finally(() => setSuggLoading(false)), 200);
    return () => clearTimeout(t);
  }, [q, open]);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const outside = (e: MouseEvent) => {
      if (!(e.target as Element).closest('[data-search-root],[data-search-toggle]')) onClose();
    };
    window.addEventListener('keydown', esc);
    document.addEventListener('mousedown', outside);
    return () => {
      window.removeEventListener('keydown', esc);
      document.removeEventListener('mousedown', outside);
    };
  }, [open, onClose]);

  const go = (term: string) => {
    const t = term.trim();
    if (!t) return;
    pushSearch(t);
    nav(`/products?q=${encodeURIComponent(t)}`);
    onClose();
  };
  const showPanel = open && (q.trim().length >= 2 || true);

  return (
    <div data-search-root className={`absolute inset-0 z-20 ${open ? 'visible' : 'invisible'} transition-[visibility] duration-300`} aria-hidden={!open}>
      <form
        role="search"
        onSubmit={(e) => { e.preventDefault(); go(q); }}
        className="flex h-full items-center gap-3 bg-surface px-4 transition-[clip-path,opacity] duration-300 ease-out sm:px-6 lg:px-8"
        style={{ clipPath: open ? 'inset(0 0 0 0)' : 'inset(0 0 0 100%)', opacity: open ? 1 : 0 }}
      >
        <Icon name="search" className="h-5 w-5 shrink-0 text-slate-400" />
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={100}
          placeholder="Search for products, brands and more…"
          aria-label="Search products"
          className="h-10 min-w-0 flex-1 bg-transparent text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0"
          tabIndex={open ? 0 : -1}
          autoComplete="off"
        />
        <button type="submit" className="btn-primary btn-sm hidden sm:inline-flex" tabIndex={open ? 0 : -1} disabled={!q.trim()}>Search</button>
        <button type="button" onClick={onClose} className="btn-ghost !px-2.5" aria-label="Close search" tabIndex={open ? 0 : -1}><Icon name="x" /></button>
      </form>

      {showPanel && open && (
        <div className="absolute inset-x-0 top-full max-h-[70vh] overflow-y-auto border-b border-slate-200 bg-surface shadow-lift animate-fade-in">
          <div className="mx-auto max-w-3xl px-4 py-4">
            {q.trim().length >= 2 ? (
              <ul>
                <li>
                  <button onClick={() => go(q)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-slate-100">
                    <Icon name="search" className="h-4 w-4 text-slate-400" /> See all results for <b>“{q.trim()}”</b>
                  </button>
                </li>
                {suggLoading && sugg.length === 0 && [0, 1, 2].map((i) => (
                  <li key={i} className="flex items-center gap-3 px-3 py-2" aria-hidden="true"><Skeleton className="h-11 w-11 shrink-0" /><Skeleton className="h-4 flex-1" /><Skeleton className="h-4 w-14" /></li>
                ))}
                {sugg.map((s) => (
                  <li key={s.id}>
                    <Link to={`/products/${s.slug}`} onClick={() => { pushSearch(q.trim()); onClose(); }} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-100">
                      <Img src={s.images[0]} alt="" className="h-11 w-11 rounded-lg object-cover" />
                      <span className="flex-1 truncate text-sm font-medium">{s.name}</span>
                      <span className="text-sm font-semibold">{money(s.price)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="space-y-5">
                {recent.length > 0 && (
                  <div>
                    <div className="mb-2 flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Recent searches</span><button className="text-xs text-slate-500 hover:text-slate-900" onClick={() => { clearSearches(); setRecent([]); }}>Clear</button></div>
                    <div className="flex flex-wrap gap-2">{recent.map((r) => <button key={r} onClick={() => go(r)} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-sm hover:border-brand-500 hover:text-brand-700"><Icon name="clock" className="h-3.5 w-3.5 text-slate-400" />{r}</button>)}</div>
                  </div>
                )}
                <div>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Trending</div>
                  <div className="flex flex-wrap gap-2">{TRENDING.map((r) => <button key={r} onClick={() => go(r)} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-sm hover:bg-brand-50 hover:text-brand-700"><Icon name="bolt" className="h-3.5 w-3.5" />{r}</button>)}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- menus */

function MegaMenu({ cats }: { cats: any[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname, loc.search]);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', h);
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, []);
  return (
    <div ref={ref} className="relative" onMouseEnter={() => window.matchMedia('(hover: hover)').matches && setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button onClick={() => setOpen((o) => !o)} aria-haspopup="true" aria-expanded={open} className={`${linkCls({ isActive: open })} inline-flex items-center gap-1`}>
        Categories <Icon name="chevronDown" className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-40 pt-2 animate-pop-in">
          <div className="w-[640px] rounded-2xl border border-slate-200 bg-white p-4 shadow-pop">
            <div className="grid grid-cols-3 gap-2">
              {cats.length === 0 && Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 p-2" aria-hidden="true"><Skeleton className="h-12 w-12 shrink-0" /><div className="flex-1 space-y-1.5"><Skeleton className="h-3.5 w-3/4" /><Skeleton className="h-3 w-1/3" /></div></div>
              ))}
              {cats.map((c) => (
                <Link key={c.id} to={`/products?category=${c.slug}`} className="group flex items-center gap-3 rounded-xl p-2 transition hover:bg-slate-100">
                  <Img src={c.image} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold group-hover:text-brand-700">{c.name}</span><span className="text-xs text-slate-400">{c.productCount} items</span></span>
                </Link>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm">
              <span className="text-slate-500">Can't decide? Browse everything.</span>
              <Link to="/products" className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline">All products <Icon name="arrowRight" className="h-4 w-4" /></Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AccountMenu() {
  const { user, logout } = useApp();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  if (!user) {
    return (
      <>
        <Link to="/login" className="btn-ghost hidden sm:inline-flex">Sign in</Link>
        <Link to="/signup" className="btn-primary btn-sm hidden !py-2 sm:inline-flex">Sign up</Link>
        <Link to="/login" className="btn-ghost !px-2.5 sm:hidden" aria-label="Sign in"><Icon name="user" /></Link>
      </>
    );
  }
  const item = 'flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-slate-100';
  return (
    <div ref={ref} className="relative">
      <button className="btn-ghost !gap-2 !px-2" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="Account menu">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">{user.name.charAt(0).toUpperCase()}</span>
        <span className="hidden max-w-[7rem] truncate text-sm xl:inline">{user.name.split(' ')[0]}</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-pop animate-pop-in" role="menu">
          <div className="border-b border-slate-100 px-4 py-3"><div className="truncate text-sm font-semibold">{user.name}</div><div className="truncate text-xs text-slate-500">{user.email}</div></div>
          <div className="py-1">
            {user.role === 'ADMIN' && <Link role="menuitem" className={`${item} font-semibold text-brand-700`} to="/admin"><Icon name="settings" className="h-4 w-4" /> Admin dashboard</Link>}
            <Link role="menuitem" className={item} to="/account"><Icon name="user" className="h-4 w-4" /> My account</Link>
            <Link role="menuitem" className={item} to="/account/orders"><Icon name="package" className="h-4 w-4" /> My orders</Link>
            <Link role="menuitem" className={item} to="/wishlist"><Icon name="heart" className="h-4 w-4" /> Wishlist</Link>
            <Link role="menuitem" className={item} to="/account/security"><Icon name="shieldCheck" className="h-4 w-4" /> Security</Link>
          </div>
          <button role="menuitem" className={`${item} w-full border-t border-slate-100 text-red-600`} onClick={async () => { await logout(); nav('/'); }}><Icon name="logout" className="h-4 w-4" /> Sign out</button>
        </div>
      )}
    </div>
  );
}

function MobileMenu({ open, onClose, cats }: { open: boolean; onClose: () => void; cats: any[] }) {
  const { user, logout } = useApp();
  const nav = useNavigate();
  const link = 'flex items-center justify-between rounded-xl px-3 py-3 text-[15px] font-semibold hover:bg-slate-100';
  return (
    <Drawer open={open} onClose={onClose} title="Menu" side="left">
      <nav className="space-y-1 p-3" onClick={(e) => (e.target as Element).closest('a') && onClose()}>
        {[['/', 'Home'], ['/products', 'Shop all'], ['/products?sort=discount', 'Deals'], ['/products?sort=popular', 'Best sellers']].map(([to, l]) => <Link key={to} to={to} className={link}>{l}<Icon name="chevronRight" className="h-4 w-4 text-slate-300" /></Link>)}
        <div className="px-3 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">Categories</div>
        <div className="grid grid-cols-2 gap-2 px-1">
          {cats.map((c) => (
            <Link key={c.id} to={`/products?category=${c.slug}`} className="flex items-center gap-2 rounded-xl border border-slate-200 p-2 text-sm font-medium">
              <Img src={c.image} alt="" className="h-9 w-9 rounded-lg object-cover" /><span className="truncate">{c.name}</span>
            </Link>
          ))}
        </div>
        <div className="px-3 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">Help</div>
        {[['/about', 'About us'], ['/contact', 'Contact'], ['/faq', 'FAQ'], ['/shipping', 'Shipping & delivery'], ['/returns', 'Returns & refunds']].map(([to, l]) => <Link key={to} to={to} className={link}>{l}</Link>)}
      </nav>
      <div className="mt-2 space-y-2 border-t border-slate-100 p-4">
        {user ? (
          <>
            <Link to="/account" onClick={onClose} className="btn-outline w-full">My account</Link>
            <button className="btn-ghost w-full text-red-600" onClick={async () => { await logout(); onClose(); nav('/'); }}>Sign out</button>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2"><Link to="/login" onClick={onClose} className="btn-outline">Sign in</Link><Link to="/signup" onClick={onClose} className="btn-primary">Sign up</Link></div>
        )}
      </div>
    </Drawer>
  );
}

/* ---------------------------------------------------------------- header */

function Header({ searching, setSearching }: { searching: boolean; setSearching: (v: boolean) => void }) {
  const { cart, wishlist, setCartOpen } = useApp();
  const loc = useLocation();
  const [mobile, setMobile] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { data } = useAsync(() => api.get('/api/categories'), []);
  const cats: any[] = data?.categories ?? [];

  useEffect(() => { setMobile(false); }, [loc.pathname, loc.search]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  return (
    <header className={`sticky top-0 z-30 border-b bg-white/80 backdrop-blur-xl transition-shadow ${scrolled ? 'border-slate-200 shadow-card' : 'border-transparent'}`}>
      <div className="container-x relative h-16">
        <div
          inert={searching}
          aria-hidden={searching}
          className={`flex h-full items-center gap-2 transition-all duration-300 ${searching ? 'pointer-events-none -translate-y-2 opacity-0' : 'translate-y-0 opacity-100'}`}
        >
          <button className="btn-ghost !px-2.5 lg:hidden" onClick={() => setMobile(true)} aria-label="Open menu"><Icon name="menu" /></button>

          <Logo />

          <nav className="ml-8 hidden items-center gap-1 lg:flex" aria-label="Main">
            <NavLink to="/" end className={linkCls}>Home</NavLink>
            <NavLink to="/products" end className={linkCls}>Shop</NavLink>
            <MegaMenu cats={cats} />
            <Link to="/products?sort=discount" className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50"><Icon name="percent" className="h-4 w-4" /> Deals</Link>
            <Link to="/products?sort=popular" className={linkCls({ isActive: false })}>Best sellers</Link>
          </nav>

          <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
            <button data-search-toggle className="btn-ghost !px-2.5" onClick={() => setSearching(true)} aria-label="Search" aria-expanded={searching}><Icon name="search" /></button>
            <ThemeToggle className="hidden sm:inline-flex" />
            <Link to="/wishlist" className="btn-ghost relative hidden !px-2.5 sm:inline-flex" aria-label={`Wishlist (${wishlist.size})`}>
              <Icon name="heart" />
              {wishlist.size > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{wishlist.size}</span>}
            </Link>
            <button className="btn-ghost relative !px-2.5" onClick={() => setCartOpen(true)}>
              <Icon name="bag" />
              <span className="sr-only">Cart, {cart.count} {cart.count === 1 ? "item" : "items"}</span>
              {cart.count > 0 && <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">{cart.count}</span>}
            </button>
            <AccountMenu />
          </div>
        </div>
        <SearchOverlay open={searching} onClose={() => setSearching(false)} />
      </div>
      <MobileMenu open={mobile} onClose={() => setMobile(false)} cats={cats} />
    </header>
  );
}

/* ---------------------------------------------------------------- footer */

function Newsletter() {
  const { toast } = useApp();
  const [email, setEmail] = useState('');
  const [bot, setBot] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { await api.post('/api/newsletter', { email, website: bot }); setDone(true); toast('You are subscribed!'); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-ink-900 via-ink-800 to-brand-800 text-white">
      <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-brand-500/30 blur-3xl" />
      <div className="container-x relative grid items-center gap-6 py-10 md:grid-cols-2">
        <div>
          <h2 className="font-display text-2xl font-bold !text-white sm:text-3xl">Get 10% off your first order</h2>
          <p className="mt-1.5 text-ink-300">Join our newsletter for new arrivals, exclusive deals and style tips. No spam, unsubscribe anytime.</p>
        </div>
        {done ? (
          <p className="flex items-center gap-2 rounded-xl bg-white/10 px-4 py-3 font-medium"><Icon name="checkCircle" className="h-5 w-5 text-emerald-300" /> You're in! Check your inbox for your welcome code.</p>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="nl-email">Email address</label>
            <input id="nl-email" type="email" required placeholder="Enter your email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 flex-1 rounded-xl border-0 bg-[#ffffff] px-4 text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-4 focus:ring-white/30" autoComplete="email" />
            <div className="absolute -left-[9999px]" aria-hidden="true"><input tabIndex={-1} autoComplete="off" value={bot} onChange={(e) => setBot(e.target.value)} /></div>
            <button className="btn h-12 bg-[#ffffff] px-6 text-ink-900 hover:bg-[#eef2ff]" disabled={busy}>{busy ? 'Subscribing…' : 'Subscribe'}</button>
          </form>
        )}
      </div>
    </section>
  );
}

function Footer() {
  const col = 'space-y-2.5 text-sm text-slate-500';
  const a = 'hover:text-slate-900';
  return (
    <footer className="mt-20 border-t border-slate-200 bg-white">
      <Newsletter />
      <div className="container-x grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <Logo />
          <p className="mt-3 max-w-sm text-sm text-slate-500">Quality products, fair prices and fast, reliable delivery across India. Shop with confidence: secure payments, easy returns and real support.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {['UPI', 'Visa', 'Mastercard', 'RuPay', 'NetBanking', 'COD'].map((p) => <span key={p} className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-500">{p}</span>)}
          </div>
        </div>
        <div><div className="mb-3 font-semibold">Shop</div><ul className={col}>
          <li><Link to="/products" className={a}>All products</Link></li><li><Link to="/products?sort=discount" className={a}>Deals</Link></li>
          <li><Link to="/products?sort=popular" className={a}>Best sellers</Link></li><li><Link to="/wishlist" className={a}>Wishlist</Link></li>
        </ul></div>
        <div><div className="mb-3 font-semibold">Help</div><ul className={col}>
          <li><Link to="/track" className={a}>Track order</Link></li><li><Link to="/shipping" className={a}>Shipping &amp; delivery</Link></li>
          <li><Link to="/returns" className={a}>Returns &amp; refunds</Link></li><li><Link to="/faq" className={a}>FAQ</Link></li><li><Link to="/contact" className={a}>Contact us</Link></li>
        </ul></div>
        <div><div className="mb-3 font-semibold">Company</div><ul className={col}>
          <li><Link to="/about" className={a}>About us</Link></li><li><Link to="/privacy" className={a}>Privacy policy</Link></li><li><Link to="/terms" className={a}>Terms of service</Link></li>
        </ul></div>
      </div>
      <div className="border-t border-slate-100">
        <div className="container-x flex flex-col items-center justify-between gap-2 py-5 text-xs text-slate-400 sm:flex-row">
          <span>© {new Date().getFullYear()} {BRAND.name}. All rights reserved.</span>
          <span className="inline-flex items-center gap-1.5"><Icon name="lock" className="h-3.5 w-3.5" /> Payments secured by Razorpay · 256-bit encryption</span>
        </div>
      </div>
    </footer>
  );
}

/* ---------------------------------------------------------------- mobile bottom tab bar */

function MobileTabs({ onSearch }: { onSearch: () => void }) {
  const { cart, setCartOpen, user } = useApp();
  const cls = ({ isActive }: { isActive: boolean }) => `flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${isActive ? 'text-brand-600' : 'text-slate-500'}`;
  const btn = 'flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-slate-500';
  return (
    <nav data-mobile-tabs className="fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Quick navigation">
      <NavLink to="/" end className={cls}><Icon name="home" className="h-5 w-5" />Home</NavLink>
      <NavLink to="/products" className={cls}><Icon name="grid" className="h-5 w-5" />Shop</NavLink>
      <button data-search-toggle className={btn} onClick={onSearch}><Icon name="search" className="h-5 w-5" />Search</button>
      <button className={`${btn} relative`} onClick={() => setCartOpen(true)}>
        <span className="relative"><Icon name="bag" className="h-5 w-5" />{cart.count > 0 && <span className="absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">{cart.count}</span>}</span>Cart
      </button>
      <NavLink to={user ? '/account' : '/login'} className={cls}><Icon name="user" className="h-5 w-5" />{user ? 'Account' : 'Sign in'}</NavLink>
    </nav>
  );
}

/* ---------------------------------------------------------------- layout */

export default function Layout() {
  const [searching, setSearching] = useState(false);
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only z-[100] rounded-lg bg-brand-600 px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <AnnouncementBar />
      <Header searching={searching} setSearching={setSearching} />
      <VerifyBanner />
      <main id="main" tabIndex={-1} className="container-x flex-1 py-6 pb-24 outline-none md:pb-8"><Suspense fallback={<PageSkeleton />}><Outlet /></Suspense></main>
      <Footer />
      <MobileTabs onSearch={() => setSearching(true)} />
      <CartDrawer />
      <CompareBar />
    </div>
  );
}
