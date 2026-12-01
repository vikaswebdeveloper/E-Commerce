import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/app';
import { api } from '../lib/api';
import { FREE_SHIPPING, money } from '../lib/format';
import { Icon } from './icons';
import { Drawer, Img } from './ui';

/** Slide-over mini cart: opens after "Add to cart" so shoppers never lose their place. */
export default function CartDrawer() {
  const { cart, setCart, cartOpen, setCartOpen, toast, user } = useApp();
  const nav = useNavigate();
  const [busy, setBusy] = useState('');
  const remaining = FREE_SHIPPING - cart.subtotal;
  const progress = Math.min(100, (cart.subtotal / FREE_SHIPPING) * 100);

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

  return (
    <Drawer
      open={cartOpen}
      onClose={() => setCartOpen(false)}
      title={`Your cart (${cart.count})`}
      footer={
        cart.items.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm"><span className="text-slate-500">Subtotal</span><span className="font-display text-lg font-bold">{money(cart.subtotal)}</span></div>
            <p className="text-xs text-slate-400">Delivery and discounts are calculated at checkout.</p>
            <button className="btn-primary btn-lg w-full" disabled={cart.items.some((i) => !i.available)} onClick={() => { setCartOpen(false); nav('/checkout'); }}>
              <Icon name="lock" className="h-4 w-4" /> Checkout securely
            </button>
            <Link to="/cart" onClick={() => setCartOpen(false)} className="btn-outline w-full">View full cart</Link>
          </div>
        )
      }
    >
      {!user || cart.items.length === 0 ? (
        <div className="flex h-full flex-col items-center justify-center px-6 py-16 text-center">
          <div className="mb-4 grid h-20 w-20 place-items-center rounded-full bg-brand-50 text-brand-600"><Icon name="bag" className="h-10 w-10" /></div>
          <h3 className="text-lg font-bold">Your cart is empty</h3>
          <p className="mt-1 text-sm text-slate-500">Looks like you haven't added anything yet.</p>
          <Link to="/products" onClick={() => setCartOpen(false)} className="btn-primary mt-6">Start shopping</Link>
        </div>
      ) : (
        <>
          <div className="border-b border-slate-100 bg-slate-50 px-5 py-3">
            {remaining > 0 ? (
              <p className="text-sm">Add <b>{money(remaining)}</b> more for <b className="text-emerald-600">free delivery</b></p>
            ) : (
              <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-600"><Icon name="checkCircle" className="h-4 w-4" /> You've unlocked free delivery</p>
            )}
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${progress}%` }} /></div>
          </div>
          <ul className="divide-y divide-slate-100 px-5">
            {cart.items.map((i) => (
              <li key={i.id} className="flex gap-3 py-4">
                <Link to={`/products/${i.product.slug}`} onClick={() => setCartOpen(false)} className="shrink-0">
                  <Img src={i.product.images[0]} alt={i.product.name} className="h-20 w-20 rounded-xl object-cover" />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link to={`/products/${i.product.slug}`} onClick={() => setCartOpen(false)} className="line-clamp-2 text-sm font-semibold hover:text-brand-700">{i.product.name}</Link>
                  <div className="mt-0.5 text-sm text-slate-500">{money(i.product.price)}</div>
                  {!i.available && <div className="mt-1 text-xs font-medium text-red-600">Only {i.product.stock} left</div>}
                  <div className="mt-2 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-lg border border-slate-300">
                      <button className="px-2.5 py-1 disabled:opacity-40" disabled={i.quantity <= 1 || busy === i.productId} onClick={() => update(i.productId, i.quantity - 1)} aria-label="Decrease quantity"><Icon name="minus" className="h-3.5 w-3.5" /></button>
                      <span className="w-7 text-center text-sm font-medium">{i.quantity}</span>
                      <button className="px-2.5 py-1 disabled:opacity-40" disabled={i.quantity >= Math.min(i.product.stock, 20) || busy === i.productId} onClick={() => update(i.productId, i.quantity + 1)} aria-label="Increase quantity"><Icon name="plus" className="h-3.5 w-3.5" /></button>
                    </div>
                    <button className="text-slate-400 hover:text-red-600" onClick={() => remove(i.productId)} aria-label={`Remove ${i.product.name}`}><Icon name="trash" className="h-4 w-4" /></button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Drawer>
  );
}
