import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from '../components/icons';
import { Breadcrumbs, ErrorBox } from '../components/ui';
import { useApp } from '../context/app';
import { api } from '../lib/api';
import { BRAND } from '../lib/brand';

const P = ({ children }: { children: React.ReactNode }) => <p className="leading-relaxed text-slate-600">{children}</p>;
const H = ({ children }: { children: React.ReactNode }) => <h2 className="mt-8 text-xl font-bold first:mt-0">{children}</h2>;

function Faq({ items }: { items: [string, string][] }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
      {items.map(([q, a], i) => (
        <div key={q}>
          <button className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold hover:bg-slate-50" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
            {q}<Icon name="chevronDown" className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${open === i ? 'rotate-180' : ''}`} />
          </button>
          {open === i && <div className="px-5 pb-5 text-slate-600 animate-fade-in">{a}</div>}
        </div>
      ))}
    </div>
  );
}

function ContactForm() {
  const { toast } = useApp();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [f, setF] = useState({ name: '', email: '', message: '', website: '' });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await api.post('/api/contact', f);
      setSent(true);
      toast('Message sent');
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (sent) return <div className="card p-8 text-center"><div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Icon name="checkCircle" className="h-8 w-8" /></div><h3 className="text-lg font-bold">Message sent</h3><p className="mt-1 text-slate-500">Thanks! We'll get back to you within one business day.</p></div>;
  return (
    <form className="card space-y-4 p-6" onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="cn">Name</label><input id="cn" className="input" required minLength={2} maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></div>
        <div><label className="label" htmlFor="ce">Email</label><input id="ce" type="email" className="input" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></div>
      </div>
      <div><label className="label" htmlFor="cm">How can we help?</label><textarea id="cm" className="input" rows={5} required minLength={10} maxLength={2000} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></div>
      {/* Honeypot: invisible to people, filled by bots. */}
      <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></label></div>
      <ErrorBox msg={err} />
      <button className="btn-primary btn-lg" disabled={busy}>{busy ? 'Sending…' : 'Send message'}</button>
    </form>
  );
}

const PAGES: Record<string, { title: string; lead: string; icon: IconName; body: React.ReactNode }> = {
  about: {
    title: 'About us', icon: 'store', lead: 'Online shopping that is effortless, honest and reliable.',
    body: (
      <>
        <P>{BRAND.name} started with a simple idea: buying online should feel as good as the product you receive. We work directly with trusted brands so you get genuine products at fair prices, and we handle every order with care from the warehouse to your doorstep.</P>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {([['award', 'Genuine products', 'Sourced directly from brands and authorised distributors.'], ['truck', 'Fast delivery', 'Orders leave our warehouse within 24 hours.'], ['headset', 'Real support', 'A human replies to every message within a business day.']] as [IconName, string, string][]).map(([ic, t, d]) => (
            <div key={t} className="card p-5"><span className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon name={ic} className="h-5 w-5" /></span><div className="font-bold">{t}</div><p className="mt-1 text-sm text-slate-500">{d}</p></div>
          ))}
        </div>
      </>
    ),
  },
  contact: {
    title: 'Contact us', icon: 'headset', lead: 'Questions about an order or a product? We are here to help.',
    body: (
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <ContactForm />
        <div className="space-y-4">
          {([['clock', 'Support hours', 'Mon–Sat, 9am – 7pm IST'], ['mail', 'Email', 'We reply within one business day'], ['package', 'Order help', 'Track or manage orders from your account']] as [IconName, string, string][]).map(([ic, t, d]) => (
            <div key={t} className="card flex items-start gap-3 p-4"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon name={ic} className="h-5 w-5" /></span><div><div className="font-semibold">{t}</div><div className="text-sm text-slate-500">{d}</div></div></div>
          ))}
          <Link to="/faq" className="btn-outline w-full">Browse the FAQ</Link>
        </div>
      </div>
    ),
  },
  faq: {
    title: 'Frequently asked questions', icon: 'info', lead: 'Quick answers to the things people ask most.',
    body: <Faq items={[
      ['How do I track my order?', 'Open "My orders" from your account menu. Every order shows its status, and once it ships you will see the courier and tracking number too.'],
      ['Which payment methods do you accept?', 'UPI, credit and debit cards, netbanking and wallets through Razorpay, plus Cash on Delivery on eligible orders.'],
      ['Can I cancel an order?', 'Yes, until it is shipped. Prepaid orders are refunded to the original payment method automatically.'],
      ['How do returns work?', 'You can request a return within 7 days of delivery from the order page. Once approved, your refund is issued to the original payment method (or by bank transfer for Cash on Delivery).'],
      ['How long do refunds take?', 'Refunds are initiated immediately after approval and reach your account in 5–7 business days, depending on your bank.'],
      ['Is my payment information safe?', 'Yes. Payments are processed by Razorpay. We never see or store your card details.'],
    ]} />,
  },
  shipping: { title: 'Shipping & delivery', icon: 'truck', lead: 'How and when your order reaches you.', body: <><H>Delivery times</H><P>Orders are dispatched within 24 hours and usually arrive in 3–6 business days, depending on your pincode.</P><H>Delivery charges</H><P>Delivery is free on orders of ₹999 and above; otherwise a flat ₹49 fee applies. Coupons are applied before this threshold is checked.</P><H>Tracking</H><P>When your order ships we email you the courier name and tracking number, which also appear on your order page.</P></> },
  returns: { title: 'Returns & refunds', icon: 'refresh', lead: 'Easy returns within 7 days of delivery.', body: <><H>Eligibility</H><P>Return any unused item in its original packaging within 7 days of delivery. Items that arrive damaged, defective or different from what you ordered are always eligible.</P><H>How to return</H><P>Open the order in your account and choose "Return items". Our team reviews each request, usually within one business day, and arranges a pickup.</P><H>Refunds</H><P>Prepaid orders are refunded to the original payment method. Cash on Delivery refunds are sent by bank transfer. Refunds reach you within 5–7 business days.</P></> },
  privacy: { title: 'Privacy policy', icon: 'shield', lead: 'What we collect, why, and the control you have.', body: <><H>What we collect</H><P>Only what we need to process your orders: your name, contact details, delivery address and order history.</P><H>Payments</H><P>Payments are processed by Razorpay. We never see or store your card details.</P><H>Your control</H><P>From Account → Security you can download a copy of your data or delete your account at any time. Order records are retained in anonymised form for accounting and tax purposes. We never sell your personal data.</P></> },
  terms: { title: 'Terms of service', icon: 'info', lead: `The ground rules for using ${BRAND.name}.`, body: <><P>By using this site you agree to our policies on orders, payments, returns and acceptable use.</P><P>Prices and availability may change without notice. We reserve the right to cancel orders affected by pricing errors, with a full refund.</P></> },
};

export function StaticPage({ slug }: { slug: string }) {
  const p = PAGES[slug];
  return (
    <div>
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: p.title }]} />
      <header className="mb-8 flex items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lift"><Icon name={p.icon} className="h-7 w-7" /></span>
        <div><h1 className="text-3xl font-extrabold tracking-tight">{p.title}</h1><p className="mt-1 text-slate-500">{p.lead}</p></div>
      </header>
      <div className={slug === 'contact' ? '' : 'max-w-3xl space-y-4'}>{p.body}</div>
    </div>
  );
}

export function NotFound() {
  return (
    <div className="py-16 text-center">
      <div className="font-display text-8xl font-extrabold text-brand-200">404</div>
      <h1 className="mt-3 text-2xl font-bold">We can't find that page</h1>
      <p className="mt-1 text-slate-500">It may have moved, or the link might be wrong.</p>
      <div className="mt-6 flex justify-center gap-3"><Link to="/" className="btn-primary">Back to home</Link><Link to="/products" className="btn-outline">Browse products</Link></div>
    </div>
  );
}
