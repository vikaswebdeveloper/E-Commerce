import { useState } from 'react';
import { api } from '../lib/api';
import { ErrorBox } from './ui';

/** `guest` mode: nothing is saved to an account. The values (plus the contact email) are handed straight back to the caller. */
export default function AddressForm({ initial, onSaved, onCancel, guest = false }: { initial?: any; onSaved: (a: any) => void; onCancel?: () => void; guest?: boolean }) {
  const [f, setF] = useState({ email: '', fullName: '', phone: '', line1: '', line2: '', city: '', state: '', pincode: '', isDefault: false, ...initial });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const body = { fullName: f.fullName, phone: f.phone, line1: f.line1, line2: f.line2 || undefined, city: f.city, state: f.state, pincode: f.pincode, isDefault: f.isDefault };
    try {
      if (guest) return onSaved({ ...body, email: f.email.trim().toLowerCase() });
      const r = initial?.id ? await api.put(`/api/addresses/${initial.id}`, body) : await api.post('/api/addresses', body);
      onSaved(r.address);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      {guest && <div className="sm:col-span-2"><label className="label" htmlFor="a-email">Email <span className="font-normal text-slate-400">(for your receipt and tracking link)</span></label><input id="a-email" type="email" className="input" required value={f.email} onChange={set('email')} maxLength={254} autoComplete="email" /></div>}
      <div><label className="label" htmlFor="a-name">Full name</label><input id="a-name" className="input" required value={f.fullName} onChange={set('fullName')} maxLength={80} autoComplete="name" /></div>
      <div><label className="label" htmlFor="a-phone">Mobile number</label><input id="a-phone" className="input" required inputMode="numeric" pattern="[6-9][0-9]{9}" title="10-digit Indian mobile number" value={f.phone} onChange={set('phone')} maxLength={10} autoComplete="tel-national" /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="a-l1">Address line 1</label><input id="a-l1" className="input" required value={f.line1} onChange={set('line1')} maxLength={150} autoComplete="address-line1" placeholder="House no., building, street" /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="a-l2">Address line 2 <span className="font-normal text-slate-400">(optional)</span></label><input id="a-l2" className="input" value={f.line2 ?? ''} onChange={set('line2')} maxLength={150} autoComplete="address-line2" placeholder="Area, landmark" /></div>
      <div><label className="label" htmlFor="a-city">City</label><input id="a-city" className="input" required value={f.city} onChange={set('city')} maxLength={60} autoComplete="address-level2" /></div>
      <div><label className="label" htmlFor="a-state">State</label><input id="a-state" className="input" required value={f.state} onChange={set('state')} maxLength={60} autoComplete="address-level1" /></div>
      <div><label className="label" htmlFor="a-pin">Pincode</label><input id="a-pin" className="input" required inputMode="numeric" pattern="[1-9][0-9]{5}" title="6-digit pincode" value={f.pincode} onChange={set('pincode')} maxLength={6} autoComplete="postal-code" /></div>
      {!guest && <label className="flex items-end gap-2 pb-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-600" checked={f.isDefault} onChange={set('isDefault')} /> Make this my default address</label>}
      <div className="sm:col-span-2"><ErrorBox msg={err} /></div>
      <div className="flex gap-2 sm:col-span-2"><button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : guest ? 'Deliver to this address' : 'Save address'}</button>{onCancel && <button type="button" className="btn-outline" onClick={onCancel}>Cancel</button>}</div>
    </form>
  );
}
