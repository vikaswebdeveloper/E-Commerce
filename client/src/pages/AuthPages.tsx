import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/icons';
import Logo from '../components/Logo';
import { BRAND, pageTitle } from '../lib/brand';
import { ErrorBox, Notice, Skeleton } from '../components/ui';
import { useApp } from '../context/app';
import { ApiError, api } from '../lib/api';

/** Only allow same-site relative redirects (prevents open-redirect). */
const safePath = (p: unknown) => (typeof p === 'string' && /^\/(?!\/|\\)/.test(p) ? p : '/');

function Shell({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lift lg:grid-cols-[1fr_1.05fr]">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-ink-900 via-ink-800 to-brand-800 p-10 text-white lg:block">
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-brand-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-10 h-72 w-72 rounded-full bg-accent-500/25 blur-3xl" />
        <div className="relative flex h-full flex-col">
          <Logo light />
          <div className="my-auto py-10">
            <h2 className="font-display text-3xl font-extrabold leading-tight !text-white">Everything you love, delivered with care.</h2>
            <ul className="mt-8 space-y-4 text-ink-300">
              {[['truck', 'Free delivery on orders over ₹999'], ['shieldCheck', 'Secure payments with Razorpay'], ['refresh', '7-day easy returns'], ['gift', '10% off your first order with WELCOME10']].map(([ic, t]) => (
                <li key={t} className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-lg bg-white/10"><Icon name={ic as any} className="h-[18px] w-[18px]" /></span>{t}</li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-ink-400">Your data is encrypted and never sold.</p>
        </div>
      </div>
      <div className="p-6 sm:p-10">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        {sub && <p className="mt-1.5 text-sm text-slate-500">{sub}</p>}
        <div className="mt-7">{children}</div>
      </div>
    </div>
  );
}

function PasswordInput({ id, value, onChange, autoComplete, placeholder }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} className="input pr-11" type={show ? 'text' : 'password'} autoComplete={autoComplete} required maxLength={72} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700" aria-label={show ? 'Hide password' : 'Show password'}><Icon name={show ? 'eyeOff' : 'eye'} className="h-[18px] w-[18px]" /></button>
    </div>
  );
}

const strength = (pw: string) => [[pw.length >= 8, '8+ characters'], [/[a-z]/.test(pw), 'lowercase'], [/[A-Z]/.test(pw), 'uppercase'], [/\d/.test(pw), 'number']] as const;

/** "Check your inbox" panel with a resend button (60 s cooldown is enforced by the server too). */
function CheckInbox({ email }: { email: string }) {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const resend = async () => {
    setBusy(true);
    try { await api.post('/api/auth/resend-verification-public', { email }); setSent(true); } finally { setBusy(false); }
  };
  return (
    <div className="text-center" role="status">
      <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-brand-50 text-brand-600"><Icon name="mail" className="h-9 w-9" /></div>
      <h2 className="text-xl font-extrabold">Check your inbox</h2>
      <p className="mt-2 text-sm text-slate-500">We sent a confirmation link to <b className="text-slate-800">{email}</b>. Open it to activate your account. The link works for 24 hours; check your spam folder if you cannot see it.</p>
      <button className="btn-outline mt-5" disabled={busy || sent} onClick={resend}>{sent ? 'Sent. Please wait a minute before asking again' : busy ? 'Sending…' : 'Resend the email'}</button>
      <p className="mt-6 text-sm text-slate-500">Already confirmed? <Link to="/login" className="font-semibold text-brand-600 hover:underline">Sign in</Link></p>
    </div>
  );
}

export function Login() {
  const { user, setUser, toast } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const from = safePath((loc.state as any)?.from);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [needCode, setNeedCode] = useState(false);
  const [unverified, setUnverified] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { document.title = pageTitle('Sign in'); return () => { document.title = BRAND.title; }; }, []);
  if (user) return <Navigate to={user.role === 'ADMIN' && from === '/' ? '/admin' : from} replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const r = await api.post('/api/auth/login', { email, password, code: needCode ? code.trim() : undefined });
      setUser(r.user);
      toast(`Welcome back, ${r.user.name.split(' ')[0]}!`);
      nav(r.user.role === 'ADMIN' && from === '/' ? '/admin' : from, { replace: true });
    } catch (e: any) {
      if (e instanceof ApiError && e.code === 'MFA_REQUIRED') { setNeedCode(true); setErr(''); }
      else if (e instanceof ApiError && e.code === 'EMAIL_NOT_VERIFIED') { setUnverified(true); setErr(''); }
      else setErr(e.message);
    } finally { setBusy(false); }
  };

  return (
    <Shell title={needCode ? 'Two-step verification' : 'Welcome back'} sub={needCode ? 'Enter the 6-digit code from your authenticator app, or one of your recovery codes.' : 'Sign in to your account to continue'}>
      {unverified ? <CheckInbox email={email} /> : (
      <form onSubmit={submit} className="space-y-4">
        {!needCode ? (
          <>
            <div><label className="label" htmlFor="email">Email</label><input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div>
              <div className="mb-1.5 flex items-center justify-between"><label className="text-sm font-medium text-slate-700" htmlFor="pw">Password</label><Link to="/forgot-password" className="text-sm font-medium text-brand-600 hover:underline">Forgot password?</Link></div>
              <PasswordInput id="pw" value={password} onChange={setPassword} autoComplete="current-password" />
            </div>
          </>
        ) : (
          <div>
            <label className="label" htmlFor="code">Authentication code</label>
            <input id="code" className="input text-center font-mono text-xl tracking-[0.25em]" autoComplete="one-time-code" autoFocus required value={code} onChange={(e) => setCode(e.target.value)} placeholder="000000" />
            <button type="button" className="mt-3 text-sm text-slate-500 hover:text-slate-900" onClick={() => { setNeedCode(false); setCode(''); setErr(''); }}>← Back</button>
          </div>
        )}
        <ErrorBox msg={err} />
        <button className="btn-primary btn-lg w-full" disabled={busy}>{busy ? 'Signing in…' : needCode ? 'Verify' : 'Sign in'}</button>
      </form>
      )}
      <p className="mt-7 text-center text-sm text-slate-500">New here? <Link to="/signup" state={loc.state} className="font-semibold text-brand-600 hover:underline">Create an account</Link></p>
    </Shell>
  );
}

export function Signup() {
  const { user, setUser, toast } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const from = safePath((loc.state as any)?.from);
  const [f, setF] = useState({ name: '', email: '', password: '', website: '' });
  const [pending, setPending] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { document.title = pageTitle('Create account'); return () => { document.title = BRAND.title; }; }, []);
  if (user) return <Navigate to="/" replace />;
  const checks = strength(f.password);
  const score = checks.filter(([ok]) => ok).length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const r = await api.post('/api/auth/signup', f);
      if (r.pendingVerification) { setPending(r.email); return; }
      setUser(r.user);
      toast('Account created! Check your email to confirm your address.');
      nav(from, { replace: true });
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <Shell title={pending ? 'Almost there' : 'Create your account'} sub={pending ? undefined : 'Join to track orders, save a wishlist and check out faster'}>
      {pending ? <CheckInbox email={pending} /> : (
      <form onSubmit={submit} className="space-y-4">
        {/* Honeypot: invisible to people, bots fill it in. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></label></div>
        <div><label className="label" htmlFor="name">Full name</label><input id="name" className="input" autoComplete="name" required minLength={2} maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label className="label" htmlFor="email">Email</label><input id="email" className="input" type="email" autoComplete="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div>
          <label className="label" htmlFor="pw">Password</label>
          <PasswordInput id="pw" value={f.password} onChange={(v) => setF({ ...f, password: v })} autoComplete="new-password" />
          <div className="mt-2 flex gap-1" aria-hidden="true">{[1, 2, 3, 4].map((n) => <span key={n} className={`h-1.5 flex-1 rounded-full transition-colors ${n <= score ? (score < 3 ? 'bg-amber-400' : 'bg-emerald-500') : 'bg-slate-200'}`} />)}</div>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">{checks.map(([ok, l]) => <li key={l} className={ok ? 'text-emerald-700' : 'text-slate-400'}>{ok ? '✓' : '○'} {l}</li>)}</ul>
        </div>
        <ErrorBox msg={err} />
        <button className="btn-primary btn-lg w-full" disabled={busy || score < 4}>{busy ? 'Creating account…' : 'Create account'}</button>
        <p className="text-center text-xs text-slate-400">By signing up you agree to our <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.</p>
      </form>
      )}
      {!pending && <p className="mt-6 text-center text-sm text-slate-500">Already have an account? <Link to="/login" state={loc.state} className="font-semibold text-brand-600 hover:underline">Sign in</Link></p>}
    </Shell>
  );
}

export function Forgot() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await api.post('/api/auth/forgot-password', { email }).catch(() => undefined);
    setSent(true); setBusy(false);
  };
  return (
    <Shell title="Reset your password" sub="We'll email you a link to set a new password">
      {sent ? <Notice tone="success">If an account exists for <b>{email}</b>, a reset link is on its way. It expires in 1 hour.</Notice> : (
        <form onSubmit={submit} className="space-y-4">
          <div><label className="label" htmlFor="email">Email</label><input id="email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
          <button className="btn-primary btn-lg w-full" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
        </form>
      )}
      <p className="mt-7 text-center text-sm"><Link to="/login" className="font-semibold text-brand-600 hover:underline">← Back to sign in</Link></p>
    </Shell>
  );
}

export function Reset() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { toast } = useApp();
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const checks = strength(password);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/auth/reset-password', { token: sp.get('token') ?? '', password });
      toast('Password updated. Please sign in.');
      nav('/login');
    } catch (e: any) { setErr(e.message); }
  };
  return (
    <Shell title="Choose a new password" sub="Pick something strong that you don't use anywhere else">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="pw">New password</label>
          <PasswordInput id="pw" value={password} onChange={setPassword} autoComplete="new-password" />
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">{checks.map(([ok, l]) => <li key={l} className={ok ? 'text-emerald-700' : 'text-slate-400'}>{ok ? '✓' : '○'} {l}</li>)}</ul>
        </div>
        <ErrorBox msg={err} />
        <button className="btn-primary btn-lg w-full" disabled={checks.some(([ok]) => !ok)}>Update password</button>
      </form>
    </Shell>
  );
}

/** Landing page for the link in the confirmation email. */
export function VerifyEmail() {
  const [sp] = useSearchParams();
  const { user, setUser } = useApp();
  const [state, setState] = useState<'working' | 'ok' | 'bad'>('working');
  useEffect(() => {
    const token = sp.get('token');
    if (!token) return setState('bad');
    api.post('/api/auth/verify-email', { token })
      .then(async () => {
        setState('ok');
        if (user) { try { setUser((await api.get('/api/auth/me')).user); } catch { /* ignore */ } }
      })
      .catch(() => setState('bad'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="mx-auto max-w-md py-10 text-center">
      {state === 'working' && <div role="status" aria-busy="true" className="flex flex-col items-center gap-4"><span className="sr-only">Confirming your email…</span><Skeleton className="h-16 w-16 !rounded-full" /><Skeleton className="h-7 w-56" /><Skeleton className="h-4 w-72 max-w-full" /></div>}
      {state === 'ok' && (<><div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Icon name="checkCircle" className="h-9 w-9" /></div><h1 className="text-2xl font-extrabold">Email confirmed</h1><p className="mt-2 text-slate-500">Thanks! Your email address is verified.</p>{user ? <Link to="/" className="btn-primary mt-6">Continue shopping</Link> : <Link to="/login" className="btn-primary mt-6">Sign in</Link>}</>)}
      {state === 'bad' && (<><div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-red-100 text-red-600"><Icon name="alert" className="h-9 w-9" /></div><h1 className="text-2xl font-extrabold">Link expired or invalid</h1><p className="mt-2 text-slate-500">Sign in and use “Resend email” at the top of any page to get a new link.</p><Link to="/login" className="btn-primary mt-6">Sign in</Link></>)}
    </div>
  );
}

export function Unsubscribed() {
  return (
    <div className="mx-auto max-w-md py-10 text-center">
      <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-brand-50 text-brand-600"><Icon name="mail" className="h-9 w-9" /></div>
      <h1 className="text-2xl font-extrabold">You've been unsubscribed</h1>
      <p className="mt-2 text-slate-500">You won't receive our newsletter any more. Order emails (receipts, shipping updates) will still reach you.</p>
      <Link to="/" className="btn-primary mt-6">Back to the shop</Link>
    </div>
  );
}
