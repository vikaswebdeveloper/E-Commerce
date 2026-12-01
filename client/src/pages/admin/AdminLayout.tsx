import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Icon, type IconName } from '../../components/icons';
import ThemeToggle from '../../components/ThemeToggle';
import { useApp } from '../../context/app';

const GROUPS: { title: string; links: { to: string; label: string; icon: IconName; end?: boolean }[] }[] = [
  { title: 'Overview', links: [{ to: '/admin', label: 'Dashboard', icon: 'home', end: true }] },
  { title: 'Sales', links: [
    { to: '/admin/orders', label: 'Orders', icon: 'package' }, { to: '/admin/returns', label: 'Returns', icon: 'refresh' },
    { to: '/admin/customers', label: 'Customers', icon: 'user2' }, { to: '/admin/coupons', label: 'Coupons', icon: 'tag' } ] },
  { title: 'Catalogue', links: [
    { to: '/admin/products', label: 'Products', icon: 'box' }, { to: '/admin/categories', label: 'Categories', icon: 'grid' }, { to: '/admin/reviews', label: 'Reviews', icon: 'star' } ] },
  { title: 'Marketing & system', links: [
    { to: '/admin/subscribers', label: 'Subscribers', icon: 'mail' }, { to: '/admin/audit', label: 'Audit log', icon: 'shieldCheck' } ] },
];

export default function AdminLayout() {
  const { user, logout } = useApp();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const cls = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition ${isActive ? 'bg-ink-800 font-semibold text-white' : 'text-ink-300 hover:bg-ink-800/60 hover:text-white'}`;
  return (
    <div className="min-h-screen lg:flex">
      <aside className={`${open ? 'block' : 'hidden'} w-full shrink-0 bg-ink-900 text-ink-300 lg:sticky lg:top-0 lg:block lg:h-screen lg:w-64 lg:overflow-y-auto`}>
        <div className="flex items-center gap-2.5 px-5 py-5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 font-display text-lg font-extrabold text-white">S</span><div><div className="font-display font-bold leading-none text-white">Shop</div><div className="mt-0.5 text-[11px] text-ink-400">Admin console</div></div></div>
        <nav className="space-y-5 px-3 pb-6" onClick={() => setOpen(false)}>
          {GROUPS.map((g) => (
            <div key={g.title}>
              <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-ink-400">{g.title}</div>
              <div className="space-y-0.5">{g.links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className={cls}><Icon name={l.icon} className="h-[18px] w-[18px]" />{l.label}</NavLink>)}</div>
            </div>
          ))}
          <Link to="/" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink-400 hover:bg-ink-800/60 hover:text-white"><Icon name="store" className="h-[18px] w-[18px]" /> View storefront</Link>
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-6">
          <button className="btn-outline btn-sm lg:hidden" onClick={() => setOpen((o) => !o)}><Icon name="menu" className="h-4 w-4" /> Menu</button>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <ThemeToggle />
            <span className="hidden text-slate-500 sm:inline">{user?.email}</span>
            <button className="btn-outline btn-sm" onClick={async () => { await logout(); nav('/login'); }}><Icon name="logout" className="h-4 w-4" /> Sign out</button>
          </div>
        </header>
        {user && !user.totpEnabled && (
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
            <span className="inline-flex items-center gap-1.5"><Icon name="shieldCheck" className="h-4 w-4" /> Protect this admin account with two-factor authentication.</span>
            <Link to="/account/security" className="font-semibold underline">Set it up</Link>
          </div>
        )}
        <main className="p-4 sm:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
