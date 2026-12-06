import { describe, expect, it } from 'vitest';
import { app, customer, makeAddress, makeProduct, prisma, request, signPayment } from './helpers.js';

const address = { fullName: 'Guest Buyer', phone: '9876543210', line1: '12 Test Street', city: 'Pune', state: 'MH', pincode: '411001' };
const guestEmail = () => `guest-${Math.random().toString(36).slice(2, 9)}@test.dev`;

describe('guest cart quote', () => {
  it('prices a browser-held cart from the database and drops unavailable products', async () => {
    const p = await makeProduct({ price: 70000, stock: 4 });
    const off = await makeProduct({ isActive: false });
    const res = await request(app).post('/api/cart/quote').send({ items: [{ productId: p.id, quantity: 2 }, { productId: off.id, quantity: 1 }, { productId: 'nope', quantity: 1 }] });
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body).toMatchObject({ subtotal: 140000, count: 2 });
    expect(res.body.items[0].available).toBe(true);
    const over = await request(app).post('/api/cart/quote').send({ items: [{ productId: p.id, quantity: 9 }] });
    expect(over.body.items[0].available).toBe(false);
    expect((await request(app).post('/api/cart/quote').send({ items: [{ productId: p.id, quantity: 0 }] })).status).toBe(400);
  });
});

describe('guest checkout', () => {
  it('places a COD order without an account and lets the guest track it with order number + email', async () => {
    const p = await makeProduct({ price: 50000, stock: 5 });
    const email = guestEmail();
    const res = await request(app).post('/api/orders/guest').send({ email, address, items: [{ productId: p.id, quantity: 2 }], paymentMethod: 'COD' });
    expect(res.status).toBe(201);
    expect(res.body.order).toMatchObject({ userId: null, guestEmail: email, status: 'PROCESSING', subtotal: 100000 });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(3);

    const ref = res.body.order.id.slice(-8).toUpperCase();
    const tracked = await request(app).post('/api/orders/track').send({ order: `#${ref}`, email });
    expect(tracked.status).toBe(200);
    expect(tracked.body.order.id).toBe(res.body.order.id);
    // wrong email / wrong number give the same 404 (no probing)
    expect((await request(app).post('/api/orders/track').send({ order: ref, email: guestEmail() })).status).toBe(404);
    expect((await request(app).post('/api/orders/track').send({ order: 'ABCDEFGH', email })).status).toBe(404);
    expect((await request(app).post('/api/orders/track').send({ order: 'x', email })).status).toBe(400);
  });

  it('members can track their own orders by email too, but strangers cannot', async () => {
    const c = await customer();
    const p = await makeProduct();
    const addr = await makeAddress(c.user.id);
    await c.agent.post('/api/cart').send({ productId: p.id, quantity: 1 });
    const o = (await c.agent.post('/api/orders').send({ addressId: addr.id, paymentMethod: 'COD' })).body.order;
    const ref = o.id.slice(-8);
    expect((await request(app).post('/api/orders/track').send({ order: ref, email: c.email })).status).toBe(200);
    expect((await request(app).post('/api/orders/track').send({ order: ref, email: guestEmail() })).status).toBe(404);
  });

  it('recomputes prices on the server and ignores anything the client claims', async () => {
    const p = await makeProduct({ price: 50000, stock: 5 });
    const res = await request(app).post('/api/orders/guest').send({ email: guestEmail(), address, items: [{ productId: p.id, quantity: 1, price: 1 }], paymentMethod: 'COD', total: 1 });
    expect(res.status).toBe(201);
    expect(res.body.order.total).toBe(50000 + 4900); // below the free-shipping threshold
  });

  it('validates input, stock, coupons and the guest COD ceiling', async () => {
    const p = await makeProduct({ price: 50000, stock: 2 });
    const post = (over: Record<string, unknown>) => request(app).post('/api/orders/guest').send({ email: guestEmail(), address, items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'COD', ...over });
    expect((await post({ email: 'nope' })).status).toBe(400);
    expect((await post({ items: [] })).status).toBe(400);
    expect((await post({ address: { ...address, phone: '123' } })).status).toBe(400);
    expect((await post({ items: [{ productId: p.id, quantity: 3 }] })).status).toBe(409); // not enough stock
    expect((await post({ couponCode: 'NOPE' })).status).toBe(400);
    const big = await makeProduct({ price: 600000, stock: 5 });
    const cod = await post({ items: [{ productId: big.id, quantity: 1 }] });
    expect(cod.status).toBe(400); // > ₹5,000 COD for guests
    expect((await prisma.product.findUniqueOrThrow({ where: { id: big.id } })).stock).toBe(5); // the failed order rolled back
  });

  it('pays online without an account: the signature authorises the order, and tampering fails', async () => {
    const p = await makeProduct({ price: 50000, stock: 5 });
    const email = guestEmail();
    const res = await request(app).post('/api/orders/guest').send({ email, address, items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'RAZORPAY' });
    expect(res.status).toBe(201);
    expect(res.body.order.status).toBe('PENDING_PAYMENT');
    const rzp = res.body.payment.razorpayOrderId;
    expect((await request(app).post('/api/payments/verify').send({ ...signPayment(rzp), razorpay_signature: 'f'.repeat(64) })).status).toBe(400);
    const ok = await request(app).post('/api/payments/verify').send(signPayment(rzp));
    expect(ok.status).toBe(200);
    expect(ok.body.order.status).toBe('PAID');
  });

  it('does not let a signed-out visitor verify a member’s order', async () => {
    const c = await customer();
    const p = await makeProduct();
    const addr = await makeAddress(c.user.id);
    await c.agent.post('/api/cart').send({ productId: p.id, quantity: 1 });
    const res = await c.agent.post('/api/orders').send({ addressId: addr.id, paymentMethod: 'RAZORPAY' });
    expect((await request(app).post('/api/payments/verify').send(signPayment(res.body.payment.razorpayOrderId))).status).toBe(404);
    expect((await c.agent.post('/api/payments/verify').send(signPayment(res.body.payment.razorpayOrderId))).status).toBe(200);
  });

  it('guest orders are invisible to every member and cannot be cancelled by one', async () => {
    const p = await makeProduct();
    const res = await request(app).post('/api/orders/guest').send({ email: guestEmail(), address, items: [{ productId: p.id, quantity: 1 }], paymentMethod: 'COD' });
    const c = await customer();
    expect((await c.agent.get(`/api/orders/${res.body.order.id}`)).status).toBe(404);
    expect((await c.agent.post(`/api/orders/${res.body.order.id}/cancel`).send({})).status).toBe(404);
    expect((await c.agent.get('/api/orders')).body.orders).toHaveLength(0);
  });
});
