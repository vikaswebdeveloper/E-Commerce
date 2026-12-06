import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import Layout from './components/Layout';
import { RequireAuth, PageSkeleton } from './components/ui';
import Home from './pages/Home';
import Products from './pages/Products';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import Wishlist from './pages/Wishlist';
import Compare from './pages/Compare';
import Track from './pages/Track';
import { Forgot, Login, Reset, Signup, Unsubscribed, VerifyEmail } from './pages/AuthPages';
import { StaticPage, NotFound } from './pages/Static';

const Checkout = lazy(() => import('./pages/Checkout'));
const AccountLayout = lazy(() => import('./pages/account/AccountLayout'));
const Overview = lazy(() => import('./pages/account/Overview'));
const Orders = lazy(() => import('./pages/account/Orders'));
const OrderDetail = lazy(() => import('./pages/account/OrderDetail'));
const Addresses = lazy(() => import('./pages/account/Addresses'));
const Security = lazy(() => import('./pages/account/Security'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const Dashboard = lazy(() => import('./pages/admin/Dashboard'));
const AdminProducts = lazy(() => import('./pages/admin/AdminProducts'));
const AdminCategories = lazy(() => import('./pages/admin/AdminCategories'));
const AdminOrders = lazy(() => import('./pages/admin/AdminOrders'));
const AdminReturns = lazy(() => import('./pages/admin/AdminReturns'));
const AdminCustomers = lazy(() => import('./pages/admin/AdminCustomers'));
const AdminCoupons = lazy(() => import('./pages/admin/AdminCoupons'));
const AdminReviews = lazy(() => import('./pages/admin/AdminReviews'));
const AdminQuestions = lazy(() => import('./pages/admin/AdminQuestions'));
const AdminSubscribers = lazy(() => import('./pages/admin/AdminSubscribers'));
const AdminAudit = lazy(() => import('./pages/admin/AdminAudit'));

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/** Old /orders/:id links (emails sent before the account area existed) keep working. */
function LegacyOrder() {
  const { id } = useParams();
  return <Navigate to={`/account/orders/${id}`} replace />;
}

export default function App() {
  return (
    <>
      <ScrollTop />
      <Suspense fallback={<div className="container-x py-8"><PageSkeleton /></div>}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="products" element={<Products />} />
            <Route path="products/:slug" element={<ProductDetail />} />
            <Route path="compare" element={<Compare />} />
            <Route path="cart" element={<Cart />} />
            <Route path="track" element={<Track />} />
            <Route path="wishlist" element={<RequireAuth><Wishlist /></RequireAuth>} />
            <Route path="checkout" element={<Checkout />} />
            <Route path="account" element={<RequireAuth><AccountLayout /></RequireAuth>}>
              <Route index element={<Overview />} />
              <Route path="orders" element={<Orders />} />
              <Route path="orders/:id" element={<OrderDetail />} />
              <Route path="addresses" element={<Addresses />} />
              <Route path="security" element={<Security />} />
            </Route>
            <Route path="orders" element={<Navigate to="/account/orders" replace />} />
            <Route path="orders/:id" element={<LegacyOrder />} />
            <Route path="login" element={<Login />} />
            <Route path="signup" element={<Signup />} />
            <Route path="forgot-password" element={<Forgot />} />
            <Route path="reset-password" element={<Reset />} />
            <Route path="verify-email" element={<VerifyEmail />} />
            <Route path="unsubscribed" element={<Unsubscribed />} />
            {['about', 'contact', 'faq', 'shipping', 'returns', 'privacy', 'terms'].map((s) => (
              <Route key={s} path={s} element={<StaticPage slug={s} />} />
            ))}
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="admin" element={<RequireAuth admin><AdminLayout /></RequireAuth>}>
            <Route index element={<Dashboard />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="categories" element={<AdminCategories />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="returns" element={<AdminReturns />} />
            <Route path="customers" element={<AdminCustomers />} />
            <Route path="coupons" element={<AdminCoupons />} />
            <Route path="reviews" element={<AdminReviews />} />
            <Route path="questions" element={<AdminQuestions />} />
            <Route path="subscribers" element={<AdminSubscribers />} />
            <Route path="audit" element={<AdminAudit />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}
