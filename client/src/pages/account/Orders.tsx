import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Empty, Img, Skeleton, StatusBadge, useAsync } from '../../components/ui';
import { Icon } from '../../components/icons';
import { api } from '../../lib/api';
import { date, money } from '../../lib/format';

const FILTERS: [string, string, string[] | null][] = [
  ['all', 'All', null], ['active', 'In progress', ['PENDING_PAYMENT', 'PAID', 'PROCESSING', 'SHIPPED']], ['delivered', 'Delivered', ['DELIVERED']], ['closed', 'Cancelled / refunded', ['CANCELLED', 'REFUNDED']],
];

export default function Orders() {
  const { data, loading } = useAsync(() => api.get('/api/orders'), []);
  const [f, setF] = useState('all');
  const all: any[] = data?.orders ?? [];
  const allowed = FILTERS.find((x) => x[0] === f)![2];
  const orders = allowed ? all.filter((o) => allowed.includes(o.status)) : all;

  return (
    <div>
      <h1 className="mb-5 text-2xl font-extrabold tracking-tight sm:text-3xl">My orders</h1>
      <div className="scrollbar-none mb-5 flex gap-2 overflow-x-auto" role="tablist">
        {FILTERS.map(([id, label, st]) => (
          <button key={id} role="tab" aria-selected={f === id} onClick={() => setF(id)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${f === id ? 'bg-slate-900 text-slate-50' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
            {label}{!loading && <span className="ml-1.5 opacity-60">{st ? all.filter((o) => st.includes(o.status)).length : all.length}</span>}
          </button>
        ))}
      </div>
      {loading ? <div className="space-y-3"><Skeleton className="h-32" /><Skeleton className="h-32" /></div> : orders.length === 0 ? (
        <Empty icon="package" title={all.length === 0 ? 'No orders yet' : 'No orders here'} hint={all.length === 0 ? 'When you place an order, it will show up here.' : 'Try another filter.'} action={all.length === 0 ? <Link to="/products" className="btn-primary">Start shopping</Link> : undefined} />
      ) : (
        <ul className="space-y-4">
          {orders.map((o) => (
            <li key={o.id} className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-3 text-sm">
                <div className="flex flex-wrap gap-x-8 gap-y-1 text-slate-500">
                  <span>Placed <b className="text-slate-800">{date(o.createdAt)}</b></span>
                  <span>Total <b className="text-slate-800">{money(o.total)}</b></span>
                  <span>Order <b className="font-mono text-slate-800">#{o.id.slice(-8).toUpperCase()}</b></span>
                </div>
                <StatusBadge status={o.status} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex -space-x-3">{o.items.slice(0, 4).map((i: any) => <Img key={i.id} src={i.image ?? undefined} alt={i.name} className="h-16 w-16 rounded-xl border-2 border-white object-cover" />)}{o.items.length > 4 && <span className="grid h-16 w-16 place-items-center rounded-xl border-2 border-white bg-slate-100 text-sm font-semibold">+{o.items.length - 4}</span>}</div>
                  <div className="min-w-0 text-sm"><div className="truncate font-semibold">{o.items[0]?.name}{o.items.length > 1 && ` + ${o.items.length - 1} more`}</div>{o.trackingNumber && <div className="text-xs text-slate-500">Tracking: {o.courier ? `${o.courier} · ` : ''}{o.trackingNumber}</div>}</div>
                </div>
                <Link to={`/account/orders/${o.id}`} className="btn-outline btn-sm">View details <Icon name="chevronRight" className="h-4 w-4" /></Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
