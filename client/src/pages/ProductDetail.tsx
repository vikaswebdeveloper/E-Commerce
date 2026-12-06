import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { Icon } from '../components/icons';
import { Breadcrumbs, Carousel, Empty, ErrorBox, Img, Price, Skeleton, ReviewsSkeleton, Stars, Tabs, useAsync } from '../components/ui';
import { useApp } from '../context/app';
import { api } from '../lib/api';
import { BRAND, pageTitle } from '../lib/brand';
import { date, deliveryWindow, discountPct, money } from '../lib/format';
import { pushRecent, useRecent } from '../lib/recent';
import Questions from '../components/Questions';
import { MAX_COMPARE, useCompare } from '../lib/compare';

/** Main image with a magnifier on hover (desktop) and thumbnail strip. */
function Gallery({ images, name }: { images: string[]; name: string }) {
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { setI(0); }, [images]);
  const move = (e: React.MouseEvent) => {
    const r = box.current!.getBoundingClientRect();
    setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  };
  const list = images.length ? images : [''];
  return (
    // CSS grid (not flex): the main image is a fixed 1:1 box whose height always follows its width,
    // so the gallery can never be shorter than its image and overlap the content below.
    <div className={`grid gap-3 ${list.length > 1 ? 'lg:grid-cols-[72px_minmax(0,1fr)]' : ''}`}>
      {list.length > 1 && (
        <div className="order-2 flex gap-2 overflow-x-auto pb-1 lg:order-1 lg:flex-col lg:self-start lg:overflow-visible lg:pb-0" role="tablist" aria-label="Product images">
          {list.map((src, n) => (
            <button key={src} role="tab" aria-selected={n === i} aria-label={`Image ${n + 1}`} onClick={() => setI(n)} className={`h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl border-2 transition ${n === i ? 'border-brand-600' : 'border-transparent opacity-70 hover:opacity-100'}`}>
              <Img src={src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      <div
        ref={box}
        onMouseMove={move}
        onMouseLeave={() => setZoom(null)}
        className="group relative order-1 aspect-square w-full min-w-0 cursor-zoom-in overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 lg:order-2"
      >
        <Img src={list[i]} alt={name} fetchPriority="high" className="h-full w-full object-cover transition-transform duration-150" style={zoom ? { transform: 'scale(2)', transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined} />
        <span className="pointer-events-none absolute bottom-3 right-3 hidden items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-slate-600 shadow-card md:inline-flex"><Icon name="zoom" className="h-3.5 w-3.5" /> Hover to zoom</span>
      </div>
    </div>
  );
}

function DeliveryCheck() {
  const [pin, setPin] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const check = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[1-9]\d{5}$/.test(pin)) { setResult(null); return setErr('Enter a valid 6-digit pincode'); }
    setErr('');
    setResult(deliveryWindow(3, 6));
  };
  return (
    <div className="rounded-2xl border border-slate-200 p-4">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><Icon name="mapPin" className="h-4 w-4 text-brand-600" /> Delivery options</div>
      <form onSubmit={check} className="flex gap-2">
        <label className="sr-only" htmlFor="pin">Pincode</label>
        <input id="pin" className="input !py-2" inputMode="numeric" maxLength={6} placeholder="Enter pincode" value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setResult(null); }} />
        <button className="btn-outline">Check</button>
      </form>
      {err && <p className="mt-2 text-xs text-red-600">{err}</p>}
      {result && (
        <ul className="mt-3 space-y-1.5 text-sm">
          <li className="flex items-center gap-2"><Icon name="truck" className="h-4 w-4 text-emerald-700" /> Estimated delivery <b>{result}</b></li>
          <li className="flex items-center gap-2 text-slate-500"><Icon name="card" className="h-4 w-4" /> Cash on delivery available</li>
        </ul>
      )}
    </div>
  );
}

export default function ProductDetail() {
  const { slug } = useParams();
  const { user, wishlist, toggleWish, addToCart, toast } = useApp();
  const cmp = useCompare();
  const nav = useNavigate();
  const { data, loading, error } = useAsync(() => api.get(`/api/products/${slug}`), [slug]);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<Record<string, string>>({});
  const p = data?.product;
  const recent = useRecent(p?.id);

  useEffect(() => {
    setQty(1);
    if (!p) return;
    // Start on the first option combination that is in stock.
    setSel(p.variants?.find((v: any) => v.stock > 0)?.attrs ?? {});
    document.title = pageTitle(p.name);
    pushRecent({ id: p.id, slug: p.slug, name: p.name, price: p.price, mrp: p.mrp, image: p.images?.[0] ?? null, brand: p.brand });
    return () => { document.title = BRAND.title; };
  }, [p]);

  if (loading) {
    return (
      <div className="grid gap-10 lg:grid-cols-2" role="status" aria-label="Loading product">
        <Skeleton className="aspect-square" />
        <div className="space-y-4"><Skeleton className="h-4 w-24" /><Skeleton className="h-10 w-3/4" /><Skeleton className="h-6 w-40" /><Skeleton className="h-12 w-56" /><Skeleton className="h-28 w-full" /><Skeleton className="h-14 w-full" /></div>
      </div>
    );
  }
  if (error || !p) return <Empty icon="search" title="Product not found" hint="It may have been removed or the link is wrong." action={<Link to="/products" className="btn-primary">Browse products</Link>} />;

  const options: { name: string; values: string[] }[] = p.options ?? [];
  const variants: any[] = p.variants ?? [];
  const chosen = options.length ? variants.find((v) => options.every((o) => v.attrs?.[o.name] === sel[o.name])) : null;
  const needsChoice = options.length > 0 && !chosen;
  // What the shopper is looking at: the chosen variant, or the product's summary (lowest price, total stock).
  const eff = { price: chosen?.price ?? p.price, mrp: chosen?.mrp ?? p.mrp, stock: chosen ? chosen.stock : p.stock };
  /** A value is unavailable when no in-stock variant has it together with the other selected options. */
  const valueAvailable = (opt: string, val: string) =>
    variants.some((v) => v.stock > 0 && v.attrs?.[opt] === val && options.every((o) => o.name === opt || !sel[o.name] || v.attrs?.[o.name] === sel[o.name]));
  const off = discountPct(eff.price, eff.mrp);
  const max = Math.min(eff.stock, 10);
  const wished = wishlist.has(p.id);

  const add = async (buyNow = false) => {
    if (needsChoice) { toast('Please choose an option first', 'err'); return; }
    setBusy(true);
    const ok = await addToCart(p.id, qty, { openDrawer: !buyNow, variantId: chosen?.id ?? null });
    setBusy(false);
    if (ok && buyNow) nav('/checkout');
  };
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: p.name, url });
      else { await navigator.clipboard.writeText(url); toast('Link copied'); }
    } catch { /* user cancelled */ }
  };

  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, image: p.images, description: p.description, brand: p.brand ? { '@type': 'Brand', name: p.brand } : undefined,
    ...(p.ratingCount ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.ratingAvg, reviewCount: p.ratingCount } } : {}),
    offers: { '@type': 'Offer', priceCurrency: 'INR', price: p.price / 100, availability: p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
  };

  return (
    <div className="space-y-14">
      <div>
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: p.category.name, to: `/products?category=${p.category.slug}` }, { label: p.name }]} />
        <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-12">
          <Gallery images={p.images} name={p.name} />

          <div className="lg:sticky lg:top-24 lg:self-start">
            {p.brand && <Link to={`/products?brand=${encodeURIComponent(p.brand)}`} className="text-xs font-bold uppercase tracking-wider text-brand-600 hover:underline">{p.brand}</Link>}
            <h1 className="mt-1 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{p.name}</h1>
            <a href="#reviews" className="mt-2 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800">
              <Stars value={p.ratingAvg} /> <span className="font-semibold text-slate-700">{p.ratingAvg.toFixed(1)}</span> · {p.ratingCount} review{p.ratingCount === 1 ? '' : 's'}
            </a>

            <div className="mt-5 rounded-2xl bg-slate-100/70 p-4">
              {needsChoice && <span className="mr-1 text-sm font-medium text-slate-500">From</span>}<Price price={eff.price} mrp={eff.mrp} size="lg" />
              <p className="mt-1 text-xs text-slate-500">Inclusive of all taxes{off > 0 ? ` · You save ${money(eff.mrp - eff.price)}` : ''}</p>
            </div>

            <div className="mt-4 flex flex-wrap gap-2" aria-label="Available offers">
              {[['WELCOME10', '10% off first order'], ['FLAT200', '₹200 off over ₹2,000'], ['FREESHIP', 'Free delivery over ₹300']].map(([c, t]) => (
                <span key={c} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-800"><Icon name="tag" className="h-3.5 w-3.5" /><b>{c}</b> · {t}</span>
              ))}
            </div>

            {options.map((o) => (
              <fieldset key={o.name} className="mt-5">
                <legend className="mb-2 text-sm font-semibold text-slate-800">{o.name}: <span className="font-normal text-slate-500">{sel[o.name] ?? 'Choose'}</span></legend>
                <div className="flex flex-wrap gap-2">
                  {o.values.map((val) => {
                    const on = sel[o.name] === val;
                    const ok = valueAvailable(o.name, val);
                    return (
                      <button key={val} type="button" aria-pressed={on} onClick={() => setSel({ ...sel, [o.name]: val })} className={`min-w-[3rem] rounded-xl border-2 px-3.5 py-2 text-sm font-semibold transition ${on ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-700 hover:border-slate-400'} ${ok ? '' : 'text-slate-400 line-through'}`}>
                        {val}{!ok && <span className="sr-only"> (out of stock)</span>}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}

            <div className="mt-5 text-sm font-semibold">
              {needsChoice ? <span className="text-slate-500">Select an available combination</span> : eff.stock === 0 ? <span className="inline-flex items-center gap-1.5 text-red-600"><Icon name="alert" className="h-4 w-4" /> Out of stock</span>
                : eff.stock <= 5 ? <span className="inline-flex items-center gap-1.5 text-amber-700"><Icon name="clock" className="h-4 w-4" /> Hurry, only {eff.stock} left!</span>
                : <span className="inline-flex items-center gap-1.5 text-emerald-700"><Icon name="checkCircle" className="h-4 w-4" /> In stock</span>}
            </div>

            {eff.stock > 0 && !needsChoice && (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center rounded-xl border border-slate-300">
                  <button className="px-3.5 py-3 disabled:opacity-40" disabled={qty <= 1} onClick={() => setQty(qty - 1)} aria-label="Decrease quantity"><Icon name="minus" className="h-4 w-4" /></button>
                  <span className="w-9 text-center font-semibold" aria-live="polite">{qty}</span>
                  <button className="px-3.5 py-3 disabled:opacity-40" disabled={qty >= max} onClick={() => setQty(qty + 1)} aria-label="Increase quantity"><Icon name="plus" className="h-4 w-4" /></button>
                </div>
                <button className="btn-primary btn-lg min-w-[10rem] flex-1" disabled={busy} onClick={() => add()}><Icon name="bag" className="h-5 w-5" /> Add to cart</button>
              </div>
            )}
            <div className="mt-3 flex gap-3">
              {eff.stock > 0 && !needsChoice && <button className="btn-dark btn-lg flex-1" disabled={busy} onClick={() => add(true)}>Buy now</button>}
              <button className={`btn-outline btn-lg ${eff.stock === 0 || needsChoice ? 'flex-1' : '!px-4'}`} aria-pressed={wished} onClick={() => toggleWish(p.id)} aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'}>
                <Icon name="heart" className={`h-5 w-5 ${wished ? 'fill-rose-500 stroke-rose-500' : ''}`} />{(eff.stock === 0 || needsChoice) && <span>{wished ? 'Saved' : 'Save for later'}</span>}
              </button>
              <button className="btn-outline btn-lg !px-4" aria-pressed={cmp.has(p.id)} onClick={() => { if (!cmp.toggle({ id: p.id, name: p.name, image: p.images?.[0] ?? null })) toast(`You can compare up to ${MAX_COMPARE} products`); }} aria-label={cmp.has(p.id) ? 'Remove from compare' : 'Add to compare'}><Icon name="compare" className={`h-5 w-5 ${cmp.has(p.id) ? 'text-brand-600' : ''}`} /></button>
              <button className="btn-outline btn-lg !px-4" onClick={share} aria-label="Share this product"><Icon name="share" className="h-5 w-5" /></button>
            </div>

            <div className="mt-5"><DeliveryCheck /></div>

            <ul className="mt-5 grid grid-cols-2 gap-3 text-xs text-slate-600">
              {[['truck', 'Free delivery over ₹999'], ['refresh', '7-day easy returns'], ['shieldCheck', 'Secure payments'], ['award', 'Genuine products']].map(([ic, t]) => (
                <li key={t} className="flex items-center gap-2 rounded-xl bg-slate-100/70 px-3 py-2.5"><Icon name={ic as any} className="h-4 w-4 shrink-0 text-brand-600" />{t}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <Tabs
        tabs={[
          {
            id: 'overview', label: 'Overview',
            content: (
              <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
                <div>
                  <h2 className="mb-3 text-lg font-bold">About this item</h2>
                  <p className="leading-relaxed text-slate-600">{p.description}</p>
                  {p.highlights?.length > 0 && (
                    <ul className="mt-5 space-y-2.5">{p.highlights.map((h: string) => <li key={h} className="flex items-start gap-2.5 text-slate-700"><Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />{h}</li>)}</ul>
                  )}
                </div>
                <div className="card h-fit overflow-hidden">
                  <h3 className="border-b border-slate-100 px-5 py-3 font-bold">Details</h3>
                  <dl className="divide-y divide-slate-100 text-sm">
                    {[['Brand', p.brand ?? '—'], ['Category', p.category.name], ['Availability', p.stock > 0 ? 'In stock' : 'Out of stock'], ['Returns', '7 days'], ['Payment', 'UPI, cards, netbanking, COD'], ['Listed on', date(p.createdAt)]].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-4 px-5 py-2.5"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
                    ))}
                  </dl>
                </div>
              </div>
            ),
          },
          { id: 'reviews', label: 'Reviews', badge: p.ratingCount, content: <Reviews productId={p.id} avg={p.ratingAvg} count={p.ratingCount} /> },
          { id: 'questions', label: 'Questions', content: <Questions productId={p.id} /> },
          {
            id: 'shipping', label: 'Shipping & returns',
            content: (
              <div className="max-w-2xl space-y-3 text-slate-600">
                <p>Orders are dispatched within 24 hours and usually arrive in 3–6 business days. Delivery is free on orders of ₹999 and above; otherwise a flat ₹49 applies.</p>
                <p>Not happy? You can return an unused item within 7 days of delivery. Prepaid orders are refunded to the original payment method; cash-on-delivery refunds are sent by bank transfer.</p>
              </div>
            ),
          },
        ]}
      />

      {data.related.length > 0 && (
        <section>
          <h2 className="section-title mb-5">You may also like</h2>
          <Carousel>{data.related.map((r: any) => <div key={r.id} className="w-[46%] shrink-0 snap-start sm:w-[31%] lg:w-[23.7%]"><ProductCard p={r} className="h-full" /></div>)}</Carousel>
        </section>
      )}
      {recent.length > 0 && (
        <section>
          <h2 className="section-title mb-5">Recently viewed</h2>
          <Carousel>{recent.map((r) => (
            <Link key={r.id} to={`/products/${r.slug}`} className="card group w-40 shrink-0 snap-start overflow-hidden transition hover:shadow-lift sm:w-48">
              <Img src={r.image ?? undefined} alt={r.name} loading="lazy" className="aspect-square w-full object-cover" />
              <div className="p-3"><div className="line-clamp-2 text-sm font-semibold">{r.name}</div><div className="mt-1 text-sm font-bold">{money(r.price)}</div></div>
            </Link>
          ))}</Carousel>
        </section>
      )}

      {/* Sticky mobile buy bar (sits above the bottom tab bar) */}
      {p.stock > 0 && (
        <div className="fixed inset-x-0 bottom-[57px] z-20 flex items-center gap-3 border-t border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur md:hidden">
          <div className="min-w-0 flex-1"><div className="truncate text-xs text-slate-500">{p.name}</div><div className="font-display text-lg font-bold">{money(p.price)}</div></div>
          <button className="btn-primary" disabled={busy} onClick={() => add()}><Icon name="bag" className="h-4 w-4" /> Add</button>
        </div>
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
    </div>
  );
}

function Reviews({ productId, avg, count }: { productId: string; avg: number; count: number }) {
  const { user, toast } = useApp();
  const { data, loading, reload } = useAsync(() => api.get(`/api/reviews/product/${productId}`), [productId, user?.id]);
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = data?.reviews.find((r: any) => r.mine);
  const total = data?.distribution.reduce((s: number, d: any) => s + d.count, 0) ?? 0;

  useEffect(() => {
    if (mine) { setRating(mine.rating); setTitle(mine.title ?? ''); setComment(mine.comment); }
  }, [mine?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!rating) return setErr('Please select a star rating');
    setBusy(true);
    try {
      await api.put(`/api/reviews/product/${productId}`, { rating, title: title || undefined, comment });
      toast('Thanks for your review!');
      reload();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    await api.del(`/api/reviews/product/${productId}`);
    setRating(0); setTitle(''); setComment('');
    toast('Review deleted');
    reload();
  };

  if (loading) return <ReviewsSkeleton />;
  return (
    <div id="reviews" className="grid gap-8 lg:grid-cols-[300px_1fr]">
      <div className="space-y-5">
        <div className="card p-5 text-center">
          <div className="font-display text-5xl font-extrabold">{count ? avg.toFixed(1) : '–'}</div>
          <div className="mt-2 flex justify-center"><Stars value={avg} size={20} /></div>
          <div className="mt-1 text-sm text-slate-500">{count} review{count === 1 ? '' : 's'}</div>
          <div className="mt-4 space-y-2">
            {[...data.distribution].reverse().map((d: any) => (
              <div key={d.stars} className="flex items-center gap-2 text-sm">
                <span className="w-7 text-slate-600">{d.stars}★</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-amber-400" style={{ width: `${total ? (d.count / total) * 100 : 0}%` }} /></div>
                <span className="w-6 text-right text-xs text-slate-500">{d.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="space-y-6">
        {user ? (
          <form onSubmit={submit} className="card space-y-3 p-5">
            <h3 className="font-bold">{mine ? 'Update your review' : 'Write a review'}</h3>
            <Stars value={rating} size={28} onChange={setRating} />
            <input className="input" placeholder="Summarise your experience (optional)" maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />
            <textarea className="input" rows={3} placeholder="What did you like or dislike? How did you use it?" maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} required minLength={3} />
            <ErrorBox msg={err} />
            <div className="flex gap-2"><button className="btn-dark" disabled={busy}>{mine ? 'Update review' : 'Submit review'}</button>{mine && <button type="button" className="btn-ghost text-red-600" onClick={remove}>Delete</button>}</div>
          </form>
        ) : (
          <div className="card p-5 text-sm"><Link to="/login" className="font-semibold text-brand-600 hover:underline">Sign in</Link> to write a review.</div>
        )}
        {data.reviews.length === 0 ? <p className="text-sm text-slate-500">No reviews yet. Be the first to review this product.</p> : data.reviews.map((r: any) => (
          <article key={r.id} className="border-b border-slate-200 pb-6">
            <div className="flex flex-wrap items-center gap-2"><Stars value={r.rating} size={15} />{r.title && <h4 className="font-semibold">{r.title}</h4>}</div>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">{r.comment}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-medium text-slate-600">{r.userName}</span><span>·</span><span>{date(r.createdAt)}</span>
              {r.verifiedPurchase && <span className="badge bg-emerald-50 text-emerald-700"><Icon name="checkCircle" className="h-3 w-3" /> Verified purchase</span>}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
