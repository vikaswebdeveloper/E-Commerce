import { Link } from 'react-router-dom';
import { Breadcrumbs, Empty, Img, Price, RatingChip, Skeleton, useAsync } from '../components/ui';
import { Icon } from '../components/icons';
import { useApp } from '../context/app';
import { api } from '../lib/api';
import { MAX_COMPARE, useCompare } from '../lib/compare';
import { discountPct, FREE_SHIPPING } from '../lib/format';

export default function Compare() {
  const { items, remove, clear } = useCompare();
  const { addToCart } = useApp();
  const key = items.map((i) => i.id).join(',');
  const { data, loading } = useAsync(() => (key ? api.get(`/api/products?ids=${encodeURIComponent(key)}&limit=${MAX_COMPARE}`) : Promise.resolve({ items: [] })), [key]);
  // Keep the order the shopper picked them in; drop products that no longer exist.
  const products: any[] = items.map((i) => (data?.items ?? []).find((p: any) => p.id === i.id)).filter(Boolean);

  const rows: [string, (p: any) => React.ReactNode][] = [
    ['Price', (p) => <Price price={p.price} mrp={p.mrp} size="sm" />],
    ['Discount', (p) => (discountPct(p.price, p.mrp) > 0 ? <span className="font-semibold text-emerald-700">{discountPct(p.price, p.mrp)}% off</span> : <span className="text-slate-400">—</span>)],
    ['Rating', (p) => <RatingChip value={p.ratingAvg} count={p.ratingCount} />],
    ['Brand', (p) => p.brand ?? <span className="text-slate-400">—</span>],
    ['Category', (p) => p.category?.name ?? '—'],
    ['Availability', (p) => (p.stock === 0 ? <span className="font-semibold text-red-700">Out of stock</span> : p.stock <= 5 ? <span className="font-semibold text-amber-700">Only {p.stock} left</span> : <span className="font-semibold text-emerald-700">In stock</span>)],
    ['Delivery', (p) => (p.price >= FREE_SHIPPING ? 'Free delivery' : 'Standard delivery')],
    ['Highlights', (p) => (p.highlights?.length ? <ul className="space-y-1">{p.highlights.map((h: string) => <li key={h} className="flex items-start gap-1.5"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{h}</li>)}</ul> : <span className="text-slate-400">—</span>)],
  ];

  return (
    <div>
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Compare' }]} />
      <div className="mb-6 flex items-end justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Compare products</h1>
        {items.length > 0 && <button className="btn-ghost btn-sm" onClick={clear}>Clear all</button>}
      </div>
      {items.length === 0 ? (
        <Empty icon="compare" title="Nothing to compare yet" hint="Tap the compare icon on up to 4 products, then come back here to see them side by side." action={<Link to="/products" className="btn-primary">Browse products</Link>} />
      ) : loading && products.length === 0 ? (
        <div className="grid gap-4 md:grid-cols-3">{items.map((i) => <Skeleton key={i.id} className="h-96" />)}</div>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-surface shadow-card">
          <table className="w-full min-w-[640px] table-fixed border-collapse text-sm">
            <caption className="sr-only">Side-by-side comparison of the selected products</caption>
            <thead>
              <tr>
                <th scope="col" className="w-28 p-4 text-left align-bottom text-xs font-semibold uppercase tracking-wide text-slate-500 sm:w-36"><span className="sr-only">Feature</span></th>
                {products.map((p) => (
                  <th key={p.id} scope="col" className="relative border-l border-slate-200 p-4 text-left align-top font-normal">
                    <button onClick={() => remove(p.id)} aria-label={`Remove ${p.name} from compare`} className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-slate-100 text-slate-500 hover:text-red-600"><Icon name="x" className="h-4 w-4" /></button>
                    <Link to={`/products/${p.slug}`} className="block">
                      <div className="aspect-square w-full overflow-hidden rounded-2xl bg-slate-100"><Img src={p.images?.[0]} alt={p.name} className="h-full w-full object-cover" /></div>
                      <div className="mt-3 font-semibold leading-snug text-slate-900 hover:text-brand-700">{p.name}</div>
                    </Link>
                    <button className="btn-primary btn-sm mt-3 w-full" disabled={p.stock === 0} onClick={() => addToCart(p.id, 1)}><Icon name="bag" className="h-4 w-4" /> {p.stock === 0 ? 'Unavailable' : 'Add to cart'}</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, cell]) => (
                <tr key={label} className="border-t border-slate-200">
                  <th scope="row" className="p-4 text-left align-top text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</th>
                  {products.map((p) => <td key={p.id} className="border-l border-slate-200 p-4 align-top text-slate-700">{cell(p)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
