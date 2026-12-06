import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import AddressForm from '../components/AddressForm';
import { Icon } from '../components/icons';
import { CartSkeleton, ErrorBox, Img, Notice, Skeleton, useAsync } from '../components/ui';
import { useApp } from '../context/app';
import { ApiError, api } from '../lib/api';
import { BRAND, pageTitle } from '../lib/brand';
import { writeGuestCart } from '../lib/guestCart';
import { FREE_SHIPPING, money, SHIPPING_FEE } from '../lib/format';

declare global {
  interface Window { Razorpay?: any }
}

function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

const STEPS = ['Address', 'Payment', 'Review'];

function Stepper({ step, onGo }: { step: number; onGo: (n: number) => void }) {
  return (
    <ol className="mb-8 flex items-center" aria-label="Checkout progress">
      {STEPS.map((s, i) => {
        const n = i + 1;
        const done = n < step;
        return (
          <li key={s} className="flex flex-1 items-center last:flex-none">
            <button disabled={!done} onClick={() => onGo(n)} aria-current={n === step ? 'step' : undefined} className="flex items-center gap-2.5 disabled:cursor-default">
              <span className={`grid h-9 w-9 place-items-center rounded-full text-sm font-bold transition ${done ? 'bg-emerald-700 text-white' : n === step ? 'bg-brand-600 text-white shadow-lift' : 'bg-slate-200 text-slate-500'}`}>
                {done ? <Icon name="check" className="h-4 w-4" /> : n}
              </span>
              <span className={`hidden text-sm font-semibold sm:inline ${n === step ? 'text-slate-900' : 'text-slate-500'}`}>{s}</span>
            </button>
            {i < STEPS.length - 1 && <div className={`mx-3 h-0.5 flex-1 rounded ${done ? 'bg-emerald-600' : 'bg-slate-200'}`} />}
          </li>
        );
      })}
    </ol>
  );
}

export default function Checkout() {
  const { cart, cartLoading, user, refreshCart, setCart, toast } = useApp();
  const quoteReset = async () => setCart({ items: [], subtotal: 0, count: 0 });
  const nav = useNavigate();
  const guest = !user;
  const addrs = useAsync(() => (user ? api.get('/api/addresses') : Promise.resolve({ addresses: [] })), [user?.id]);
  const [guestAddr, setGuestAddr] = useState<any>(null);
  const [step, setStep] = useState(1);
  const [addressId, setAddressId] = useState('');
  const [adding, setAdding] = useState(false);
  const [method, setMethod] = useState<'RAZORPAY' | 'COD'>('RAZORPAY');
  const [code, setCode] = useState('');
  const [applied, setApplied] = useState<{ code: string; discount: number } | null>(null);
  const [couponErr, setCouponErr] = useState('');
  const [err, setErr] = useState('');
  const [needVerify, setNeedVerify] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = pageTitle('Checkout');
    return () => { document.title = BRAND.title; };
  }, []);
  useEffect(() => {
    const list = addrs.data?.addresses;
    if (list?.length && !addressId) setAddressId((list.find((a: any) => a.isDefault) ?? list[0]).id);
  }, [addrs.data, addressId]);

  // Wait for the real cart: otherwise a page refresh would see an empty cart and bounce you away.
  if (cartLoading) return <div><Skeleton className="mb-8 h-9 w-48" /><CartSkeleton /></div>;
  if (cart.items.length === 0 && !busy) return <Navigate to="/cart" replace />;

  const address = guest ? guestAddr : addrs.data?.addresses.find((a: any) => a.id === addressId);
  const guestCodTooBig = guest && cart.subtotal > 500_000;
  const lines = cart.items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity }));
  const discount = applied?.discount ?? 0;
  const after = cart.subtotal - discount;
  const shipping = after >= FREE_SHIPPING ? 0 : SHIPPING_FEE;
  const total = after + shipping;

  const applyCoupon = async () => {
    setCouponErr('');
    try {
      const r = await api.post('/api/coupons/validate', guest ? { code, items: lines } : { code });
      setApplied({ code: r.code, discount: r.discount });
      toast(`Coupon ${r.code} applied`);
    } catch (e: any) {
      setApplied(null);
      setCouponErr(e.message);
    }
  };

  /** Where to send the shopper once an order exists: their account page, or the tracking page for guests. */
  const orderPath = (orderId: string, extra = '') => (guest ? `/track?order=${orderId.slice(-8).toUpperCase()}&email=${encodeURIComponent(guestAddr?.email ?? '')}${extra}` : `/account/orders/${orderId}${extra ? '?' + extra.slice(1) : ''}`);
  const finish = async () => {
    if (guest) { writeGuestCart([]); await quoteReset(); } else await refreshCart();
  };

  const verify = async (payload: any, orderId: string) => {
    try {
      await api.post('/api/payments/verify', payload);
      await finish();
      nav(orderPath(orderId, '&placed=1'), { replace: true });
    } catch (e: any) {
      setErr(e.message);
      setBusy(false);
    }
  };

  const pay = async (order: any, payment: any) => {
    if (payment.keyId === 'rzp_mock_key') {
      // Development mock gateway (server has no Razorpay keys configured).
      if (!window.confirm(`MOCK PAYMENT\n\nPay ${money(payment.amount)} for this order?\n(Razorpay keys are not configured: this simulates a successful payment.)`)) {
        setErr('Payment cancelled. Your order is saved; you can complete payment from "My orders".');
        setBusy(false);
        await finish();
        return nav(orderPath(order.id));
      }
      const sig = await api.post('/api/payments/mock-pay', { razorpayOrderId: payment.razorpayOrderId });
      return verify(sig, order.id);
    }
    if (!(await loadRazorpay())) {
      setErr('Could not load the payment window. Check your connection and retry from "My orders".');
      setBusy(false);
      return;
    }
    const rzp = new window.Razorpay({
      key: payment.keyId,
      amount: payment.amount,
      currency: payment.currency,
      order_id: payment.razorpayOrderId,
      name: BRAND.name,
      description: `Order ${order.id.slice(-8).toUpperCase()}`,
      prefill: { name: user?.name ?? guestAddr?.fullName, email: user?.email ?? guestAddr?.email },
      theme: { color: '#7c3aed' },
      handler: (r: any) => verify(r, order.id),
      modal: {
        ondismiss: async () => {
          await finish();
          toast(guest ? 'Payment not completed. Your order will be released shortly; you can place it again.' : 'Payment not completed. You can retry from "My orders".', 'err');
          nav(orderPath(order.id));
        },
      },
    });
    rzp.on('payment.failed', (r: any) => setErr(r?.error?.description ?? 'Payment failed'));
    rzp.open();
  };

  const place = async () => {
    setErr('');
    setNeedVerify(false);
    if (guest ? !guestAddr : !addressId) return setErr('Please add or select a delivery address');
    setBusy(true);
    try {
      const { email, ...ship } = guestAddr ?? {};
      const r = guest
        ? await api.post('/api/orders/guest', { email, address: ship, items: lines, paymentMethod: method, couponCode: applied?.code })
        : await api.post('/api/orders', { addressId, paymentMethod: method, couponCode: applied?.code });
      if (method === 'COD') {
        await finish();
        return nav(orderPath(r.order.id, '&placed=1'), { replace: true });
      }
      await pay(r.order, r.payment);
    } catch (e: any) {
      if (e instanceof ApiError && e.code === 'EMAIL_NOT_VERIFIED') setNeedVerify(true);
      setErr(e.message);
      setBusy(false);
      if (!guest) refreshCart();
    }
  };

  const card = 'card p-5 sm:p-6';
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Checkout</h1>
        <span className="hidden items-center gap-1.5 text-sm text-slate-500 sm:inline-flex"><Icon name="lock" className="h-4 w-4 text-emerald-700" /> Secure checkout</span>
      </div>
      {guest && <div className="mb-4"><Notice tone="info">Checking out as a guest. <Link to="/login" state={{ from: '/checkout' }} className="font-semibold underline">Sign in</Link> to use saved addresses and track orders in your account.</Notice></div>}
      <Stepper step={step} onGo={setStep} />

      <div className="grid gap-8 lg:grid-cols-[1fr_390px]">
        <div className="space-y-5">
          {/* 1. Address */}
          <section className={card}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-bold"><Icon name="mapPin" className="h-5 w-5 text-brand-600" /> Delivery address</h2>
              {step > 1 && (guest || !adding) && <button className="text-sm font-semibold text-brand-600 hover:underline" onClick={() => setStep(1)}>Change</button>}
            </div>
            {step > 1 && address && guest ? (
              <div className="text-sm text-slate-600"><b className="text-slate-900">{address.fullName}</b> · {address.phone} · {address.email}<br />{address.line1}{address.line2 ? `, ${address.line2}` : ''}, {address.city}, {address.state} – {address.pincode}</div>
            ) : guest ? (
              <AddressForm guest initial={guestAddr ?? undefined} onSaved={(a) => { setGuestAddr(a); setStep(2); }} />
            ) : step > 1 && address ? (
              <div className="text-sm text-slate-600"><b className="text-slate-900">{address.fullName}</b> · {address.phone}<br />{address.line1}{address.line2 ? `, ${address.line2}` : ''}, {address.city}, {address.state} – {address.pincode}</div>
            ) : addrs.loading ? <Skeleton className="h-24" /> : adding ? (
              <AddressForm onCancel={() => setAdding(false)} onSaved={(a) => { addrs.reload(); setAddressId(a.id); setAdding(false); }} />
            ) : (
              <>
                {addrs.data.addresses.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center"><p className="text-sm text-slate-500">No saved addresses yet. Add one to continue.</p><button className="btn-primary mt-3" onClick={() => setAdding(true)}>Add delivery address</button></div>
                ) : (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {addrs.data.addresses.map((a: any) => (
                        <label key={a.id} className={`cursor-pointer rounded-xl border-2 p-4 text-sm transition ${addressId === a.id ? 'border-brand-600 bg-brand-50' : 'border-slate-200 hover:border-slate-300'}`}>
                          <div className="flex items-center justify-between"><span className="flex items-center gap-2"><input type="radio" name="addr" className="accent-brand-600" checked={addressId === a.id} onChange={() => setAddressId(a.id)} /><b>{a.fullName}</b></span>{a.isDefault && <span className="badge bg-brand-100 text-brand-700">Default</span>}</div>
                          <div className="mt-2 pl-6 text-slate-600">{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}, {a.state} – {a.pincode}<br />{a.phone}</div>
                        </label>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-3"><button className="btn-outline" onClick={() => setAdding(true)}><Icon name="plus" className="h-4 w-4" /> Add new address</button><button className="btn-primary" disabled={!addressId} onClick={() => setStep(2)}>Deliver to this address</button></div>
                  </>
                )}
              </>
            )}
          </section>

          {/* 2. Payment */}
          <section className={`${card} ${step < 2 ? 'opacity-50' : ''}`} aria-disabled={step < 2}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-bold"><Icon name="card" className="h-5 w-5 text-brand-600" /> Payment method</h2>
              {step > 2 && <button className="text-sm font-semibold text-brand-600 hover:underline" onClick={() => setStep(2)}>Change</button>}
            </div>
            {step === 2 ? (
              <>
                <div className="space-y-3">
                  {([['RAZORPAY', 'Pay online', 'UPI, credit / debit cards, netbanking and wallets, securely via Razorpay', 'shieldCheck'], ['COD', 'Cash on delivery', guestCodTooBig ? 'Guests can pay cash on delivery up to ₹5,000. Pay online, or sign in.' : 'Pay in cash when your order arrives', 'truck']] as const).map(([v, t, d, ic]) => (
                    <label key={v} className={`flex items-start gap-3 rounded-xl border-2 p-4 transition ${v === 'COD' && guestCodTooBig ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'} ${method === v ? 'border-brand-600 bg-brand-50' : 'border-slate-200 hover:border-slate-300'}`}>
                      <input type="radio" name="pm" className="mt-1 accent-brand-600" disabled={v === 'COD' && guestCodTooBig} checked={method === v} onChange={() => setMethod(v)} />
                      <span className="flex-1"><span className="flex items-center gap-2 font-semibold"><Icon name={ic} className="h-4 w-4 text-brand-600" />{t}{v === 'RAZORPAY' && <span className="badge bg-emerald-100 text-emerald-700">Recommended</span>}</span><span className="mt-0.5 block text-sm text-slate-500">{d}</span></span>
                    </label>
                  ))}
                </div>
                <button className="btn-primary mt-4" onClick={() => setStep(3)}>Continue to review</button>
              </>
            ) : step > 2 ? <p className="text-sm text-slate-600">{method === 'COD' ? 'Cash on delivery' : 'Pay online with Razorpay'}</p> : null}
          </section>

          {/* 3. Review */}
          <section className={`${card} ${step < 3 ? 'opacity-50' : ''}`} aria-disabled={step < 3}>
            <h2 className="mb-4 flex items-center gap-2 text-lg font-bold"><Icon name="package" className="h-5 w-5 text-brand-600" /> Review items</h2>
            {step === 3 && (
              <ul className="divide-y divide-slate-100">
                {cart.items.map((i) => (
                  <li key={i.id} className="flex items-center gap-4 py-3.5 text-sm">
                    <Img src={i.product.images[0]} alt="" className="h-16 w-16 rounded-xl object-cover" />
                    <div className="min-w-0 flex-1"><Link to={`/products/${i.product.slug}`} className="line-clamp-1 font-semibold hover:text-brand-700">{i.product.name}</Link><div className="text-slate-500">{i.variantLabel ? `${i.variantLabel} · ` : ''}Qty {i.quantity} × {money(i.product.price)}</div></div>
                    <div className="font-semibold">{money(i.product.price * i.quantity)}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Summary */}
        <aside className="card h-fit space-y-4 p-5 sm:p-6 lg:sticky lg:top-24">
          <h2 className="text-lg font-bold">Order summary</h2>
          <div>
            <label className="label" htmlFor="coupon">Coupon code</label>
            <div className="flex gap-2">
              <input id="coupon" className="input uppercase" placeholder="e.g. WELCOME10" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={30} />
              <button className="btn-outline" onClick={applyCoupon} disabled={!code}>Apply</button>
            </div>
            {couponErr && <p className="mt-1.5 text-xs text-red-600">{couponErr}</p>}
            {applied && <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-emerald-700"><Icon name="checkCircle" className="h-3.5 w-3.5" /> {applied.code} applied · <button className="underline" onClick={() => { setApplied(null); setCode(''); }}>remove</button></p>}
          </div>
          <dl className="space-y-2.5 border-t border-slate-100 pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Subtotal ({cart.count} items)</dt><dd className="font-medium">{money(cart.subtotal)}</dd></div>
            {discount > 0 && <div className="flex justify-between text-emerald-700"><dt>Discount</dt><dd className="font-medium">−{money(discount)}</dd></div>}
            <div className="flex justify-between"><dt className="text-slate-500">Delivery</dt><dd className="font-medium">{shipping === 0 ? 'Free' : money(shipping)}</dd></div>
            <div className="flex justify-between border-t border-slate-200 pt-3 text-base"><dt className="font-bold">Total</dt><dd className="font-display text-xl font-extrabold">{money(total)}</dd></div>
          </dl>
          <ErrorBox msg={err} />
          {needVerify && <Notice tone="warn">Check your inbox for the confirmation link, or use "Resend email" at the top of the page.</Notice>}
          <button className="btn-primary btn-lg w-full" disabled={busy || (guest ? !guestAddr : !addressId) || step < 3} onClick={place}>
            <Icon name="lock" className="h-4 w-4" /> {busy ? 'Processing…' : step < 3 ? 'Complete the steps above' : method === 'COD' ? 'Place order' : `Pay ${money(total)}`}
          </button>
          <p className="text-center text-xs text-slate-400">The final amount is confirmed securely on our server. <Link to="/cart" className="underline">Edit cart</Link></p>
        </aside>
      </div>
    </div>
  );
}
