import { Link } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { Breadcrumbs, Empty, ProductGridSkeleton, useAsync } from '../components/ui';
import { useApp } from '../context/app';
import { api } from '../lib/api';

export default function Wishlist() {
  const { wishlist } = useApp();
  const { data, loading } = useAsync(() => api.get('/api/wishlist'), []);
  // Reflect removals made via the heart button without refetching.
  const items = (data?.items ?? []).filter((i: any) => wishlist.has(i.product.id));
  return (
    <div>
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Wishlist' }]} />
      <h1 className="mb-6 text-2xl font-extrabold tracking-tight sm:text-3xl">My wishlist {items.length > 0 && <span className="text-base font-medium text-slate-400">({items.length})</span>}</h1>
      {loading ? <ProductGridSkeleton n={4} /> : items.length === 0 ? (
        <Empty icon="heart" title="Your wishlist is empty" hint="Tap the heart on any product to save it here for later." action={<Link to="/products" className="btn-primary">Browse products</Link>} />
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{items.map((i: any) => <ProductCard key={i.id} p={i.product} />)}</div>
      )}
    </div>
  );
}
