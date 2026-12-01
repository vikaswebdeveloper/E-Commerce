import { useState } from 'react';
import { ErrorBox, Img, Modal, ListSkeleton, useAsync } from '../../components/ui';
import { useApp } from '../../context/app';
import { api } from '../../lib/api';

export default function AdminCategories() {
  const { toast } = useApp();
  const { data, loading, reload } = useAsync(() => api.get('/api/categories'), []);
  const [form, setForm] = useState<{ id?: string; name: string; image: string } | null>(null);
  const [err, setErr] = useState('');

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    if (!form) return;
    const body = { name: form.name, image: form.image.trim() || null };
    try {
      if (form.id) await api.put(`/api/admin/categories/${form.id}`, body); else await api.post('/api/admin/categories', body);
      toast('Category saved'); setForm(null); reload();
    } catch (e: any) { setErr(e.message); }
  };
  const del = async (id: string) => {
    if (!window.confirm('Delete this category?')) return;
    try { await api.del(`/api/admin/categories/${id}`); reload(); } catch (e: any) { toast(e.message, 'err'); }
  };

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-extrabold tracking-tight">Categories</h1><button className="btn-primary" onClick={() => { setErr(''); setForm({ name: '', image: '' }); }}>+ New category</button></div>
      <div className="card divide-y divide-slate-100">
        {loading ? <ListSkeleton rows={5} /> : data.categories.map((c: any) => (
          <div key={c.id} className="flex items-center gap-4 px-4 py-3">
            <Img src={c.image ?? undefined} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
            <div className="min-w-0 flex-1"><div className="font-semibold">{c.name}</div><div className="text-xs text-slate-400">{c.productCount} products · /{c.slug}</div></div>
            <button className="btn-outline btn-sm" onClick={() => { setErr(''); setForm({ id: c.id, name: c.name, image: c.image ?? '' }); }}>Edit</button>
            <button className="btn-outline btn-sm text-red-600" onClick={() => del(c.id)}>Delete</button>
          </div>
        ))}
      </div>
      {form && (
        <Modal title={form.id ? 'Edit category' : 'New category'} onClose={() => setForm(null)}>
          <form onSubmit={save} className="space-y-4">
            <div><label className="label" htmlFor="cn">Name</label><input id="cn" className="input" required minLength={2} maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div>
              <label className="label" htmlFor="ci">Image URL <span className="font-normal text-slate-400">(shown on the home page and menus)</span></label>
              <input id="ci" className="input" placeholder="https://…" value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} />
              {form.image && <Img src={form.image} alt="Preview" className="mt-3 h-24 w-24 rounded-xl object-cover" />}
            </div>
            <ErrorBox msg={err} />
            <div className="flex gap-2"><button className="btn-primary">Save</button><button type="button" className="btn-outline" onClick={() => setForm(null)}>Cancel</button></div>
          </form>
        </Modal>
      )}
    </div>
  );
}
