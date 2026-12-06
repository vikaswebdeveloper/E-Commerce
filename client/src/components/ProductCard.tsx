import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/app';
import { discountPct, FREE_SHIPPING } from '../lib/format';
import { Icon } from './icons';
import { Img, Price, RatingChip } from './ui';
import { useCompare } from '../lib/compare';

type Layout = 'grid' | 'list';

export default function ProductCard({ p, layout = 'grid', className = '' }: { p: any; layout?: Layout; className?: string }) {
  const { wishlist, toggleWish, addToCart } = useApp();
  const cmp = useCompare();
  const comparing = cmp.has(p.id);
  const nav = useNavigate();
  const [adding, setAdding] = useState(false);
  const off = discountPct(p.price, p.mrp);
  const wished = wishlist.has(p.id);
  const soldOut = p.stock === 0;
  const second = p.images?.[1];
  const list = layout === 'list';

  const hasOptions = (p.options?.length ?? 0) > 0;
  const add = async () => {
    if (hasOptions) return nav(`/products/${p.slug}`); // sizes / colours are chosen on the product page
    setAdding(true);
    await addToCart(p.id, 1);
    setAdding(false);
  };

  const badges = (
    <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-col items-start gap-1">
      {off >= 5 && <span className="badge bg-rose-600 text-white shadow-sm">-{off}%</span>}
      {p.soldCount >= 60 && <span className="badge bg-amber-700 text-white shadow-sm"><Icon name="bolt" className="h-3 w-3" /> Bestseller</span>}
      {!soldOut && p.stock <= 5 && <span className="badge bg-slate-900 text-slate-50 shadow-sm">Only {p.stock} left</span>}
    </div>
  );

  const heart = (
    <button
      onClick={() => toggleWish(p.id)}
      aria-label={wished ? `Remove ${p.name} from wishlist` : `Add ${p.name} to wishlist`}
      aria-pressed={wished}
      className="absolute right-2.5 top-2.5 grid h-9 w-9 place-items-center rounded-full bg-white/95 text-slate-600 shadow-card transition hover:scale-110 hover:text-rose-500"
    >
      <Icon name="heart" className={`h-[18px] w-[18px] ${wished ? 'fill-rose-500 stroke-rose-500' : ''}`} />
    </button>
  );

  const compareBtn = (
    <button
      onClick={() => cmp.toggle({ id: p.id, name: p.name, image: p.images?.[0] ?? null })}
      aria-label={comparing ? `Remove ${p.name} from compare` : `Compare ${p.name}`}
      aria-pressed={comparing}
      className={`absolute right-2.5 top-14 grid h-9 w-9 place-items-center rounded-full shadow-card transition hover:scale-110 ${comparing ? 'bg-brand-600 text-white' : 'bg-white/95 text-slate-600 hover:text-brand-600'}`}
    >
      <Icon name="compare" className="h-[18px] w-[18px]" />
    </button>
  );

  const image = (
    <div className={`relative overflow-hidden bg-slate-100 ${list ? 'aspect-square w-40 shrink-0 sm:w-56' : 'aspect-square'}`}>
      <Link to={`/products/${p.slug}`} tabIndex={-1} aria-hidden="true">
        <Img src={p.images?.[0]} alt="" loading="lazy" className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${second ? 'group-hover:opacity-0' : ''}`} />
        {second && <Img src={second} alt="" loading="lazy" className="absolute inset-0 h-full w-full scale-105 object-cover opacity-0 transition duration-500 group-hover:scale-100 group-hover:opacity-100" />}
      </Link>
      {badges}
      {heart}
      {compareBtn}
      {soldOut && <div className="absolute inset-0 grid place-items-center bg-white/70 backdrop-blur-[1px] dark:bg-black/50"><span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-slate-50">Out of stock</span></div>}
    </div>
  );

  const info = (
    <div className={`flex flex-1 flex-col ${list ? 'p-4 sm:p-5' : 'p-3.5'}`}>
      {p.brand && <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{p.brand}</div>}
      <Link to={`/products/${p.slug}`} className={`mt-0.5 font-semibold leading-snug text-slate-900 hover:text-brand-700 ${list ? 'line-clamp-2 text-base' : 'line-clamp-2 text-sm'}`}>{p.name}</Link>
      <div className="mt-1.5"><RatingChip value={p.ratingAvg} count={p.ratingCount} /></div>
      {list && p.highlights?.length > 0 && (
        <ul className="mt-3 hidden space-y-1 text-sm text-slate-500 sm:block">
          {p.highlights.slice(0, 3).map((h: string) => <li key={h} className="flex items-start gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />{h}</li>)}
        </ul>
      )}
      <div className="mt-2.5"><Price price={p.price} mrp={p.mrp} size="sm" /></div>
      {p.price >= FREE_SHIPPING && <div className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-emerald-700"><Icon name="truck" className="h-3.5 w-3.5" /> Free delivery</div>}
      <div className={`mt-auto pt-3 ${list ? 'max-w-xs' : ''}`}>
        <button className="btn-outline btn-sm w-full !py-2 transition group-hover:border-transparent group-hover:bg-gradient-to-r group-hover:from-brand-600 group-hover:to-accent-600 group-hover:text-white" disabled={soldOut || adding} onClick={add}>
          <Icon name="bag" className="h-4 w-4" /> {soldOut ? 'Unavailable' : adding ? 'Adding…' : hasOptions ? 'Choose options' : 'Add to cart'}
        </button>
      </div>
    </div>
  );

  return (
    <article className={`card group overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-lift ${list ? 'flex' : 'flex flex-col'} ${className}`}>
      {image}
      {info}
    </article>
  );
}
