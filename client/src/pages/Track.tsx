import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Breadcrumbs, ErrorBox } from '../components/ui';
import { Icon } from '../components/icons';
import { api } from '../lib/api';
import OrderDetail from './account/OrderDetail';

/** Order tracking without an account: order number + the email used at checkout. Also the landing page for guest order emails. */
export default function Track() {
  const [sp] = useSearchParams();
  const [order, setOrder] = useState<string>(sp.get('order') ?? '');
  const [email, setEmail] = useState<string>(sp.get('email') ?? '');
  const [found, setFound] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const lookup = async (o: string, e: string) => {
    setBusy(true);
    setErr('');
    try {
      setFound((await api.post('/api/orders/track', { order: o, email: e })).order);
    } catch (x: any) {
      setFound(null);
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  };

  // Links from emails and from guest checkout arrive with the details already filled in.
  useEffect(() => {
    if (sp.get('order') && sp.get('email')) void lookup(sp.get('order')!, sp.get('email')!);
  }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mx-auto max-w-4xl">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Track order' }]} />
      {found ? (
        <div className="space-y-4">
          <OrderDetail guestOrder={found} placed={!!sp.get('placed')} />
          <button className="btn-outline no-print" onClick={() => setFound(null)}>Track another order</button>
        </div>
      ) : (
        <div className="card mx-auto max-w-lg p-6 sm:p-8">
          <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-600"><Icon name="truck" className="h-6 w-6" /></span>
          <h1 className="text-2xl font-extrabold tracking-tight">Track your order</h1>
          <p className="mt-1 text-sm text-slate-500">Enter the order number from your confirmation email and the email address you used at checkout. No account needed.</p>
          <form onSubmit={(e) => { e.preventDefault(); void lookup(order, email); }} className="mt-5 space-y-4">
            <div><label className="label" htmlFor="t-order">Order number</label><input id="t-order" className="input font-mono uppercase" required maxLength={9} placeholder="e.g. 4F9K2QXA" value={order} onChange={(e) => setOrder(e.target.value)} autoComplete="off" /></div>
            <div><label className="label" htmlFor="t-email">Email</label><input id="t-email" type="email" className="input" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
            <ErrorBox msg={err} />
            <button className="btn-primary w-full" disabled={busy}>{busy ? 'Looking…' : 'Track order'}</button>
          </form>
        </div>
      )}
    </div>
  );
}
