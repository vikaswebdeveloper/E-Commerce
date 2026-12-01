import { useState } from 'react';
import { Empty, ErrorBox, Modal, Pagination, ListSkeleton, useAsync } from '../../components/ui';
import { useApp } from '../../context/app';
import { api } from '../../lib/api';
import { RETURN_REASONS, dateTime, money } from '../../lib/format';

const STYLE: Record<string, string> = { REQUESTED: 'bg-amber-100 text-amber-800', APPROVED: 'bg-blue-100 text-blue-800', REJECTED: 'bg-slate-200 text-slate-700', REFUNDED: 'bg-emerald-100 text-emerald-800' };
const TABS = ['', 'REQUESTED', 'APPROVED', 'REFUNDED', 'REJECTED'];
const NEXT: Record<string, [string, string][]> = {
  REQUESTED: [['APPROVED', 'Approve'], ['REJECTED', 'Reject']],
  APPROVED: [['REFUNDED', 'Issue refund'], ['REJECTED', 'Reject']],
};

export default function AdminReturns() {
  const { toast } = useApp();
  const [status, setStatus] = useState('REQUESTED');
  const [page, setPage] = useState(1);
  const list = useAsync(() => api.get('/api/admin/returns', { status, page }), [status, page]);
  const [act, setAct] = useState<{ r: any; to: string; label: string } | null>(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    if (!act) return;
    setBusy(true); setErr('');
    try {
      await api.patch(`/api/admin/returns/${act.r.id}`, { status: act.to, adminNote: note || undefined });
      toast(`Return ${act.to.toLowerCase()}`); setAct(null); setNote(''); list.reload();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold tracking-tight">Returns</h1>
      <div className="flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => <button key={t} role="tab" aria-selected={status === t} onClick={() => { setStatus(t); setPage(1); }} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${status === t ? 'bg-slate-900 text-slate-50' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{t ? t.charAt(0) + t.slice(1).toLowerCase() : 'All'}</button>)}
      </div>
      {list.loading ? <div className="card"><ListSkeleton rows={3} /></div> : list.data.returns.length === 0 ? <Empty icon="refresh" title="No return requests here" hint="New requests from customers show up in this list." /> : (
        <div className="space-y-3">
          {list.data.returns.map((r: any) => (
            <div key={r.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-semibold">Order <span className="font-mono">#{r.orderId.slice(-8).toUpperCase()}</span> · {money(r.order.total)}</div>
                  <div className="text-sm text-slate-500">{r.user.name} ({r.user.email}) · {dateTime(r.createdAt)}</div>
                </div>
                <span className={`badge ${STYLE[r.status]}`}>{r.status.charAt(0) + r.status.slice(1).toLowerCase()}</span>
              </div>
              <div className="mt-3 text-sm"><b>{RETURN_REASONS[r.reason]}</b>{r.details && <p className="mt-1 whitespace-pre-line text-slate-600">{r.details}</p>}</div>
              <div className="mt-2 text-xs text-slate-500">Items: {r.order.items.map((i: any) => `${i.name} ×${i.quantity}`).join(', ')} · Paid via {r.order.paymentMethod}</div>
              {r.adminNote && <div className="mt-2 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-600">Note: {r.adminNote}</div>}
              {NEXT[r.status] && <div className="mt-4 flex flex-wrap gap-2">{NEXT[r.status].map(([to, label]) => <button key={to} className={to === 'REJECTED' ? 'btn-outline btn-sm text-red-600' : 'btn-dark btn-sm'} onClick={() => { setAct({ r, to, label }); setNote(''); setErr(''); }}>{label}</button>)}</div>}
            </div>
          ))}
        </div>
      )}
      {list.data && <Pagination page={page} pages={list.data.pages} onChange={setPage} />}

      {act && (
        <Modal title={`${act.label} return`} onClose={() => setAct(null)}>
          <div className="space-y-4 text-sm">
            {act.to === 'REFUNDED' && <p className="rounded-lg bg-amber-50 p-3 text-amber-800">{act.r.order.paymentMethod === 'RAZORPAY' ? `${money(act.r.order.total)} will be refunded to the customer through Razorpay.` : 'This was Cash on Delivery: send the refund by bank transfer yourself; this only marks it as refunded.'} Remember to adjust stock if the item is resaleable.</p>}
            <div><label className="label" htmlFor="rn">Note for the customer <span className="font-normal text-slate-400">(optional, included in the email)</span></label><textarea id="rn" className="input" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></div>
            <ErrorBox msg={err} />
            <div className="flex gap-2"><button className={act.to === 'REJECTED' ? 'btn-danger' : 'btn-primary'} disabled={busy} onClick={confirm}>{busy ? 'Working…' : act.label}</button><button className="btn-outline" onClick={() => setAct(null)}>Cancel</button></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
