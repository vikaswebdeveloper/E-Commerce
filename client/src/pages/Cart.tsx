import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../components/icons';
import { Breadcrumbs, CartSkeleton, Empty, Img, Skeleton } from '../components/ui';
import { useApp } from '../context/app';
import { api } from '../lib/api';
import { discountPct, FREE_SHIPPING, money, SHIPPING_FEE } from '../lib/format';

export default function Cart() {
  const { cart, cartLoading, setCart, toast, wishlist, toggleWish } = useApp();
  const nav = useNavigate();
  const [busy, setBusy] = useState('');

  const update = async (productId: string, quantity: number) => {
    setBusy(productId);
    try {
      setCart(await api.put(`/api/cart/${productId}`, { quantity }));
    } catch (e: any) {
      toast(e.message, 'err');
    } finally {
      setBusy('');
    }
  };
  const remove = async (productId: string) => setCart(await api.del(`/api/cart/${productId}`));
  const moveToWishlist = async (productId: string) => {
    if (!wishlist.has(productId)) await toggleWish(productId);
    await remove(productId);
  };

  if (cartLoading) return <div><Skeleton className="mb-6 h-9 w-64" /><CartSkeleton /></div>;
  if (cart.items.length === 0)
    return <Empty icon="bag" title="Your cart is empty" hint="Looks like you haven't added anything yet. Let's find something you'll love." action={<Link to="/products" className="btn-primary btn-lg">Start shopping</Link>} />;

  const shipping = cart.subtotal >= FREE_SHIPPING ? 0 : SHIPPING_FEE;
  const blocked = cart.items.some((i) => !i.available);
  const remaining = FREE_SHIPPING - cart.subtotal;
  const savings = cart.items.reduce((s, i) => s + (i.product.mrp - i.product.price) * i.quantity, 0);

  return (
    <div>
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Cart' }]} />
      <h1 className="mb-6 text-2xl font-extrabold tracking-tight sm:text-3xl">Shopping cart <span className="text-base font-medium text-slate-400">({cart.count} item{cart.count === 1 ? '' : 's'})</span></h1>
      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <ul className="space-y-3">
          {cart.items.map((i) => {
            const off = discountPct(i.product.price, i.product.mrp);
            return (
              <li key={i.id} className="card flex gap-4 p-4">
                <Link to={`/products/${i.product.slug}`} className="shrink-0"><Img src={i.product.images[0]} alt={i.product.name} className="h-28 w-28 rounded-xl object-cover sm:h-32 sm:w-32" /></Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <Link to={`/products/${i.product.slug}`} className="line-clamp-2 font-semibold hover:text-brand-700">{i.product.name}</Link>
                    <div className="shrink-0 text-right"><div className="font-display text-lg font-bold">{money(i.product.price * i.quantity)}</div>{off > 0 && <div className="text-xs text-slate-500 line-through">{money(i.product.mrp * i.quantity)}</div>}</div>
                  </div>
                  <div className="mt-1 text-sm text-slate-500">{money(i.product.price)} each{off > 0 && <span className="ml-2 font-semibold text-emerald-700">{off}% off</span>}</div>
                  {!i.available && <div className="mt-1 flex items-center gap-1 text-sm font-medium text-red-600"><Icon name="alert" className="h-4 w-4" /> Only {i.product.stock} available, please reduce the quantity</div>}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-3">
                    <div className="inline-flex items-center rounded-xl border border-slate-300">
                      <button className="px-3 py-2 disabled:opacity-40" disabled={i.quantity <= 1 || busy === i.productId} onClick={() => update(i.productId, i.quantity - 1)} aria-label="Decrease quantity"><Icon name="minus" className="h-4 w-4" /></button>
                      <span className="w-8 text-center text-sm font-semibold">{i.quantity}</span>
                      <button className="px-3 py-2 disabled:opacity-40" disabled={i.quantity >= Math.min(i.product.stock, 20) || busy === i.productId} onClick={() => update(i.productId, i.quantity + 1)} aria-label="Increase quantity"><Icon name="plus" className="h-4 w-4" /></button>
                    </div>
                    <div className="flex items-center gap-4 text-sm">
                      <button className="inline-flex items-center gap-1.5 text-slate-500 hover:text-brand-700" onClick={() => moveToWishlist(i.productId)}><Icon name="heart" className="h-4 w-4" /> Save for later</button>
                      <button className="inline-flex items-center gap-1.5 text-slate-500 hover:text-red-600" onClick={() => remove(i.productId)}><Icon name="trash" className="h-4 w-4" /> Remove</button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
          <li><Link to="/products" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline"><Icon name="chevronLeft" className="h-4 w-4" /> Continue shopping</Link></li>
        </ul>

        <aside className="card h-fit space-y-4 p-5 lg:sticky lg:top-24">
          <h2 className="text-lg font-bold">Order summary</h2>
          {remaining > 0 ? (
            <div className="rounded-xl bg-brand-50 p-3 text-sm text-brand-700">
              Add <b>{money(remaining)}</b> more for <b>free delivery</b>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-brand-100"><div className="h-full rounded-full bg-brand-600" style={{ width: `${(cart.subtotal / FREE_SHIPPING) * 100}%` }} /></div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-700"><Icon name="checkCircle" className="h-4 w-4" /> You've unlocked free delivery</div>
          )}
          <dl className="space-y-2.5 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Subtotal ({cart.count} items)</dt><dd className="font-medium">{money(cart.subtotal)}</dd></div>
            {savings > 0 && <div className="flex justify-between text-emerald-700"><dt>You save</dt><dd className="font-medium">−{money(savings)}</dd></div>}
            <div className="flex justify-between"><dt className="text-slate-500">Delivery</dt><dd className="font-medium">{shipping === 0 ? 'Free' : money(shipping)}</dd></div>
            <div className="flex justify-between border-t border-slate-200 pt-3 text-base"><dt className="font-bold">Total</dt><dd className="font-display text-xl font-extrabold">{money(cart.subtotal + shipping)}</dd></div>
          </dl>
          <p className="text-xs text-slate-400">Have a coupon? You can apply it at checkout.</p>
          <button className="btn-primary btn-lg w-full" disabled={blocked} onClick={() => nav('/checkout')}><Icon name="lock" className="h-4 w-4" /> Proceed to checkout</button>
          <ul className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center text-[11px] text-slate-500">
            <li><Icon name="shieldCheck" className="mx-auto mb-1 h-5 w-5 text-emerald-700" />Secure checkout</li>
            <li><Icon name="refresh" className="mx-auto mb-1 h-5 w-5 text-emerald-700" />7-day returns</li>
            <li><Icon name="truck" className="mx-auto mb-1 h-5 w-5 text-emerald-700" />Fast delivery</li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
