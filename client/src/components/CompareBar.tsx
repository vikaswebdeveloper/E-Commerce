import { Link, useLocation } from 'react-router-dom';
import { useApp } from '../context/app';
import { MAX_COMPARE, useCompare } from '../lib/compare';
import { Icon } from './icons';
import { Img } from './ui';

/** Floating tray that appears once a product has been picked for comparison. */
export default function CompareBar() {
  const { items, remove, clear } = useCompare();
  const { pathname } = useLocation();
  const { toast } = useApp();
  if (items.length === 0 || pathname === '/compare') return null;
  return (
    <div role="region" aria-label="Compare products" className="fixed inset-x-3 bottom-20 z-30 mx-auto max-w-3xl animate-fade-up rounded-3xl border border-slate-200 bg-white/90 p-3 shadow-pop backdrop-blur-xl md:bottom-5">
      <div className="flex items-center gap-3">
        <ul className="flex min-w-0 flex-1 items-center gap-2">
          {items.map((i) => (
            <li key={i.id} className="relative">
              <div className="h-12 w-12 overflow-hidden rounded-xl bg-slate-100"><Img src={i.image ?? undefined} alt={i.name} className="h-full w-full object-cover" /></div>
              <button onClick={() => remove(i.id)} aria-label={`Remove ${i.name} from compare`} className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-slate-900 text-slate-50"><Icon name="x" className="h-3 w-3" /></button>
            </li>
          ))}
          {Array.from({ length: MAX_COMPARE - items.length }).map((_, n) => <li key={n} aria-hidden="true" className="h-12 w-12 rounded-xl border-2 border-dashed border-slate-300" />)}
        </ul>
        <button onClick={clear} className="btn-ghost btn-sm hidden sm:inline-flex">Clear</button>
        {items.length >= 2 ? (
          <Link to="/compare" className="btn-primary btn-sm !px-4">Compare ({items.length})</Link>
        ) : (
          <button className="btn-outline btn-sm" onClick={() => toast('Pick at least one more product to compare')}>Compare</button>
        )}
      </div>
    </div>
  );
}
