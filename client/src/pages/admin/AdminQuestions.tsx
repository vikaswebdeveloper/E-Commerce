import { useState } from 'react';
import { ListSkeleton, Pagination, useAsync } from '../../components/ui';
import { useApp } from '../../context/app';
import { api } from '../../lib/api';
import { date } from '../../lib/format';

export default function AdminQuestions() {
  const { toast } = useApp();
  const [status, setStatus] = useState<'unanswered' | 'answered' | 'all'>('unanswered');
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const list = useAsync(() => api.get('/api/admin/questions', { status, page }), [status, page]);

  const answer = async (id: string) => {
    try { await api.patch(`/api/admin/questions/${id}`, { answer: drafts[id] }); toast('Answer published'); setDrafts((d) => ({ ...d, [id]: '' })); list.reload(); } catch (e: any) { toast(e.message, 'err'); }
  };
  const hide = async (id: string, isHidden: boolean) => {
    try { await api.patch(`/api/admin/questions/${id}`, { isHidden }); toast(isHidden ? 'Question hidden' : 'Question visible'); list.reload(); } catch (e: any) { toast(e.message, 'err'); }
  };
  const del = async (id: string) => {
    if (!window.confirm('Delete this question?')) return;
    try { await api.del(`/api/admin/questions/${id}`); toast('Question deleted'); list.reload(); } catch (e: any) { toast(e.message, 'err'); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Questions &amp; answers</h1>
        <div className="inline-flex rounded-xl border border-slate-300 p-0.5" role="group" aria-label="Filter questions">
          {(['unanswered', 'answered', 'all'] as const).map((s) => (
            <button key={s} aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1); }} className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize ${status === s ? 'bg-brand-600 text-white' : 'text-slate-600'}`}>{s}</button>
          ))}
        </div>
      </div>
      {list.loading ? <div className="card"><ListSkeleton rows={4} /></div> : (
        <div className="card divide-y divide-slate-100">
          {list.data.questions.map((q: any) => (
            <div key={q.id} className="space-y-2 p-4 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{q.question}{q.isHidden && <span className="badge ml-2 bg-slate-200 text-slate-700">Hidden</span>}</p>
                  <div className="text-xs text-slate-500">{q.user.name} on “{q.product.name}” · {date(q.createdAt)}</div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button className="btn-outline btn-sm" onClick={() => hide(q.id, !q.isHidden)}>{q.isHidden ? 'Show' : 'Hide'}</button>
                  <button className="btn-outline btn-sm text-red-600" onClick={() => del(q.id)}>Delete</button>
                </div>
              </div>
              {q.answer && <p className="rounded-xl bg-slate-100 p-3 text-slate-700"><b>Answer:</b> {q.answer}</p>}
              <div className="flex gap-2">
                <label htmlFor={`a-${q.id}`} className="sr-only">Answer</label>
                <input id={`a-${q.id}`} className="input" maxLength={1000} placeholder={q.answer ? 'Edit the answer…' : 'Write an answer…'} value={drafts[q.id] ?? ''} onChange={(e) => setDrafts((d) => ({ ...d, [q.id]: e.target.value }))} />
                <button className="btn-primary btn-sm" disabled={(drafts[q.id] ?? '').trim().length < 2} onClick={() => answer(q.id)}>{q.answer ? 'Update' : 'Answer'}</button>
              </div>
            </div>
          ))}
          {list.data.questions.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No questions here</p>}
        </div>
      )}
      {list.data && <Pagination page={page} pages={list.data.pages} onChange={setPage} />}
    </div>
  );
}
