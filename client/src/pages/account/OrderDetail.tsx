import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/icons';
import { BackLink, Empty, ErrorBox, Img, Modal, Notice, Skeleton, StatusBadge, useAsync } from '../../components/ui';
import { useApp } from '../../context/app';
import { api } from '../../lib/api';
import { BRAND } from '../../lib/brand';
import { RETURN_REASONS, dateTime, money } from '../../lib/format';

const PROGRESS: Record<string, number> = { PENDING_PAYMENT: 0, PAID: 1, PROCESSING: 2, SHIPPED: 3, DELIVERED: 4 };
const RETURN_WINDOW_DAYS = 7;

const RETURN_STYLE: Record<string, string> = { REQUESTED: 'bg-amber-100 text-amber-800', APPROVED: 'bg-blue-100 text-blue-800', REJECTED: 'bg-slate-200 text-slate-700', REFUNDED: 'bg-emerald-100 text-emerald-800' };

/** `guestOrder`: rendered by the public tracking page for orders placed without an account (read-only, no account actions). */
export default function OrderDetail({ guestOrder, placed }: { guestOrder?: any; placed?: boolean } = {}) {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { toast, setCart, setCartOpen } = useApp();
  const guest = !!guestOrder;
  const { data, loading, error, reload } = useAsync(() => (guestOrder ? Promise.resolve({ order: guestOrder }) : api.get(`/api/orders/${id}`)), [id, guestOrder?.id]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [returning, setReturning] = useState(false);
  const [reason, setReason] = useState('DEFECTIVE');
  const [details, setDetails] = useState('');

  if (loading) return <div className="space-y-4"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-28" /><Skeleton className="h-64" /></div>;
  if (error || !data) return <Empty icon="package" title="Order not found" action={<Link to="/account/orders" className="btn-primary">My orders</Link>} />;

  const o = data.order;
  const a = o.shippingAddress;
  const stepIdx = PROGRESS[o.status] ?? -1;
  const closed = o.status === 'CANCELLED' || o.status === 'REFUNDED';
  const cancellable = ['PENDING_PAYMENT', 'PAID', 'PROCESSING'].includes(o.status);
  const deliveredAt = o.deliveredAt ?? o.updatedAt;
  const canReturn = o.status === 'DELIVERED' && !o.returnRequest && Date.now() - new Date(deliveredAt).getTime() < RETURN_WINDOW_DAYS * 86400_000;
  const steps = [
    { label: 'Order placed', at: o.createdAt }, { label: o.paymentMethod === 'COD' ? 'Confirmed' : 'Payment received' }, { label: 'Packed' },
    { label: 'Shipped', at: o.shippedAt }, { label: 'Delivered', at: o.deliveredAt },
  ];

  const cancel = async () => {
    if (!window.confirm('Cancel this order?' + (o.paymentStatus === 'PAID' && o.paymentMethod === 'RAZORPAY' ? ' Your payment will be refunded.' : ''))) return;
    setBusy(true); setErr('');
    try { await api.post(`/api/orders/${o.id}/cancel`); toast('Order cancelled'); reload(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  const payNow = async () => {
    setBusy(true); setErr('');
    try {
      const { payment } = await api.post(`/api/orders/${o.id}/pay`);
      if (payment.keyId === 'rzp_mock_key') {
        if (!window.confirm(`MOCK PAYMENT: pay ${money(payment.amount)}?`)) return;
        const sig = await api.post('/api/payments/mock-pay', { razorpayOrderId: payment.razorpayOrderId });
        await api.post('/api/payments/verify', sig);
        toast('Payment successful');
        reload();
        return;
      }
      if (!window.Razorpay) {
        await new Promise<void>((res, rej) => {
          const s = document.createElement('script');
          s.src = 'https://checkout.razorpay.com/v1/checkout.js';
          s.onload = () => res(); s.onerror = () => rej(new Error('Could not load payment window'));
          document.body.appendChild(s);
        });
      }
      new window.Razorpay({
        key: payment.keyId, amount: payment.amount, currency: payment.currency, order_id: payment.razorpayOrderId, name: BRAND.name, theme: { color: '#7c3aed' },
        handler: async (r: any) => { try { await api.post('/api/payments/verify', r); toast('Payment successful'); reload(); } catch (e: any) { setErr(e.message); } },
      }).open();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  const buyAgain = async () => {
    setBusy(true);
    try {
      let last: any = null;
      for (const it of o.items) last = await api.post('/api/cart', { productId: it.productId, quantity: it.quantity }).catch(() => null);
      if (last) { setCart(last); setCartOpen(true); } else toast('These items are no longer available', 'err');
    } finally { setBusy(false); }
  };

  const submitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await api.post(`/api/orders/${o.id}/return`, { reason, details: details || undefined }); setReturning(false); toast('Return requested'); reload(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      {!guest && <div className="no-print"><BackLink to="/account/orders">All orders</BackLink></div>}

      {(placed || sp.get('placed')) && (
        <div className="no-print flex items-start gap-4 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 p-5 text-white shadow-lift animate-fade-up">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/20"><Icon name="checkCircle" className="h-6 w-6" /></span>
          <div><div className="font-display text-lg font-bold">Thank you! Your order has been placed.</div><p className="mt-0.5 text-sm text-emerald-50">We've emailed you a confirmation and will let you know when it ships.</p></div>
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Order #{o.id.slice(-8).toUpperCase()}</h1>
          <p className="mt-1 text-sm text-slate-500">Placed on {dateTime(o.createdAt)}</p>
          <p className="hidden text-sm text-slate-500 print:block">Invoice / order summary · {BRAND.name} · {a.fullName}</p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <StatusBadge status={o.status} />
          <button className="btn-outline btn-sm" onClick={() => window.print()}><Icon name="print" className="h-4 w-4" /> Invoice</button>
          {!guest && <button className="btn-outline btn-sm" disabled={busy} onClick={buyAgain}><Icon name="refresh" className="h-4 w-4" /> Buy again</button>}
        </div>
      </div>

      {closed ? (
        <Notice tone="warn">This order was {o.status === 'REFUNDED' ? 'cancelled and your payment was refunded. Refunds take 5–7 business days to show up.' : 'cancelled.'}</Notice>
      ) : (
        <div className="card p-5 sm:p-6">
          <ol className="grid grid-cols-5 gap-1" aria-label="Order progress">
            {steps.map((s, i) => {
              const done = i <= stepIdx;
              return (
                <li key={s.label} className="relative text-center">
                  {i > 0 && <span className={`absolute right-1/2 top-4 -z-0 h-0.5 w-full ${i <= stepIdx ? 'bg-emerald-500' : 'bg-slate-200'}`} />}
                  <span className={`relative z-10 mx-auto grid h-8 w-8 place-items-center rounded-full text-xs font-bold ${done ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-500'}`}>{done ? <Icon name="check" className="h-4 w-4" /> : i + 1}</span>
                  <div className={`mt-2 text-[11px] font-semibold leading-tight sm:text-xs ${done ? 'text-slate-900' : 'text-slate-400'}`}>{s.label}</div>
                  {done && s.at && <div className="mt-0.5 hidden text-[11px] text-slate-400 sm:block">{new Date(s.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</div>}
                </li>
              );
            })}
          </ol>
          {o.trackingNumber && (
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-xl bg-slate-100/70 px-4 py-3 text-sm">
              <span className="inline-flex items-center gap-2 font-semibold"><Icon name="truck" className="h-4 w-4 text-brand-600" /> Shipment details</span>
              {o.courier && <span className="text-slate-600">Courier: <b>{o.courier}</b></span>}
              <span className="text-slate-600">Tracking no: <b className="font-mono">{o.trackingNumber}</b></span>
            </div>
          )}
        </div>
      )}

      {o.returnRequest && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="text-sm"><div className="font-bold">Return request</div><div className="text-slate-500">{RETURN_REASONS[o.returnRequest.reason]} · requested {dateTime(o.returnRequest.createdAt)}</div>{o.returnRequest.adminNote && <div className="mt-1 text-slate-600">Note from our team: “{o.returnRequest.adminNote}”</div>}</div>
          <span className={`badge ${RETURN_STYLE[o.returnRequest.status]}`}>{o.returnRequest.status.charAt(0) + o.returnRequest.status.slice(1).toLowerCase()}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="card divide-y divide-slate-100">
          {o.items.map((i: any) => (
            <div key={i.id} className="flex items-center gap-4 p-4 sm:p-5">
              <Img src={i.image ?? undefined} alt={i.name} className="h-20 w-20 rounded-xl object-cover" />
              <div className="min-w-0 flex-1"><Link to={`/products/${i.productId}`} className="line-clamp-2 font-semibold hover:text-brand-700">{i.name}</Link><div className="mt-0.5 text-sm text-slate-500">{i.variantLabel && <span className="mr-2 badge bg-slate-100 text-slate-700">{i.variantLabel}</span>}{money(i.price)} × {i.quantity}</div></div>
              <div className="font-display font-bold">{money(i.price * i.quantity)}</div>
            </div>
          ))}
        </div>

        <div className="space-y-4">
          <div className="card space-y-2.5 p-5 text-sm">
            <h2 className="font-bold">Payment</h2>
            <div className="flex justify-between"><span className="text-slate-500">Method</span><span className="font-medium">{o.paymentMethod === 'COD' ? 'Cash on delivery' : 'Razorpay (online)'}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Status</span><span className="font-medium capitalize">{o.paymentStatus.toLowerCase()}</span></div>
            <div className="flex justify-between border-t border-slate-100 pt-2.5"><span className="text-slate-500">Subtotal</span><span>{money(o.subtotal)}</span></div>
            {o.discount > 0 && <div className="flex justify-between text-emerald-700"><span>Discount {o.couponCode && `(${o.couponCode})`}</span><span>−{money(o.discount)}</span></div>}
            <div className="flex justify-between"><span className="text-slate-500">Delivery</span><span>{o.shipping ? money(o.shipping) : 'Free'}</span></div>
            <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base font-bold"><span>Total</span><span className="font-display text-lg">{money(o.total)}</span></div>
          </div>
          <div className="card p-5 text-sm">
            <h2 className="mb-1.5 font-bold">Delivery address</h2>
            <div className="text-slate-600">{a.fullName}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}, {a.state} – {a.pincode}<br />{a.phone}</div>
          </div>
          <div className="no-print space-y-2">
            <ErrorBox msg={err} />
            {!guest && o.status === 'PENDING_PAYMENT' && <button className="btn-primary btn-lg w-full" disabled={busy} onClick={payNow}><Icon name="lock" className="h-4 w-4" /> Complete payment · {money(o.total)}</button>}
            {!guest && canReturn && <button className="btn-outline w-full" onClick={() => setReturning(true)}><Icon name="refresh" className="h-4 w-4" /> Return items</button>}
            {!guest && cancellable && <button className="btn-outline w-full text-red-600" disabled={busy} onClick={cancel}>Cancel order</button>}
            <button className="btn-ghost w-full" onClick={() => nav('/contact')}><Icon name="headset" className="h-4 w-4" /> Need help with this order?</button>
          </div>
        </div>
      </div>

      {returning && (
        <Modal title="Return items" onClose={() => setReturning(false)}>
          <form onSubmit={submitReturn} className="space-y-4">
            <p className="text-sm text-slate-500">Returns are accepted within {RETURN_WINDOW_DAYS} days of delivery. Tell us what went wrong and our team will review it.</p>
            <div><label className="label" htmlFor="rr">Reason</label><select id="rr" className="input" value={reason} onChange={(e) => setReason(e.target.value)}>{Object.entries(RETURN_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div><label className="label" htmlFor="rd">Details <span className="font-normal text-slate-400">(optional)</span></label><textarea id="rd" className="input" rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} /></div>
            <ErrorBox msg={err} />
            <div className="flex gap-2"><button className="btn-primary" disabled={busy}>Submit request</button><button type="button" className="btn-outline" onClick={() => setReturning(false)}>Cancel</button></div>
          </form>
        </Modal>
      )}
    </div>
  );
}
