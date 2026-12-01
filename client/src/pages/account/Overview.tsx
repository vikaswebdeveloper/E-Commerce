import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/icons';
import { ErrorBox, Img, Skeleton, StatusBadge, useAsync } from '../../components/ui';
import { useApp } from '../../context/app';
import { api } from '../../lib/api';
import { date, money } from '../../lib/format';

export default function Overview() {
  const { user, setUser, toast, wishlist } = useApp();
  const orders = useAsync(() => api.get('/api/orders'), []);
  const [name, setName] = useState(user?.name ?? '');
  const [err, setErr] = useState('');
  const list: any[] = orders.data?.orders ?? [];
  const active = list.filter((o) => ['PENDING_PAYMENT', 'PAID', 'PROCESSING', 'SHIPPED'].includes(o.status)).length;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try { const r = await api.patch('/api/auth/me', { name }); setUser(r.user); toast('Profile updated'); } catch (e: any) { setErr(e.message); }
  };

  const stat = (icon: any, label: string, value: string | number, to: string) => (
    <Link to={to} className="card flex items-center gap-4 p-5 transition hover:shadow-lift">
      <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon name={icon} className="h-6 w-6" /></span>
      <div><div className="font-display text-2xl font-extrabold">{value}</div><div className="text-sm text-slate-500">{label}</div></div>
    </Link>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Hi, {user?.name.split(' ')[0]} 👋</h1>
        <p className="mt-1 text-slate-500">Here's what's happening with your account.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {stat('package', 'Total orders', orders.loading ? '–' : list.length, '/account/orders')}
        {stat('truck', 'In progress', orders.loading ? '–' : active, '/account/orders')}
        {stat('heart', 'Wishlist items', wishlist.size, '/wishlist')}
      </div>

      <section className="card p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">Recent orders</h2><Link to="/account/orders" className="text-sm font-semibold text-brand-600 hover:underline">View all</Link></div>
        {orders.loading ? <Skeleton className="h-24" /> : list.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">You haven't placed any orders yet. <Link to="/products" className="font-semibold text-brand-600 hover:underline">Start shopping</Link></p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.slice(0, 3).map((o) => (
              <li key={o.id}>
                <Link to={`/account/orders/${o.id}`} className="flex items-center gap-4 py-3 hover:opacity-90">
                  <div className="flex -space-x-2">{o.items.slice(0, 3).map((i: any) => <Img key={i.id} src={i.image ?? undefined} alt="" className="h-12 w-12 rounded-lg border-2 border-white object-cover" />)}</div>
                  <div className="min-w-0 flex-1"><div className="text-sm font-semibold">Order #{o.id.slice(-8).toUpperCase()}</div><div className="text-xs text-slate-500">{date(o.createdAt)} · {money(o.total)}</div></div>
                  <StatusBadge status={o.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="mb-4 text-lg font-bold">Profile</h2>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="pn">Full name</label><input id="pn" className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} /></div>
          <div>
            <label className="label" htmlFor="pe">Email</label>
            <input id="pe" className="input" value={user?.email} disabled />
            <p className={`mt-1.5 flex items-center gap-1 text-xs ${user?.emailVerified ? 'text-emerald-700' : 'text-amber-700'}`}><Icon name={user?.emailVerified ? 'checkCircle' : 'alert'} className="h-3.5 w-3.5" />{user?.emailVerified ? 'Verified' : 'Not verified yet. Check your inbox.'}</p>
          </div>
          <div className="sm:col-span-2"><ErrorBox msg={err} /></div>
          <div><button className="btn-dark">Save changes</button></div>
        </form>
      </section>
    </div>
  );
}
