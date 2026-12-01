import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Icon, type IconName } from '../../components/icons';
import { Breadcrumbs, PageSkeleton } from '../../components/ui';
import { useApp } from '../../context/app';

const LINKS: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/account', label: 'Overview', icon: 'user', end: true },
  { to: '/account/orders', label: 'Orders', icon: 'package' },
  { to: '/account/addresses', label: 'Addresses', icon: 'mapPin' },
  { to: '/wishlist', label: 'Wishlist', icon: 'heart' },
  { to: '/account/security', label: 'Security', icon: 'shieldCheck' },
];

export default function AccountLayout() {
  const { user } = useApp();
  const cls = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'}`;
  return (
    <div>
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'My account' }]} />
      <div className="grid gap-6 lg:grid-cols-[250px_1fr] lg:gap-10">
        <aside>
          <div className="card mb-4 hidden items-center gap-3 p-4 lg:flex">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 font-display text-lg font-bold text-white">{user?.name.charAt(0).toUpperCase()}</span>
            <div className="min-w-0"><div className="truncate font-semibold">{user?.name}</div><div className="truncate text-xs text-slate-500">{user?.email}</div></div>
          </div>
          <nav className="scrollbar-none -mx-1 flex gap-1 overflow-x-auto px-1 lg:flex-col" aria-label="Account">
            {LINKS.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className={cls}><Icon name={l.icon} className="h-[18px] w-[18px]" />{l.label}</NavLink>)}
          </nav>
        </aside>
        <div className="min-w-0"><Suspense fallback={<PageSkeleton />}><Outlet /></Suspense></div>
      </div>
    </div>
  );
}
