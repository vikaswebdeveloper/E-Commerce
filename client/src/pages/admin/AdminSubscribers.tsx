import { useState } from 'react';
import { Icon } from '../../components/icons';
import { Pagination, TableSkeleton, useAsync } from '../../components/ui';
import { api } from '../../lib/api';
import { date } from '../../lib/format';

export default function AdminSubscribers() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const list = useAsync(() => api.get('/api/admin/subscribers', { page, q }), [page, q]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">Newsletter subscribers</h1>
        <a className="btn-outline btn-sm" href="/api/admin/export/subscribers.csv" download><Icon name="download" className="h-4 w-4" /> Export CSV</a>
      </div>
      <input className="input !w-72" placeholder="Search email…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search subscribers" />
      <div className="card overflow-x-auto">
        {list.loading ? <TableSkeleton rows={8} cols={3} /> : (
          <table className="w-full min-w-[480px]">
            <thead className="border-b border-slate-200 bg-slate-50"><tr><th className="th">Email</th><th className="th">Subscribed</th><th className="th">Status</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {list.data.subscribers.map((s: any) => (
                <tr key={s.id}><td className="td font-medium">{s.email}</td><td className="td text-slate-500">{date(s.createdAt)}</td><td className="td"><span className={`badge ${s.unsubscribedAt ? 'bg-slate-200 text-slate-600' : 'bg-emerald-100 text-emerald-800'}`}>{s.unsubscribedAt ? 'Unsubscribed' : 'Subscribed'}</span></td></tr>
              ))}
              {list.data.subscribers.length === 0 && <tr><td className="td text-center text-slate-400" colSpan={3}>No subscribers yet</td></tr>}
            </tbody>
          </table>
        )}
      </div>
      {list.data && <Pagination page={page} pages={list.data.pages} onChange={setPage} />}
    </div>
  );
}
