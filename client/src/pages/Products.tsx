import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { Icon } from '../components/icons';
import { Breadcrumbs, Drawer, Empty, Pagination, ProductGridSkeleton, Skeleton, useAsync } from '../components/ui';
import { api } from '../lib/api';
import { money, toPaise } from '../lib/format';

const SORTS: [string, string][] = [
  ['newest', 'Newest first'], ['popular', 'Popularity'], ['discount', 'Biggest discount'], ['rating', 'Top rated'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'],
];
const PRICE_PRESETS: { label: string; min?: number; max?: number }[] = [
  { label: 'Under ₹500', max: 50000 }, { label: '₹500 – ₹1,000', min: 50000, max: 100000 }, { label: '₹1,000 – ₹5,000', min: 100000, max: 500000 },
  { label: '₹5,000 – ₹20,000', min: 500000, max: 2000000 }, { label: 'Over ₹20,000', min: 2000000 },
];

function Section({ title, children, defaultOpen = true }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-slate-200 py-4 first:pt-0 last:border-0">
      <button className="flex w-full items-center justify-between text-left text-sm font-bold" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {title} <Icon name="chevronDown" className={`h-4 w-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  );
}

export default function Products() {
  const [sp, setSp] = useSearchParams();
  const get = (k: string) => sp.get(k) ?? '';
  const [view, setView] = useState<'grid' | 'list'>(() => {
    try { return localStorage.getItem('product-view') === 'list' ? 'list' : 'grid'; } catch { return 'grid'; }
  });
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const cats = useAsync(() => api.get('/api/categories'), []);
  const meta = useAsync(() => api.get('/api/products/meta'), []);
  const list = useAsync(() => api.get('/api/products', { ...Object.fromEntries(sp.entries()), limit: 12 }), [sp.toString()]);

  useEffect(() => {
    setMin(get('minPrice') ? String(Number(get('minPrice')) / 100) : '');
    setMax(get('maxPrice') ? String(Number(get('maxPrice')) / 100) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp.toString()]);

  const setViewMode = (v: 'grid' | 'list') => {
    setView(v);
    try { localStorage.setItem('product-view', v); } catch { /* ignore */ }
  };
  const set = (patch: Record<string, string>) => {
    const n = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    if (!('page' in patch)) n.delete('page');
    setSp(n);
    if ('page' in patch) window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const applyPrice = () => set({ minPrice: min ? String(toPaise(min)) : '', maxPrice: max ? String(toPaise(max)) : '' });

  const catName = cats.data?.categories.find((c: any) => c.slug === get('category'))?.name;
  const title = get('q') ? `Results for “${get('q')}”` : catName ?? (get('sort') === 'discount' ? 'Deals' : get('sort') === 'popular' ? 'Best sellers' : get('featured') ? 'Featured picks' : get('brand') ? get('brand') : 'All products');

  // Active filter chips
  const chips: { key: string; label: string; clear: Record<string, string> }[] = [];
  if (get('q')) chips.push({ key: 'q', label: `“${get('q')}”`, clear: { q: '' } });
  if (catName) chips.push({ key: 'category', label: catName, clear: { category: '' } });
  if (get('brand')) chips.push({ key: 'brand', label: get('brand'), clear: { brand: '' } });
  if (get('minPrice') || get('maxPrice')) chips.push({ key: 'price', label: `${get('minPrice') ? money(Number(get('minPrice'))) : '₹0'} – ${get('maxPrice') ? money(Number(get('maxPrice'))) : 'any'}`, clear: { minPrice: '', maxPrice: '' } });
  if (get('rating')) chips.push({ key: 'rating', label: `${get('rating')}★ & up`, clear: { rating: '' } });
  if (get('minDiscount')) chips.push({ key: 'minDiscount', label: `${get('minDiscount')}% off or more`, clear: { minDiscount: '' } });
  if (get('inStock')) chips.push({ key: 'inStock', label: 'In stock', clear: { inStock: '' } });
  if (get('featured')) chips.push({ key: 'featured', label: 'Featured', clear: { featured: '' } });

  const radio = (name: string, checked: boolean, onChange: () => void, label: ReactNode, key?: string) => (
    <label key={key} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-sm hover:bg-slate-100">
      <input type="radio" name={name} checked={checked} onChange={onChange} onClick={() => checked && onChange()} className="h-4 w-4 accent-brand-600" /> {label}
    </label>
  );

  const Filters = (
    <div>
      <Section title="Category">
        <div className="space-y-0.5">
          {radio('cat', !get('category'), () => set({ category: '' }), <>All categories</>)}
          {cats.loading && [0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="my-2 h-5" />)}
          {cats.data?.categories.map((c: any) => radio('cat', get('category') === c.slug, () => set({ category: get('category') === c.slug ? '' : c.slug }), <span className="flex flex-1 justify-between">{c.name}<span className="text-slate-400">{c.productCount}</span></span>, c.id))}
        </div>
      </Section>
      <Section title="Price">
        <div className="flex items-center gap-2">
          <input className="input !px-2.5 !py-2" inputMode="numeric" placeholder="Min ₹" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ''))} aria-label="Minimum price" />
          <span className="text-slate-400">–</span>
          <input className="input !px-2.5 !py-2" inputMode="numeric" placeholder="Max ₹" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ''))} aria-label="Maximum price" />
        </div>
        <button className="btn-outline btn-sm mt-2 w-full" onClick={applyPrice}>Apply</button>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {PRICE_PRESETS.map((p) => <button key={p.label} onClick={() => set({ minPrice: p.min ? String(p.min) : '', maxPrice: p.max ? String(p.max) : '' })} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:border-brand-500 hover:text-brand-700">{p.label}</button>)}
        </div>
      </Section>
      {(meta.data?.brands?.length ?? 0) > 0 && (
        <Section title="Brand">
          <div className="max-h-52 space-y-0.5 overflow-y-auto pr-1">
            {meta.data.brands.map((b: string) => radio('brand', get('brand') === b, () => set({ brand: get('brand') === b ? '' : b }), b, b))}
          </div>
        </Section>
      )}
      <Section title="Customer rating">
        {[4, 3, 2].map((r) => radio('rating', get('rating') === String(r), () => set({ rating: get('rating') === String(r) ? '' : String(r) }), <span className="inline-flex items-center gap-1">{r}<Icon name="star" className="h-3.5 w-3.5 text-amber-500" filled /> &amp; up</span>, String(r)))}
      </Section>
      <Section title="Discount">
        {[10, 25, 40].map((d) => radio('disc', get('minDiscount') === String(d), () => set({ minDiscount: get('minDiscount') === String(d) ? '' : String(d) }), `${d}% or more`, String(d)))}
      </Section>
      <Section title="Availability" defaultOpen={false}>
        <label className="flex cursor-pointer items-center gap-2.5 px-1.5 py-1.5 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-600" checked={get('inStock') === 'true'} onChange={(e) => set({ inStock: e.target.checked ? 'true' : '' })} /> In stock only</label>
      </Section>
    </div>
  );

  const page = Number(get('page') || 1);
  const popular = (cats.data?.categories ?? []).slice(0, 4);

  return (
    <div>
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Shop', to: catName || get('q') ? '/products' : undefined }, ...(catName ? [{ label: catName }] : get('q') ? [{ label: 'Search' }] : [])]} />

      <div className="grid gap-8 lg:grid-cols-[256px_1fr]">
        <aside className="hidden lg:block"><div className="card sticky top-24 p-5">{Filters}</div></aside>

        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
              <p className="mt-0.5 text-sm text-slate-500" aria-live="polite">{list.data ? `${list.data.total.toLocaleString('en-IN')} product${list.data.total === 1 ? '' : 's'}` : 'Loading…'}</p>
            </div>
            <div className="flex items-center gap-2">
              <button className="btn-outline btn-sm lg:hidden" onClick={() => setFiltersOpen(true)}><Icon name="sliders" className="h-4 w-4" /> Filters{chips.length ? ` (${chips.length})` : ''}</button>
              <label className="sr-only" htmlFor="sort">Sort by</label>
              <select id="sort" className="input !w-auto !py-2 text-sm" value={get('sort') || 'newest'} onChange={(e) => set({ sort: e.target.value })}>
                {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <div className="hidden rounded-xl border border-slate-300 p-0.5 sm:flex" role="group" aria-label="Layout">
                {(['grid', 'list'] as const).map((v) => (
                  <button key={v} onClick={() => setViewMode(v)} aria-pressed={view === v} aria-label={`${v} view`} className={`rounded-lg p-1.5 ${view === v ? 'bg-slate-900 text-slate-50' : 'text-slate-500 hover:bg-slate-100'}`}><Icon name={v === 'grid' ? 'grid' : 'list'} className="h-[18px] w-[18px]" /></button>
                ))}
              </div>
            </div>
          </div>

          {chips.length > 0 && (
            <div className="mb-5 flex flex-wrap items-center gap-2" aria-label="Active filters">
              {chips.map((c) => (
                <button key={c.key} onClick={() => set(c.clear)} className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-100">
                  {c.label} <Icon name="x" className="h-3.5 w-3.5" /><span className="sr-only">remove filter</span>
                </button>
              ))}
              <button className="text-sm font-medium text-slate-500 underline hover:text-slate-900" onClick={() => setSp(get('sort') ? { sort: get('sort') } : {})}>Clear all</button>
            </div>
          )}

          {list.loading ? (
            <ProductGridSkeleton n={view === 'list' ? 4 : 9} className={view === 'list' ? 'space-y-4' : 'grid grid-cols-2 gap-4 md:grid-cols-3'} />
          ) : list.error ? (
            <Empty icon="alert" title="Something went wrong" hint={list.error} action={<button className="btn-primary" onClick={list.reload}>Try again</button>} />
          ) : list.data!.items.length === 0 ? (
            <Empty
              icon="search"
              title="No products found"
              hint="Try removing some filters, checking the spelling, or browse a popular category."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <button className="btn-primary" onClick={() => setSp({})}>Clear filters</button>
                  {popular.map((c: any) => <Link key={c.id} to={`/products?category=${c.slug}`} className="btn-outline">{c.name}</Link>)}
                </div>
              }
            />
          ) : (
            <>
              <div className={view === 'list' ? 'space-y-4' : 'grid grid-cols-2 gap-4 md:grid-cols-3'}>
                {list.data!.items.map((p: any) => <ProductCard key={p.id} p={p} layout={view} />)}
              </div>
              <Pagination page={page} pages={list.data!.pages} onChange={(p) => set({ page: String(p) })} />
            </>
          )}
        </div>
      </div>

      <Drawer open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filters" side="left" footer={<div className="grid grid-cols-2 gap-2"><button className="btn-outline" onClick={() => setSp({})}>Clear all</button><button className="btn-primary" onClick={() => setFiltersOpen(false)}>Show {list.data?.total ?? ''} results</button></div>}>
        <div className="p-5">{Filters}</div>
      </Drawer>
    </div>
  );
}
