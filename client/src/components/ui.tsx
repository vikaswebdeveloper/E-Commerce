import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/app';
import { STATUS_STYLE, discountPct, money, statusLabel } from '../lib/format';
import { Icon, type IconName } from './icons';

/* ------------------------------------------------------------------ ratings & prices */

export function Stars({ value, size = 16, onChange }: { value: number; size?: number; onChange?: (n: number) => void }) {
  const uid = useId().replace(/:/g, '');
  return (
    <span className="inline-flex" role="img" aria-label={`${value.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = Math.max(0, Math.min(1, value - (n - 1)));
        const gid = `g${uid}${n}`;
        const star = (
          <svg width={size} height={size} viewBox="0 0 24 24" className="block" aria-hidden="true">
            <defs>
              <linearGradient id={gid}>
                <stop offset={`${fill * 100}%`} stopColor="#f59e0b" />
                <stop offset={`${fill * 100}%`} style={{ stopColor: 'rgb(var(--slate-300))' }} />
              </linearGradient>
            </defs>
            <path fill={`url(#${gid})`} d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" />
          </svg>
        );
        return onChange ? (
          <button key={n} type="button" onClick={() => onChange(n)} aria-label={`${n} star${n > 1 ? 's' : ''}`} className="rounded p-0.5 transition hover:scale-110">
            {star}
          </button>
        ) : (
          <span key={n}>{star}</span>
        );
      })}
    </span>
  );
}

/** Compact "4.3 ★ (120)" chip like big marketplaces. */
export function RatingChip({ value, count }: { value: number; count: number }) {
  if (!count) return <span className="text-xs text-slate-400">No reviews yet</span>;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
      <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-700 px-1.5 py-0.5 font-semibold text-white">
        {value.toFixed(1)} <Icon name="star" className="h-3 w-3" filled />
      </span>
      ({count.toLocaleString('en-IN')})
    </span>
  );
}

export function Price({ price, mrp, size = 'md' }: { price: number; mrp: number; size?: 'sm' | 'md' | 'lg' }) {
  const off = discountPct(price, mrp);
  const big = { sm: 'text-base', md: 'text-lg', lg: 'text-3xl' }[size];
  return (
    <div className="flex flex-wrap items-baseline gap-x-2">
      <span className={`font-display font-bold text-slate-900 ${big}`}>{money(price)}</span>
      {mrp > price && <span className="text-sm text-slate-500 line-through">{money(mrp)}</span>}
      {off > 0 && <span className="text-sm font-semibold text-emerald-700">{off}% off</span>}
    </div>
  );
}

/* ------------------------------------------------------------------ small building blocks */

export const StatusBadge = ({ status }: { status: string }) => (
  <span className={`badge ${STATUS_STYLE[status] ?? 'bg-slate-100 text-slate-700'}`}>{statusLabel(status)}</span>
);

export const Spinner = () => (
  <div className="flex justify-center py-16" role="progressbar" aria-label="Loading">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" />
  </div>
);

export const Skeleton = ({ className = '' }: { className?: string }) => <div className={`skeleton ${className}`} aria-hidden="true" />;

/** Wrapper that announces "loading" to screen readers once, while the shapes themselves stay hidden from them. */
const Loading = ({ label = 'Loading', className = '', children }: { label?: string; className?: string; children: ReactNode }) => (
  <div role="status" aria-busy="true" aria-live="polite" className={className}>
    <span className="sr-only">{label}…</span>
    {children}
  </div>
);

/** Placeholder for an admin data table: header strip + rows with the same column rhythm as the real table. */
export const TableSkeleton = ({ rows = 8, cols = 5 }: { rows?: number; cols?: number }) => (
  <Loading label="Loading table" className="min-w-[640px]">
    <div className="flex gap-6 border-b border-slate-200 bg-slate-50 px-4 py-3.5">
      {Array.from({ length: cols }).map((_, c) => <Skeleton key={c} className={`h-3 ${c === 0 ? 'w-32' : 'w-16'}`} />)}
    </div>
    <div className="divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-6 px-4 py-4">
          {Array.from({ length: cols }).map((_, c) => (c === 0
            ? <div key={c} className="flex w-44 items-center gap-3"><Skeleton className="h-10 w-10 shrink-0" /><div className="flex-1 space-y-1.5"><Skeleton className="h-3.5 w-full" /><Skeleton className="h-3 w-2/3" /></div></div>
            : <Skeleton key={c} className="h-4 w-16" />))}
        </div>
      ))}
    </div>
  </Loading>
);

/** Placeholder for a list of rows (avatar/image + two text lines + action). */
export const ListSkeleton = ({ rows = 5, className = '' }: { rows?: number; className?: string }) => (
  <Loading label="Loading list" className={`divide-y divide-slate-100 ${className}`}>
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center gap-4 px-4 py-4">
        <Skeleton className="h-14 w-14 shrink-0" />
        <div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-3 w-1/2" /></div>
        <Skeleton className="h-8 w-16" />
      </div>
    ))}
  </Loading>
);

/** Generic page placeholder: title + a block of cards. Used while a route's code or auth state is loading. */
export const PageSkeleton = () => (
  <Loading label="Loading page" className="space-y-6">
    <Skeleton className="h-4 w-40" />
    <Skeleton className="h-9 w-1/3" />
    <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>
    <Skeleton className="h-64" />
  </Loading>
);

/** Admin dashboard: four stat tiles, a chart, and two side panels. */
export const DashboardSkeleton = () => (
  <Loading label="Loading dashboard" className="space-y-6">
    <Skeleton className="h-8 w-48" />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="card space-y-3 p-5"><Skeleton className="h-3 w-20" /><Skeleton className="h-8 w-28" /><Skeleton className="h-3 w-16" /></div>)}</div>
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="card p-5 xl:col-span-2"><Skeleton className="mb-4 h-4 w-40" /><div className="flex h-48 items-end gap-3">{[40, 65, 30, 80, 55, 90, 45].map((h, i) => <div key={i} className="skeleton flex-1 !rounded-b-none" style={{ height: `${h}%` }} aria-hidden="true" />)}</div></div>
      <div className="card space-y-3 p-5"><Skeleton className="h-4 w-32" />{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-6" />)}</div>
    </div>
  </Loading>
);

/** Reviews tab: rating summary card + form + a few review rows. */
export const ReviewsSkeleton = () => (
  <Loading label="Loading reviews" className="grid gap-8 lg:grid-cols-[300px_1fr]">
    <div className="card space-y-3 p-5"><Skeleton className="mx-auto h-12 w-20" /><Skeleton className="mx-auto h-4 w-32" />{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-2.5" />)}</div>
    <div className="space-y-6">
      <Skeleton className="h-40" />
      {[0, 1].map((i) => <div key={i} className="space-y-2"><Skeleton className="h-4 w-40" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-2/3" /></div>)}
    </div>
  </Loading>
);

/** Cart / checkout placeholder: item rows + summary card. */
export const CartSkeleton = () => (
  <Loading label="Loading your cart" className="grid gap-8 lg:grid-cols-[1fr_380px]">
    <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="card flex gap-4 p-4"><Skeleton className="h-28 w-28 shrink-0" /><div className="flex-1 space-y-3"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/4" /><Skeleton className="h-9 w-28" /></div></div>)}</div>
    <div className="card h-fit space-y-4 p-5"><Skeleton className="h-5 w-36" /><Skeleton className="h-12" />{[0, 1, 2].map((i) => <Skeleton key={i} className="h-4" />)}<Skeleton className="h-12" /></div>
  </Loading>
);

export const ProductCardSkeleton = () => (
  <div className="card overflow-hidden" aria-hidden="true">
    <Skeleton className="aspect-square !rounded-none" />
    <div className="space-y-2 p-3.5">
      <Skeleton className="h-3 w-1/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-6 w-1/2" />
    </div>
  </div>
);

export const ProductGridSkeleton = ({ n = 8, className = 'grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4' }: { n?: number; className?: string }) => (
  <div className={className} role="status" aria-label="Loading products">
    {Array.from({ length: n }).map((_, i) => <ProductCardSkeleton key={i} />)}
  </div>
);

export const Empty = ({ icon = 'bag', title, hint, action }: { icon?: IconName; title: string; hint?: string; action?: ReactNode }) => (
  <div className="card flex flex-col items-center px-6 py-16 text-center">
    <div className="mb-4 grid h-16 w-16 place-items-center rounded-full bg-brand-50 text-brand-600"><Icon name={icon} className="h-8 w-8" /></div>
    <h2 className="text-lg font-semibold">{title}</h2>
    {hint && <p className="mt-1 max-w-sm text-sm text-slate-500">{hint}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const ErrorBox = ({ msg }: { msg: string }) =>
  msg ? (
    <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
      <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" /> <span>{msg}</span>
    </div>
  ) : null;

export const Notice = ({ tone = 'info', children }: { tone?: 'info' | 'success' | 'warn'; children: ReactNode }) => {
  const cls = { info: 'bg-brand-50 text-brand-700', success: 'bg-emerald-50 text-emerald-800', warn: 'bg-amber-50 text-amber-800' }[tone];
  return <div className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm ${cls}`}><Icon name={tone === 'warn' ? 'alert' : tone === 'success' ? 'checkCircle' : 'info'} className="mt-0.5 h-4 w-4 shrink-0" /><div>{children}</div></div>;
};

export function Img({ src, alt = '', className = '', ...rest }: React.ImgHTMLAttributes<HTMLImageElement>) {
  const [bad, setBad] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    setBad(false);
    setLoaded(false);
  }, [src]);
  // Cached images can finish loading before React attaches onLoad.
  useEffect(() => {
    if (ref.current?.complete && ref.current.naturalWidth > 0) setLoaded(true);
  });
  if (!src || bad) {
    return (
      <div role="img" aria-label={alt || 'No image'} className={`grid place-items-center bg-slate-100 text-slate-300 ${className}`}>
        <Icon name="bag" className="h-1/3 w-1/3 max-h-12 max-w-12" />
      </div>
    );
  }
  // While the photo downloads, a softly pulsing block holds its place (so nothing jumps when it arrives).
  return <img ref={ref} src={src} alt={alt} className={`${className} ${loaded ? '' : 'img-loading'}`} onLoad={() => setLoaded(true)} onError={() => setBad(true)} decoding="async" {...rest} />;
}

export const SectionHeader = ({ title, sub, to, cta = 'View all', right }: { title: string; sub?: string; to?: string; cta?: string; right?: ReactNode }) => (
  <div className="mb-5 flex items-end justify-between gap-4">
    <div>
      <h2 className="section-title">{title}</h2>
      {sub && <p className="mt-0.5 text-sm text-slate-500">{sub}</p>}
    </div>
    {right ?? (to && (
      <Link to={to} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">
        {cta} <Icon name="arrowRight" className="h-4 w-4" />
      </Link>
    ))}
  </div>
);

export function Breadcrumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-sm text-slate-500">
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {i > 0 && <Icon name="chevronRight" className="h-3.5 w-3.5 text-slate-300" />}
          {it.to ? <Link to={it.to} className="hover:text-slate-900">{it.label}</Link> : <span className="text-slate-800" aria-current="page">{it.label}</span>}
        </span>
      ))}
    </nav>
  );
}

export const BackLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
    <Icon name="chevronLeft" className="h-4 w-4" /> {children}
  </Link>
);

/* ------------------------------------------------------------------ dialogs (modal + drawer) */

/** Focus trap + Escape + scroll lock + focus restore: what an accessible dialog must do. */
function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const node = ref.current;
    const focusables = () => Array.from(node?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])') ?? []);
    (focusables()[0] ?? node)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose();
      if (e.key !== 'Tab') return;
      const f = focusables();
      if (f.length === 0) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open, onClose]);
  return ref;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useDialog(true, onClose);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm animate-fade-in" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`my-8 w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} rounded-2xl bg-white shadow-pop animate-pop-in`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Drawer({ open, onClose, title, side = 'right', children, footer }: { open: boolean; onClose: () => void; title: string; side?: 'left' | 'right'; children: ReactNode; footer?: ReactNode }) {
  const ref = useDialog(open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in" onClick={onClose} />
      <aside
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`absolute inset-y-0 flex w-full max-w-md flex-col bg-white shadow-pop ${side === 'right' ? 'right-0 animate-slide-in-right' : 'left-0 animate-slide-in-left'}`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="border-t border-slate-200 p-5">{footer}</div>}
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ carousel, countdown, tabs, pagination */

/** Horizontal scroller with snap + prev/next arrows (arrows only show when there is something to scroll). */
export function Carousel({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  }, []);
  useEffect(() => {
    update();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update, children]);
  const go = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: 'smooth' });
  const arrow = 'absolute top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white shadow-lift transition hover:scale-105 md:grid';
  return (
    <div className={`group relative ${className}`}>
      <div ref={ref} onScroll={update} className="scrollbar-none -mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-1 pb-2">{children}</div>
      {!edge.start && <button className={`${arrow} -left-3`} onClick={() => go(-1)} aria-label="Previous"><Icon name="chevronLeft" /></button>}
      {!edge.end && <button className={`${arrow} -right-3`} onClick={() => go(1)} aria-label="Next"><Icon name="chevronRight" /></button>}
    </div>
  );
}

/** Counts down to the end of today (a "deal of the day" timer). */
export function Countdown({ to }: { to?: Date }) {
  const target = useRef(to ?? (() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d; })());
  const [left, setLeft] = useState(() => Math.max(0, target.current.getTime() - Date.now()));
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, target.current.getTime() - Date.now())), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.floor(left / 1000);
  const parts = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0'));
  return (
    <div className="inline-flex items-center gap-1.5 font-display" role="timer" aria-label="Time left today">
      {['h', 'm', 's'].map((u, i) => (
        <span key={u} className="inline-flex items-baseline gap-0.5 rounded-lg bg-slate-900 px-2 py-1 text-sm font-bold tabular-nums text-slate-50">
          {parts[i]}<span className="text-[10px] font-medium opacity-60">{u}</span>
        </span>
      ))}
    </div>
  );
}

export function Tabs({ tabs }: { tabs: { id: string; label: string; badge?: string | number; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0].id);
  return (
    <div>
      <div role="tablist" className="scrollbar-none mb-6 flex gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={active === t.id}
            onClick={() => setActive(t.id)}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition ${active === t.id ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {t.label}{t.badge !== undefined && <span className="ml-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-xs">{t.badge}</span>}
          </button>
        ))}
      </div>
      {tabs.map((t) => <div key={t.id} role="tabpanel" hidden={active !== t.id}>{active === t.id && t.content}</div>)}
    </div>
  );
}

export function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  if (pages <= 1) return null;
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return (
    <nav className="mt-10 flex items-center justify-center gap-1.5" aria-label="Pagination">
      <button className="btn-outline btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}><Icon name="chevronLeft" className="h-4 w-4" /> Prev</button>
      {nums.map((n, i) => (
        <span key={n} className="flex items-center gap-1.5">
          {i > 0 && n - nums[i - 1] > 1 && <span className="px-1 text-slate-400">…</span>}
          <button onClick={() => onChange(n)} aria-current={n === page ? 'page' : undefined} className={`btn btn-sm min-w-9 ${n === page ? 'bg-slate-900 text-slate-50' : 'border border-slate-300 bg-surface hover:bg-slate-50'}`}>{n}</button>
        </span>
      ))}
      <button className="btn-outline btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next <Icon name="chevronRight" className="h-4 w-4" /></button>
    </nav>
  );
}

/* ------------------------------------------------------------------ routing + data helpers */

export function RequireAuth({ admin, children }: { admin?: boolean; children: ReactNode }) {
  const { user, loading } = useApp();
  const loc = useLocation();
  if (loading) return <PageSkeleton />;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname + loc.search }} replace />;
  if (admin && user.role !== 'ADMIN') return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    fn()
      .then((d) => alive && (setData(d), setError('')))
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { data, loading, error, reload: () => setTick((t) => t + 1), setData };
}
