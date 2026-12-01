import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { Icon } from '../../components/icons';
import { ErrorBox, Modal, Notice } from '../../components/ui';
import { useApp } from '../../context/app';
import { api } from '../../lib/api';
import { BRAND } from '../../lib/brand';

const strength = (pw: string) => [[pw.length >= 8, '8+ characters'], [/[a-z]/.test(pw), 'lowercase'], [/[A-Z]/.test(pw), 'uppercase'], [/\d/.test(pw), 'number']] as const;

function Section({ icon, title, desc, children }: { icon: any; title: string; desc: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon name={icon} className="h-5 w-5" /></span>
        <div><h2 className="text-lg font-bold">{title}</h2><p className="text-sm text-slate-500">{desc}</p></div>
      </div>
      {children}
    </section>
  );
}

function ChangePassword() {
  const { toast } = useApp();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const checks = strength(pw.newPassword);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    try { await api.post('/api/auth/change-password', pw); setPw({ currentPassword: '', newPassword: '' }); toast('Password changed. Other devices were signed out.'); } catch (e: any) { setErr(e.message); }
  };
  return (
    <Section icon="key" title="Password" desc="Use a strong, unique password. Changing it signs you out of all other devices.">
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="cp">Current password</label><input id="cp" type={show ? 'text' : 'password'} autoComplete="current-password" className="input" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></div>
        <div>
          <label className="label" htmlFor="np">New password</label>
          <div className="relative"><input id="np" type={show ? 'text' : 'password'} autoComplete="new-password" className="input pr-11" required maxLength={72} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
            <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide passwords' : 'Show passwords'}><Icon name={show ? 'eyeOff' : 'eye'} className="h-4 w-4" /></button></div>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">{checks.map(([ok, l]) => <li key={l} className={ok ? 'text-emerald-700' : 'text-slate-400'}>{ok ? '✓' : '○'} {l}</li>)}</ul>
        </div>
        <div className="sm:col-span-2"><ErrorBox msg={err} /></div>
        <div><button className="btn-dark" disabled={checks.some(([ok]) => !ok)}>Update password</button></div>
      </form>
    </Section>
  );
}

function TwoFactor() {
  const { user, setUser, toast } = useApp();
  const [stage, setStage] = useState<'idle' | 'password' | 'scan' | 'codes' | 'disable'>('idle');
  const [password, setPassword] = useState('');
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const reset = () => { setStage('idle'); setPassword(''); setCode(''); setErr(''); setSetup(null); };

  const start = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const r = await api.post('/api/auth/2fa/setup', { password });
      setSetup({ secret: r.secret, qr: await QRCode.toDataURL(r.otpauthUrl, { margin: 1, width: 200 }) });
      setStage('scan'); setPassword('');
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const enable = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const r = await api.post('/api/auth/2fa/enable', { code });
      setRecovery(r.recoveryCodes); setStage('codes'); setCode('');
      const me = await api.get('/api/auth/me'); setUser(me.user);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const disable = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      await api.post('/api/auth/2fa/disable', { password, code });
      const me = await api.get('/api/auth/me'); setUser(me.user);
      toast('Two-factor authentication turned off'); reset();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const download = () => {
    const blob = new Blob([`${BRAND.name} recovery codes\nEach code works once.\n\n${recovery.join('\n')}\n`], { type: 'text/plain' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'shop-recovery-codes.txt'; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <Section icon="shieldCheck" title="Two-factor authentication" desc="Add a second step to sign-in with an authenticator app (Google Authenticator, Authy, 1Password…).">
      {stage === 'idle' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold">{user?.totpEnabled ? <span className="badge bg-emerald-100 text-emerald-700"><Icon name="checkCircle" className="h-3.5 w-3.5" /> Enabled</span> : <span className="badge bg-slate-100 text-slate-600">Not enabled</span>}</div>
          {user?.totpEnabled ? <button className="btn-outline btn-sm text-red-600" onClick={() => setStage('disable')}>Turn off</button> : <button className="btn-primary btn-sm" onClick={() => setStage('password')}>Set up</button>}
        </div>
      )}

      {stage === 'password' && (
        <form onSubmit={start} className="max-w-sm space-y-3">
          <p className="text-sm text-slate-600">Confirm your password to continue.</p>
          <input type="password" autoComplete="current-password" className="input" placeholder="Your password" required value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
          <ErrorBox msg={err} />
          <div className="flex gap-2"><button className="btn-primary" disabled={busy}>Continue</button><button type="button" className="btn-outline" onClick={reset}>Cancel</button></div>
        </form>
      )}

      {stage === 'scan' && setup && (
        <form onSubmit={enable} className="grid gap-6 sm:grid-cols-[auto_1fr]">
          <div className="text-center"><img src={setup.qr} alt="QR code to add this account to your authenticator app" width={200} height={200} className="mx-auto rounded-xl border border-slate-200 bg-white p-2" /></div>
          <div className="space-y-3">
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-600">
              <li>Open your authenticator app and scan the QR code.</li>
              <li>Can't scan? Enter this key manually: <code className="select-all rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold">{setup.secret}</code></li>
              <li>Type the 6-digit code the app shows.</li>
            </ol>
            <input className="input max-w-[12rem] text-center font-mono text-lg tracking-[0.3em]" inputMode="numeric" maxLength={6} pattern="\d{6}" placeholder="000000" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoComplete="one-time-code" />
            <ErrorBox msg={err} />
            <div className="flex gap-2"><button className="btn-primary" disabled={busy || code.length !== 6}>Verify &amp; turn on</button><button type="button" className="btn-outline" onClick={reset}>Cancel</button></div>
          </div>
        </form>
      )}

      {stage === 'codes' && (
        <div className="space-y-4">
          <Notice tone="success">Two-factor authentication is now on. Other devices were signed out.</Notice>
          <div>
            <h3 className="font-bold">Save your recovery codes</h3>
            <p className="mt-1 text-sm text-slate-500">If you lose your phone, each of these codes lets you sign in once. They are shown <b>only now</b>. Store them somewhere safe.</p>
            <ul className="mt-3 grid max-w-md grid-cols-2 gap-2 rounded-xl bg-slate-100 p-4 font-mono text-sm font-semibold">{recovery.map((c) => <li key={c}>{c}</li>)}</ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn-outline btn-sm" onClick={() => { navigator.clipboard?.writeText(recovery.join('\n')); toast('Copied'); }}><Icon name="copy" className="h-4 w-4" /> Copy</button>
              <button className="btn-outline btn-sm" onClick={download}><Icon name="download" className="h-4 w-4" /> Download</button>
              <button className="btn-primary btn-sm" onClick={reset}>I've saved them</button>
            </div>
          </div>
        </div>
      )}

      {stage === 'disable' && (
        <form onSubmit={disable} className="max-w-sm space-y-3">
          <p className="text-sm text-slate-600">Enter your password and a current authenticator (or recovery) code to turn this off.</p>
          <input type="password" autoComplete="current-password" className="input" placeholder="Your password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <input className="input font-mono" placeholder="6-digit or recovery code" required value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" />
          <ErrorBox msg={err} />
          <div className="flex gap-2"><button className="btn-danger" disabled={busy}>Turn off</button><button type="button" className="btn-outline" onClick={reset}>Cancel</button></div>
        </form>
      )}
    </Section>
  );
}

function Sessions() {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <Section icon="device" title="Sessions" desc="Signed in on a shared or lost device? Sign out everywhere. You'll stay signed in here.">
      <button className="btn-outline" disabled={busy} onClick={async () => { setBusy(true); try { await api.post('/api/auth/logout-all'); toast('Signed out of all other devices'); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } }}>
        <Icon name="logout" className="h-4 w-4" /> Sign out of all devices
      </button>
    </Section>
  );
}

function YourData() {
  const { user, setUser, toast } = useApp();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const exportData = async () => {
    try {
      const res = await fetch('/api/auth/me/export', { credentials: 'include' });
      if (!res.ok) throw new Error('Could not export your data');
      const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = 'my-shop-data.json'; a.click(); URL.revokeObjectURL(a.href);
    } catch (e: any) { toast(e.message, 'err'); }
  };
  const del = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api.del('/api/auth/me', { password: pw, code: code || undefined }); setUser(null); toast('Your account was deleted'); nav('/'); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <Section icon="download" title="Your data" desc="Download a copy of everything we hold about you, or delete your account.">
      <div className="flex flex-wrap gap-3">
        <button className="btn-outline" onClick={exportData}><Icon name="download" className="h-4 w-4" /> Download my data</button>
        {user?.role !== 'ADMIN' && <button className="btn-outline text-red-600" onClick={() => setOpen(true)}><Icon name="trash" className="h-4 w-4" /> Delete account</button>}
      </div>
      {open && (
        <Modal title="Delete your account" onClose={() => setOpen(false)}>
          <form onSubmit={del} className="space-y-4">
            <Notice tone="warn">This permanently erases your profile, addresses, wishlist and reviews. Past orders are kept in anonymised form for accounting. This can't be undone.</Notice>
            <div><label className="label" htmlFor="dp">Confirm your password</label><input id="dp" type="password" className="input" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} /></div>
            {user?.totpEnabled && <div><label className="label" htmlFor="dc">Two-factor code</label><input id="dc" className="input font-mono" required value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" /></div>}
            <ErrorBox msg={err} />
            <div className="flex gap-2"><button className="btn-danger" disabled={busy}>Delete my account</button><button type="button" className="btn-outline" onClick={() => setOpen(false)}>Keep my account</button></div>
          </form>
        </Modal>
      )}
    </Section>
  );
}

export default function Security() {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Security</h1>
      <ChangePassword />
      <TwoFactor />
      <Sessions />
      <YourData />
    </div>
  );
}
