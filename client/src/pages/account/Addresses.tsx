import { useState } from 'react';
import AddressForm from '../../components/AddressForm';
import { Icon } from '../../components/icons';
import { Empty, Skeleton, useAsync } from '../../components/ui';
import { useApp } from '../../context/app';
import { api } from '../../lib/api';

export default function Addresses() {
  const { toast } = useApp();
  const addrs = useAsync(() => api.get('/api/addresses'), []);
  const [editing, setEditing] = useState<any | 'new' | null>(null);

  const remove = async (id: string) => {
    if (!window.confirm('Delete this address?')) return;
    try { await api.del(`/api/addresses/${id}`); toast('Address deleted'); addrs.reload(); } catch (e: any) { toast(e.message, 'err'); }
  };

  return (
    <div>
      <div className="mb-5 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Saved addresses</h1>
        {!editing && <button className="btn-primary btn-sm" onClick={() => setEditing('new')}><Icon name="plus" className="h-4 w-4" /> Add address</button>}
      </div>
      {editing ? (
        <div className="card p-5 sm:p-6">
          <h2 className="mb-4 text-lg font-bold">{editing === 'new' ? 'New address' : 'Edit address'}</h2>
          <AddressForm initial={editing === 'new' ? undefined : editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); addrs.reload(); toast('Address saved'); }} />
        </div>
      ) : addrs.loading ? <Skeleton className="h-40" /> : addrs.data.addresses.length === 0 ? (
        <Empty icon="mapPin" title="No saved addresses" hint="Add an address to check out faster next time." action={<button className="btn-primary" onClick={() => setEditing('new')}>Add address</button>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {addrs.data.addresses.map((a: any) => (
            <div key={a.id} className="card p-5 text-sm">
              <div className="flex items-center justify-between"><b className="text-base">{a.fullName}</b>{a.isDefault && <span className="badge bg-brand-100 text-brand-700">Default</span>}</div>
              <div className="mt-2 text-slate-600">{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}, {a.state} – {a.pincode}<br />{a.phone}</div>
              <div className="mt-4 flex gap-4 text-sm font-semibold"><button className="text-brand-600 hover:underline" onClick={() => setEditing(a)}>Edit</button><button className="text-red-600 hover:underline" onClick={() => remove(a.id)}>Delete</button></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
