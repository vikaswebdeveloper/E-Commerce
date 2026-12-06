import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { Icon, type IconName } from '../components/icons';
import { Carousel, Countdown, Img, ProductCardSkeleton, ProductGridSkeleton, SectionHeader, Skeleton, useAsync } from '../components/ui';
import { api } from '../lib/api';
import { money } from '../lib/format';
import { useRecent } from '../lib/recent';

const photo = (id: string, w = 1600) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=75`;

const SLIDES = [
  { id: '1445205170230-053b83016050', tag: 'New season', title: 'Style that moves with you', text: 'Fresh fashion for every day. Jackets, sneakers, dresses and more, with free delivery over ₹999.', cta: 'Shop fashion', to: '/products?category=fashion', alt: 'Clothes on a rail' },
  { id: '1518770660439-4636190af475', tag: 'Tech week', title: 'Smart tech. Smarter prices.', text: 'Headphones, smartwatches, laptops and more from brands you trust, with up to 40% off.', cta: 'Shop electronics', to: '/products?category=electronics', alt: 'Circuit board close-up' },
  { id: '1493663284031-b7e3aefcae8e', tag: 'Home edit', title: 'Make your space feel like home', text: 'Cosy bedding, kitchen essentials and statement furniture to refresh every room.', cta: 'Shop home & kitchen', to: '/products?category=home-kitchen', alt: 'Bright living room' },
  { id: '1483985988355-763728e1935b', tag: 'Deals of the day', title: 'Up to 50% off, today only', text: 'The biggest discounts on our bestselling products. Grab them before the timer runs out.', cta: 'See all deals', to: '/products?sort=discount', alt: 'Woman carrying shopping bags' },
];

function HeroCarousel() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useRef(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const go = useCallback((n: number) => setI((n + SLIDES.length) % SLIDES.length), []);

  useEffect(() => {
    if (paused || reduced.current) return;
    const t = setInterval(() => setI((x) => (x + 1) % SLIDES.length), 6500);
    return () => clearInterval(t);
  }, [paused]);

  return (
    <section
      className="relative isolate overflow-hidden rounded-3xl bg-ink-950"
      aria-roledescription="carousel"
      aria-label="Featured offers"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="relative h-[440px] sm:h-[420px] lg:h-[480px]">
        {SLIDES.map((s, n) => (
          <div key={s.id} role="group" aria-roledescription="slide" aria-label={`${n + 1} of ${SLIDES.length}`} aria-hidden={n !== i} className={`absolute inset-0 transition-opacity duration-700 ${n === i ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
            <Img src={photo(s.id)} alt={s.alt} loading={n === 0 ? 'eager' : 'lazy'} fetchPriority={n === 0 ? 'high' : undefined} className={`h-full w-full object-cover transition-transform duration-[7000ms] ease-out ${n === i ? 'scale-105' : 'scale-100'}`} />
            <div className="absolute inset-0 bg-gradient-to-r from-ink-950/90 via-ink-950/55 to-transparent" />
            <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-brand-500/30 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-32 right-10 h-80 w-80 rounded-full bg-accent-500/20 blur-3xl" />
            <div className="absolute inset-0 flex items-center">
              <div className="w-full px-6 pb-8 sm:px-12 sm:pb-0 lg:px-16">
                <div className="max-w-xl">
                  <span className="badge bg-white/15 text-white backdrop-blur"><Icon name="sparkle" className="h-3.5 w-3.5" /> {s.tag}</span>
                  <h1 className="mt-4 font-display text-3xl font-extrabold leading-[1.1] !text-white sm:text-5xl">{s.title}</h1>
                  <p className="mt-3 max-w-md text-sm text-ink-300 sm:text-base">{s.text}</p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link to={s.to} tabIndex={n === i ? 0 : -1} className="btn btn-lg bg-[#ffffff] text-ink-900 shadow-lift hover:bg-[#f5f3ff]">{s.cta} <Icon name="arrowRight" className="h-4 w-4" /></Link>
                    {n === 0 && <Link to="/products" tabIndex={n === i ? 0 : -1} className="btn btn-lg border border-white/40 text-white hover:bg-white/10">Browse all</Link>}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="absolute inset-x-0 bottom-4 flex items-center justify-center gap-2" role="tablist" aria-label="Choose slide">
        {SLIDES.map((s, n) => (
          <button key={s.id} role="tab" aria-selected={n === i} aria-label={`Slide ${n + 1}`} onClick={() => go(n)} className={`h-2 rounded-full transition-all ${n === i ? 'w-8 bg-white' : 'w-2 bg-white/50 hover:bg-white/80'}`} />
        ))}
      </div>
      <button onClick={() => go(i - 1)} aria-label="Previous slide" className="absolute left-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/30 md:grid"><Icon name="chevronLeft" /></button>
      <button onClick={() => go(i + 1)} aria-label="Next slide" className="absolute right-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/30 md:grid"><Icon name="chevronRight" /></button>
    </section>
  );
}

const PERKS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'truck', title: 'Free delivery', text: 'On orders over ₹999' },
  { icon: 'refresh', title: '7-day returns', text: 'Hassle-free refunds' },
  { icon: 'shieldCheck', title: 'Secure payments', text: 'UPI, cards, netbanking' },
  { icon: 'headset', title: 'Real support', text: 'We reply within a day' },
];

const CARD_W = 'w-[46%] shrink-0 snap-start sm:w-[31%] lg:w-[23.7%] xl:w-[19%]';

function ProductRow({ state, n = 5 }: { state: ReturnType<typeof useAsync<any>>; n?: number }) {
  const items: any[] = state.data?.items ?? [];
  if (!state.loading && items.length === 0) return null;
  return (
    <Carousel>
      {state.loading
        ? Array.from({ length: n }).map((_, k) => <div key={k} className={CARD_W}><ProductCardSkeleton /></div>)
        : items.map((p) => <div key={p.id} className={CARD_W}><ProductCard p={p} className="h-full" /></div>)}
    </Carousel>
  );
}

export default function Home() {
  const cats = useAsync(() => api.get('/api/categories'), []);
  const deals = useAsync(() => api.get('/api/products', { sort: 'discount', limit: 10 }), []);
  const featured = useAsync(() => api.get('/api/products', { featured: 'true', limit: 8 }), []);
  const popular = useAsync(() => api.get('/api/products', { sort: 'popular', limit: 10 }), []);
  const newest = useAsync(() => api.get('/api/products', { sort: 'newest', limit: 8 }), []);
  const meta = useAsync(() => api.get('/api/products/meta'), []);
  const recent = useRecent();

  return (
    <div className="space-y-14 sm:space-y-16">
      <HeroCarousel />

      {/* Benefits */}
      <section aria-label="Why shop with us" className="-mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {PERKS.map((p) => (
          <div key={p.title} className="card flex items-start gap-3 p-3.5 sm:items-center sm:p-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon name={p.icon} className="h-5 w-5" /></span>
            <div className="min-w-0"><div className="text-sm font-semibold leading-tight">{p.title}</div><div className="mt-0.5 text-xs leading-snug text-slate-500">{p.text}</div></div>
          </div>
        ))}
      </section>

      {/* Categories */}
      <section>
        <SectionHeader title="Shop by category" sub="Find exactly what you need" to="/products" cta="All products" />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-6">
          {cats.loading
            ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5]" />)
            : cats.data?.categories.map((c: any) => (
                <Link key={c.id} to={`/products?category=${c.slug}`} className="group relative aspect-[4/5] overflow-hidden rounded-2xl bg-slate-200">
                  <Img src={c.image} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink-950/85 via-ink-950/20 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-3.5 text-white">
                    <div className="font-display text-base font-bold leading-tight">{c.name}</div>
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-ink-300">{c.productCount} items <Icon name="arrowRight" className="h-3.5 w-3.5 transition group-hover:translate-x-1" /></div>
                  </div>
                </Link>
              ))}
        </div>
      </section>

      {/* Deals of the day */}
      <section>
        <SectionHeader
          title="Deals of the day"
          sub="Biggest discounts, ending soon"
          right={<div className="flex items-center gap-4"><Countdown /><Link to="/products?sort=discount" className="hidden items-center gap-1 text-sm font-semibold text-brand-600 hover:underline sm:inline-flex">View all <Icon name="arrowRight" className="h-4 w-4" /></Link></div>}
        />
        <ProductRow state={deals} />
      </section>

      {/* Promo banners */}
      <section className="grid gap-4 md:grid-cols-2" aria-label="Offers">
        <Link to="/products?sort=discount" className="group relative flex min-h-[170px] items-center overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-accent-600 to-pink-600 p-7 text-white">
          <div className="relative z-10 max-w-[70%]">
            <span className="badge bg-white/20 text-white"><Icon name="gift" className="h-3.5 w-3.5" /> New customers</span>
            <h3 className="mt-3 font-display text-2xl font-extrabold !text-white">Extra 10% off your first order</h3>
            <p className="mt-1 text-sm text-brand-100">Use code <b className="rounded bg-white/20 px-1.5 py-0.5 tracking-wide">WELCOME10</b> at checkout</p>
          </div>
          <Icon name="percent" className="absolute -right-4 -top-4 h-44 w-44 rotate-12 text-white/10 transition group-hover:rotate-6" />
        </Link>
        <Link to="/products" className="group relative flex min-h-[170px] items-center overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 to-teal-700 p-7 text-white">
          <div className="relative z-10 max-w-[70%]">
            <span className="badge bg-white/20 text-white"><Icon name="truck" className="h-3.5 w-3.5" /> Free shipping</span>
            <h3 className="mt-3 font-display text-2xl font-extrabold !text-white">Free delivery over ₹999</h3>
            <p className="mt-1 text-sm text-emerald-50">Fast, tracked delivery across India</p>
          </div>
          <Icon name="package" className="absolute -right-4 -top-4 h-44 w-44 -rotate-12 text-white/10 transition group-hover:-rotate-6" />
        </Link>
      </section>

      {/* Featured */}
      <section>
        <SectionHeader title="Featured picks" sub="Hand-picked by our team" to="/products?featured=true" />
        {featured.loading ? <ProductGridSkeleton n={8} /> : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{(featured.data?.items ?? []).map((p: any) => <ProductCard key={p.id} p={p} />)}</div>
        )}
      </section>

      {/* Best sellers */}
      <section>
        <SectionHeader title="Best sellers" sub="What everyone is buying right now" to="/products?sort=popular" />
        <ProductRow state={popular} />
      </section>

      {/* New arrivals */}
      <section>
        <SectionHeader title="New arrivals" sub="Just landed in store" to="/products?sort=newest" />
        {newest.loading ? <ProductGridSkeleton n={8} /> : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{(newest.data?.items ?? []).map((p: any) => <ProductCard key={p.id} p={p} />)}</div>
        )}
      </section>

      {/* Brands */}
      {(meta.loading || (meta.data?.brands?.length ?? 0) > 0) && (
        <section aria-label="Popular brands">
          <SectionHeader title="Shop by brand" />
          <div className="flex flex-wrap gap-3">
            {meta.loading ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-16 min-w-[7.5rem] flex-1 sm:flex-none sm:w-32" />) : meta.data.brands.map((b: string) => (
              <Link key={b} to={`/products?brand=${encodeURIComponent(b)}`} className="card flex h-16 min-w-[7.5rem] flex-1 items-center justify-center px-5 font-display text-lg font-extrabold tracking-tight text-slate-400 transition hover:border-brand-500 hover:text-brand-700 hover:shadow-lift sm:flex-none">{b}</Link>
            ))}
          </div>
        </section>
      )}

      {/* Recently viewed */}
      {recent.length > 0 && (
        <section>
          <SectionHeader title="Recently viewed" sub="Pick up where you left off" />
          <Carousel>
            {recent.map((r) => (
              <Link key={r.id} to={`/products/${r.slug}`} className="card group w-40 shrink-0 snap-start overflow-hidden transition hover:shadow-lift sm:w-48">
                <Img src={r.image ?? undefined} alt={r.name} loading="lazy" className="aspect-square w-full object-cover transition duration-500 group-hover:scale-105" />
                <div className="p-3"><div className="line-clamp-2 text-sm font-semibold">{r.name}</div><div className="mt-1 text-sm font-bold">{money(r.price)}</div></div>
              </Link>
            ))}
          </Carousel>
        </section>
      )}
    </div>
  );
}
