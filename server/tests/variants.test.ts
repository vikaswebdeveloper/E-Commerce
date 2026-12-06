import { describe, expect, it } from 'vitest';
import { admin, app, category, customer, makeAddress, prisma, request } from './helpers.js';

const OPTIONS = [{ name: 'Size', values: ['S', 'M', 'L'] }, { name: 'Colour', values: ['Black', 'Red'] }];
const body = async (over: Record<string, unknown> = {}) => ({
  name: `Tee ${Math.random().toString(36).slice(2, 7)}`, description: 'A soft cotton tee', price: 99900, mrp: 99900, stock: 0,
  categoryId: await category(), options: OPTIONS,
  variants: [
    { attrs: { Size: 'S', Colour: 'Black' }, price: 49900, mrp: 79900, stock: 3 },
    { attrs: { Size: 'M', Colour: 'Black' }, price: 59900, mrp: 79900, stock: 5 },
    { attrs: { Size: 'M', Colour: 'Red' }, price: 59900, mrp: 79900, stock: 0 },
  ],
  ...over,
});

async function makeVariantProduct() {
  const a = await admin();
  const res = await a.agent.post('/api/admin/products').send(await body());
  expect(res.status).toBe(201);
  return { a, product: res.body.product };
}

describe('product variants: admin', () => {
  it('derives label, lowest price, discount and total stock from the variants', async () => {
    const { product } = await makeVariantProduct();
    expect(product.price).toBe(49900);
    expect(product.mrp).toBe(79900);
    expect(product.stock).toBe(8);
    expect(product.discountPct).toBe(38);
    expect(product.variants.map((v: any) => v.label)).toEqual(['S / Black', 'M / Black', 'M / Red']);
    const detail = await request(app).get(`/api/products/${product.slug}`);
    expect(detail.body.product.options).toEqual(OPTIONS);
    expect(detail.body.product.variants).toHaveLength(3);
  });

  it('rejects invalid combinations (unknown value, missing option, duplicates, MRP below price)', async () => {
    const a = await admin();
    const bad = async (variants: unknown[]) => (await a.agent.post('/api/admin/products').send(await body({ variants }))).status;
    expect(await bad([{ attrs: { Size: 'XXL', Colour: 'Black' }, price: 1000, mrp: 1000, stock: 1 }])).toBe(400);
    expect(await bad([{ attrs: { Size: 'S' }, price: 1000, mrp: 1000, stock: 1 }])).toBe(400);
    expect(await bad([{ attrs: { Size: 'S', Colour: 'Red' }, price: 1000, mrp: 1000, stock: 1 }, { attrs: { Size: 'S', Colour: 'Red' }, price: 1000, mrp: 1000, stock: 1 }])).toBe(400);
    expect(await bad([{ attrs: { Size: 'S', Colour: 'Red' }, price: 2000, mrp: 1000, stock: 1 }])).toBe(400);
    expect(await bad([])).toBe(400); // options without variants
  });

  it('keeps variant ids on edit (so carts survive) and removes dropped variants', async () => {
    const { a, product } = await makeVariantProduct();
    const [s, m] = product.variants;
    const res = await a.agent.put(`/api/admin/products/${product.id}`).send(await body({
      name: product.name,
      variants: [{ id: s.id, attrs: { Size: 'S', Colour: 'Black' }, price: 40000, mrp: 79900, stock: 9 }, { id: m.id, attrs: { Size: 'M', Colour: 'Black' }, price: 59900, mrp: 79900, stock: 5 }],
    }));
    expect(res.status).toBe(200);
    expect(res.body.product.variants.map((v: any) => v.id)).toEqual([s.id, m.id]);
    expect(res.body.product.price).toBe(40000);
    expect(res.body.product.stock).toBe(14);
    expect(await prisma.productVariant.count({ where: { productId: product.id } })).toBe(2);
  });
});

describe('product variants: cart and checkout', () => {
  it('requires choosing a variant, prices from the variant and checks that variant’s stock', async () => {
    const { product } = await makeVariantProduct();
    const [s, , red] = product.variants;
    const c = await customer();
    expect((await c.agent.post('/api/cart').send({ productId: product.id, quantity: 1 })).status).toBe(400); // must choose
    expect((await c.agent.post('/api/cart').send({ productId: product.id, variantId: red.id, quantity: 1 })).status).toBe(409); // that variant is out of stock
    expect((await c.agent.post('/api/cart').send({ productId: product.id, variantId: s.id, quantity: 4 })).status).toBe(409); // only 3
    const ok = await c.agent.post('/api/cart').send({ productId: product.id, variantId: s.id, quantity: 2 });
    expect(ok.status).toBe(201);
    expect(ok.body.items[0]).toMatchObject({ variantLabel: 'S / Black', quantity: 2, product: { price: 49900 } });
    expect(ok.body.subtotal).toBe(99800);
  });

  it('keeps one cart line per variant, and updates / removes by variant', async () => {
    const { product } = await makeVariantProduct();
    const [s, m] = product.variants;
    const c = await customer();
    await c.agent.post('/api/cart').send({ productId: product.id, variantId: s.id, quantity: 1 });
    await c.agent.post('/api/cart').send({ productId: product.id, variantId: m.id, quantity: 1 });
    await c.agent.post('/api/cart').send({ productId: product.id, variantId: m.id, quantity: 1 });
    let cart = (await c.agent.get('/api/cart')).body;
    expect(cart.items.map((i: any) => [i.variantLabel, i.quantity])).toEqual([['S / Black', 1], ['M / Black', 2]]);
    cart = (await c.agent.put(`/api/cart/${product.id}`).send({ quantity: 3, variantId: s.id })).body;
    expect(cart.items.find((i: any) => i.variantId === s.id).quantity).toBe(3);
    cart = (await c.agent.delete(`/api/cart/${product.id}`).query({ variantId: m.id })).body;
    expect(cart.items).toHaveLength(1);
  });

  it('reserves stock per variant at checkout, snapshots the label, and restocks on cancel', async () => {
    const { product } = await makeVariantProduct();
    const [s] = product.variants;
    const c = await customer();
    const addr = await makeAddress(c.user.id);
    await c.agent.post('/api/cart').send({ productId: product.id, variantId: s.id, quantity: 2 });
    const res = await c.agent.post('/api/orders').send({ addressId: addr.id, paymentMethod: 'COD' });
    expect(res.status).toBe(201);
    expect(res.body.order.items[0]).toMatchObject({ variantId: s.id, variantLabel: 'S / Black', price: 49900, quantity: 2 });
    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: s.id } })).stock).toBe(1);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(6);
    await c.agent.post(`/api/orders/${res.body.order.id}/cancel`).expect(200);
    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: s.id } })).stock).toBe(3);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(8);
  });

  it('cannot oversell a variant under concurrent checkouts', async () => {
    const { product } = await makeVariantProduct();
    const [s] = product.variants; // stock 3
    const buyers = await Promise.all([customer(), customer(), customer(), customer()]);
    const addrs = await Promise.all(buyers.map((b) => makeAddress(b.user.id)));
    await Promise.all(buyers.map((b) => b.agent.post('/api/cart').send({ productId: product.id, variantId: s.id, quantity: 2 })));
    const results = await Promise.all(buyers.map((b, i) => b.agent.post('/api/orders').send({ addressId: addrs[i].id, paymentMethod: 'COD' })));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1); // 3 in stock, 2 each -> exactly one wins
    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: s.id } })).stock).toBe(1);
  });
});
