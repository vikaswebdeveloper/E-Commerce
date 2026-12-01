import { describe, expect, it } from 'vitest';
import { admin, app, category, customer, makeAddress, makeProduct, prisma, readyToCheckout, request } from './helpers.js';
import { unsubscribeToken } from '../src/routes/newsletter.js';

/** A delivered COD order for a fresh customer. */
async function deliveredOrder(daysAgo = 0) {
  const c = await customer();
  const a = await admin();
  const p = await makeProduct();
  const addr = await readyToCheckout(c, [{ id: p.id, qty: 1 }]);
  const order = (await c.agent.post('/api/orders').send({ addressId: addr, paymentMethod: 'COD' }).expect(201)).body.order;
  await a.agent.patch(`/api/admin/orders/${order.id}/status`).send({ status: 'SHIPPED' }).expect(200);
  await a.agent.patch(`/api/admin/orders/${order.id}/status`).send({ status: 'DELIVERED' }).expect(200);
  if (daysAgo) await prisma.order.update({ where: { id: order.id }, data: { deliveredAt: new Date(Date.now() - daysAgo * 86400_000) } });
  return { c, a, order, p };
}

describe('order tracking', () => {
  it('stores courier + tracking number when shipping and exposes it to the customer', async () => {
    const c = await customer();
    const a = await admin();
    const p = await makeProduct();
    const addr = await readyToCheckout(c, [{ id: p.id, qty: 1 }]);
    const order = (await c.agent.post('/api/orders').send({ addressId: addr, paymentMethod: 'COD' }).expect(201)).body.order;

    const res = await a.agent.patch(`/api/admin/orders/${order.id}/status`).send({ status: 'SHIPPED', courier: 'Delhivery', trackingNumber: 'DLV-123456' }).expect(200);
    expect(res.body.order).toMatchObject({ status: 'SHIPPED', courier: 'Delhivery', trackingNumber: 'DLV-123456' });
    expect(res.body.order.shippedAt).toBeTruthy();

    const mine = (await c.agent.get(`/api/orders/${order.id}`)).body.order;
    expect(mine.trackingNumber).toBe('DLV-123456');
    await a.agent.patch(`/api/admin/orders/${order.id}/status`).send({ status: 'DELIVERED' }).expect(200);
    expect((await c.agent.get(`/api/orders/${order.id}`)).body.order.deliveredAt).toBeTruthy();
  });

  it('rejects malformed tracking numbers (no markup / injection)', async () => {
    const c = await customer();
    const a = await admin();
    const p = await makeProduct();
    const addr = await readyToCheckout(c, [{ id: p.id, qty: 1 }]);
    const order = (await c.agent.post('/api/orders').send({ addressId: addr, paymentMethod: 'COD' }).expect(201)).body.order;
    for (const bad of ['<script>', 'a', 'x'.repeat(50), "1'; DROP TABLE", '../../etc']) {
      expect((await a.agent.patch(`/api/admin/orders/${order.id}/status`).send({ status: 'SHIPPED', trackingNumber: bad })).status, bad).toBe(400);
    }
  });
});

describe('returns', () => {
  const ask = (c: any, id: string, body: object = { reason: 'DEFECTIVE', details: 'Stopped working' }) => c.agent.post(`/api/orders/${id}/return`).send(body);

  it('lets the owner request a return for a delivered order, once', async () => {
    const { c, order } = await deliveredOrder();
    const res = await ask(c, order.id);
    expect(res.status).toBe(201);
    expect(res.body.returnRequest.status).toBe('REQUESTED');
    expect((await ask(c, order.id)).status).toBe(409); // only one per order
    expect((await c.agent.get(`/api/orders/${order.id}`)).body.order.returnRequest.reason).toBe('DEFECTIVE');
  });

  it('is only possible for delivered orders, inside the return window, by the owner', async () => {
    const pending = await customer();
    const p = await makeProduct();
    const addr = await readyToCheckout(pending, [{ id: p.id, qty: 1 }]);
    const o = (await pending.agent.post('/api/orders').send({ addressId: addr, paymentMethod: 'COD' }).expect(201)).body.order;
    expect((await ask(pending, o.id)).status).toBe(409); // not delivered yet

    const late = await deliveredOrder(8);
    expect((await ask(late.c, late.order.id)).status).toBe(409); // window (7 days) closed

    const mine = await deliveredOrder();
    const other = await customer();
    expect((await ask(other, mine.order.id)).status).toBe(404); // someone else's order

    expect((await ask(mine.c, mine.order.id, { reason: 'BECAUSE', details: 'x' })).status).toBe(400);
  });

  it('strips markup from the details', async () => {
    const { c, order } = await deliveredOrder();
    const res = await ask(c, order.id, { reason: 'OTHER', details: '<img src=x onerror=alert(1)>It broke' });
    expect(res.body.returnRequest.details).not.toMatch(/[<>]/);
  });

  it('admin can approve, then refund; invalid jumps are refused; customers cannot manage returns', async () => {
    const { c, a, order } = await deliveredOrder();
    const rr = (await ask(c, order.id)).body.returnRequest;

    expect((await c.agent.patch(`/api/admin/returns/${rr.id}`).send({ status: 'APPROVED' })).status).toBe(403);
    expect((await a.agent.patch(`/api/admin/returns/${rr.id}`).send({ status: 'REFUNDED' })).status).toBe(409); // must approve first
    expect((await a.agent.patch(`/api/admin/returns/${rr.id}`).send({ status: 'APPROVED', adminNote: 'Pickup tomorrow' })).status).toBe(200);
    const done = await a.agent.patch(`/api/admin/returns/${rr.id}`).send({ status: 'REFUNDED' });
    expect(done.status).toBe(200);
    expect(done.body.returnRequest.resolvedAt).toBeTruthy();
    expect((await prisma.order.findUnique({ where: { id: order.id } }))!.paymentStatus).toBe('REFUNDED');
    expect((await a.agent.patch(`/api/admin/returns/${rr.id}`).send({ status: 'REJECTED' })).status).toBe(409); // final state

    const list = await a.agent.get('/api/admin/returns').query({ status: 'REFUNDED' }).expect(200);
    expect(list.body.returns.some((r: any) => r.id === rr.id)).toBe(true);
    expect((await customer().then((x) => x.agent.get('/api/admin/returns'))).status).toBe(403);
  });

  it('admin can reject a return', async () => {
    const { c, a, order } = await deliveredOrder();
    const rr = (await ask(c, order.id)).body.returnRequest;
    const res = await a.agent.patch(`/api/admin/returns/${rr.id}`).send({ status: 'REJECTED', adminNote: 'Outside policy' });
    expect(res.body.returnRequest.status).toBe('REJECTED');
  });
});

describe('newsletter', () => {
  const email = () => `news-${Math.random().toString(36).slice(2)}@test.dev`;

  it('subscribes idempotently and answers identically either way (no enumeration)', async () => {
    const e = email();
    const a = await request(app).post('/api/newsletter').send({ email: e });
    const b = await request(app).post('/api/newsletter').send({ email: e });
    expect(a.status).toBe(200);
    expect(a.body).toEqual(b.body);
    expect(await prisma.newsletterSubscriber.count({ where: { email: e } })).toBe(1);
  });

  it('validates the address and ignores bots (honeypot)', async () => {
    expect((await request(app).post('/api/newsletter').send({ email: 'nope' })).status).toBe(400);
    const e = email();
    expect((await request(app).post('/api/newsletter').send({ email: e, website: 'http://spam' })).status).toBe(200);
    expect(await prisma.newsletterSubscriber.count({ where: { email: e } })).toBe(0);
  });

  it('unsubscribes only with a correctly signed link', async () => {
    const e = email();
    await request(app).post('/api/newsletter').send({ email: e });
    const bad = await request(app).get('/api/newsletter/unsubscribe').query({ email: e, token: 'f'.repeat(64) });
    expect(bad.status).toBe(302);
    expect((await prisma.newsletterSubscriber.findUnique({ where: { email: e } }))!.unsubscribedAt).toBeNull();

    const good = await request(app).get('/api/newsletter/unsubscribe').query({ email: e, token: unsubscribeToken(e) });
    expect(good.status).toBe(302);
    expect(good.headers.location).toMatch(/\/unsubscribed$/);
    expect((await prisma.newsletterSubscriber.findUnique({ where: { email: e } }))!.unsubscribedAt).not.toBeNull();
    // a token for one address never works for another
    const other = email();
    await request(app).post('/api/newsletter').send({ email: other });
    await request(app).get('/api/newsletter/unsubscribe').query({ email: other, token: unsubscribeToken(e) });
    expect((await prisma.newsletterSubscriber.findUnique({ where: { email: other } }))!.unsubscribedAt).toBeNull();
  });

  it('admin can list subscribers (customers cannot)', async () => {
    const a = await admin();
    const e = email();
    await request(app).post('/api/newsletter').send({ email: e });
    const list = await a.agent.get('/api/admin/subscribers').query({ q: e }).expect(200);
    expect(list.body.subscribers).toHaveLength(1);
    expect((await customer().then((c) => c.agent.get('/api/admin/subscribers'))).status).toBe(403);
    expect((await request(app).get('/api/admin/subscribers')).status).toBe(401);
  });
});

describe('CSV exports', () => {
  it('neutralises spreadsheet formulas in user-controlled fields (CSV injection)', async () => {
    const a = await admin();
    const c = await customer();
    await prisma.user.update({ where: { id: c.user.id }, data: { name: '=HYPERLINK("http://evil.example","click")' } });
    const p = await makeProduct();
    const addr = await readyToCheckout(c, [{ id: p.id, qty: 1 }]);
    await c.agent.post('/api/orders').send({ addressId: addr, paymentMethod: 'COD' }).expect(201);

    const res = await a.agent.get('/api/admin/export/orders.csv').expect(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment/);
    expect(res.text).toContain(`"'=HYPERLINK(""http://evil.example"",""click"")"`);
    expect(res.text).not.toMatch(/,"=HYPERLINK/);
  });

  it('is admin-only', async () => {
    expect((await customer().then((c) => c.agent.get('/api/admin/export/orders.csv'))).status).toBe(403);
    expect((await request(app).get('/api/admin/export/subscribers.csv')).status).toBe(401);
    const a = await admin();
    expect((await a.agent.get('/api/admin/export/subscribers.csv')).status).toBe(200);
  });
});

describe('catalog: deals, highlights, category images', () => {
  it('stores highlights + a derived discount percentage and sorts by biggest discount', async () => {
    const a = await admin();
    const cat = await category();
    const mk = (name: string, price: number, mrp: number) =>
      a.agent.post('/api/admin/products').send({ name, description: 'desc here', price, mrp, stock: 5, categoryId: cat, highlights: ['<b>Fast</b> charging', '1 year warranty'] }).expect(201);
    const tag = Math.random().toString(36).slice(2, 7);
    const big = (await mk(`Deal${tag} big`, 5000, 10000)).body.product;
    await mk(`Deal${tag} small`, 9000, 10000);

    expect(big.discountPct).toBe(50);
    expect(big.highlights).toEqual(['Fast charging', '1 year warranty']); // markup stripped

    const sorted = (await request(app).get('/api/products').query({ q: `Deal${tag}`, sort: 'discount' })).body.items;
    expect(sorted.map((p: any) => p.discountPct)).toEqual([50, 10]);
    expect((await request(app).get('/api/products').query({ q: `Deal${tag}`, minDiscount: 20 })).body.total).toBe(1);

    const detail = (await request(app).get(`/api/products/${big.slug}`)).body.product;
    expect(detail.highlights).toHaveLength(2);

    await a.agent.put(`/api/admin/products/${big.id}`).send({ name: big.name, description: 'desc here', price: 9500, mrp: 10000, stock: 5, categoryId: cat }).expect(200);
    expect((await request(app).get(`/api/products/${big.slug}`)).body.product.discountPct).toBe(5); // recalculated on edit
  });

  it('categories can carry an image (only safe URLs)', async () => {
    const a = await admin();
    const ok = await a.agent.post('/api/admin/categories').send({ name: `Img Cat ${Math.random()}`, image: 'https://images.example.com/c.jpg' });
    expect(ok.status).toBe(201);
    expect((await request(app).get('/api/categories')).body.categories.find((c: any) => c.id === ok.body.category.id).image).toBe('https://images.example.com/c.jpg');
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', '//evil.com/x.png']) {
      expect((await a.agent.post('/api/admin/categories').send({ name: `Bad ${Math.random()}`, image: bad })).status).toBe(400);
    }
  });

  it('rejects an invalid sort or discount filter', async () => {
    expect((await request(app).get('/api/products').query({ sort: 'drop' })).status).toBe(400);
    expect((await request(app).get('/api/products').query({ minDiscount: 500 })).status).toBe(400);
  });
});

void makeAddress;
