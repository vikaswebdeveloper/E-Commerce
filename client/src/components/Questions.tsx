import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/app';
import { api } from '../lib/api';
import { date } from '../lib/format';
import { Empty, ListSkeleton, Pagination, useAsync } from './ui';

/** Customer questions and (admin) answers for one product, shown in a tab on the product page. */
export default function Questions({ productId }: { productId: string }) {
  const { user, toast } = useApp();
  const [page, setPage] = useState(1);
  const { data, loading, reload } = useAsync(() => api.get(`/api/questions/product/${productId}`, { page }), [productId, page]);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await api.post(`/api/questions/product/${productId}`, { question: text });
      setText('');
      toast('Question posted. We will answer soon.');
      setPage(1);
      reload();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
      <div className="card h-fit p-5">
        <h3 className="font-bold">Ask a question</h3>
        {user ? (
          <form onSubmit={ask} className="mt-3 space-y-3">
            <label htmlFor="q-text" className="sr-only">Your question</label>
            <textarea id="q-text" className="input min-h-[100px]" value={text} onChange={(e) => setText(e.target.value)} minLength={10} maxLength={300} required placeholder="e.g. Does it come with a warranty?" />
            <div className="flex items-center justify-between text-xs text-slate-500"><span>{text.length}/300</span><span>Please do not share personal details.</span></div>
            {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
            <button className="btn-primary w-full" disabled={busy || text.trim().length < 10}>{busy ? 'Posting…' : 'Post question'}</button>
          </form>
        ) : (
          <p className="mt-3 text-sm text-slate-600">Please <Link className="font-semibold text-brand-700 hover:underline" to="/login">sign in</Link> to ask a question.</p>
        )}
      </div>

      <div>
        {loading ? <ListSkeleton rows={3} /> : data.questions.length === 0 ? (
          <Empty icon="info" title="No questions yet" hint="Be the first to ask about this product." />
        ) : (
          <ul className="space-y-4">
            {data.questions.map((q: any) => (
              <li key={q.id} className="card p-5">
                <p className="font-semibold text-slate-900"><span className="mr-2 text-brand-600" aria-hidden="true">Q.</span><span className="sr-only">Question: </span>{q.question}</p>
                <div className="mt-0.5 text-xs text-slate-500">{q.askedBy} · {date(q.createdAt)}</div>
                {q.answer ? (
                  <div className="mt-3 rounded-2xl bg-brand-50 p-3.5 text-sm text-slate-700">
                    <span className="mr-2 font-bold text-brand-700" aria-hidden="true">A.</span><span className="sr-only">Answer: </span>{q.answer}
                    <div className="mt-1 text-xs text-slate-500">Answered by the store · {date(q.answeredAt)}</div>
                  </div>
                ) : <p className="mt-3 text-sm text-slate-500">Waiting for an answer.</p>}
              </li>
            ))}
          </ul>
        )}
        {data && <div className="mt-4"><Pagination page={page} pages={data.pages} onChange={setPage} /></div>}
      </div>
    </div>
  );
}
