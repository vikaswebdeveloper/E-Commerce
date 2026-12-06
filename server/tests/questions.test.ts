import { describe, expect, it } from 'vitest';
import { admin, app, customer, makeProduct, prisma, request } from './helpers.js';

describe('compare: filter products by ids', () => {
  it('returns only the requested active products, capped at 4', async () => {
    const ps = [];
    for (let i = 0; i < 6; i++) ps.push(await makeProduct());
    const hidden = await makeProduct({ isActive: false });
    const ids = [...ps.map((p) => p.id), hidden.id].join(',');
    const res = await request(app).get('/api/products').query({ ids });
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(4);
    expect(res.body.items.map((i: any) => i.id)).not.toContain(hidden.id);
    expect((await request(app).get('/api/products').query({ ids: hidden.id })).body.total).toBe(0);
  });
});

describe('product questions', () => {
  it('lets a signed-in customer ask, shows it publicly with a short name, and the admin answers it', async () => {
    const p = await makeProduct();
    const c = await customer();
    await prisma.user.update({ where: { id: c.user.id }, data: { name: 'Asha Rao' } });
    const asked = await c.agent.post(`/api/questions/product/${p.id}`).send({ question: 'Does it come with a warranty?' });
    expect(asked.status).toBe(201);

    const list = await request(app).get(`/api/questions/product/${p.id}`);
    expect(list.body.total).toBe(1);
    expect(list.body.questions[0]).toMatchObject({ question: 'Does it come with a warranty?', answer: null, askedBy: 'Asha R.' });
    expect(JSON.stringify(list.body)).not.toContain(c.email); // never leak the asker's identity

    const a = await admin();
    const answered = await a.agent.patch(`/api/admin/questions/${asked.body.question.id}`).send({ answer: 'Yes, 1 year.' });
    expect(answered.status).toBe(200);
    expect((await request(app).get(`/api/questions/product/${p.id}`)).body.questions[0].answer).toBe('Yes, 1 year.');
    expect(await prisma.auditLog.count({ where: { action: 'ANSWER', entityId: asked.body.question.id } })).toBe(1);
  });

  it('requires login, validates and strips markup, and ignores inactive products', async () => {
    const p = await makeProduct();
    const c = await customer();
    expect((await request(app).post(`/api/questions/product/${p.id}`).send({ question: 'Is this available?' })).status).toBe(401);
    expect((await c.agent.post(`/api/questions/product/${p.id}`).send({ question: 'short' })).status).toBe(400);
    expect((await c.agent.post(`/api/questions/product/${p.id}`).send({ question: 'x'.repeat(301) })).status).toBe(400);
    const r = await c.agent.post(`/api/questions/product/${p.id}`).send({ question: '<script>alert(1)</script>Is it waterproof?' });
    expect(r.body.question.question).toBe('alert(1)Is it waterproof?');
    const off = await makeProduct({ isActive: false });
    expect((await c.agent.post(`/api/questions/product/${off.id}`).send({ question: 'Is this available?' })).status).toBe(404);
  });

  it('limits a customer to 5 questions a day', async () => {
    const p = await makeProduct();
    const c = await customer();
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await c.agent.post(`/api/questions/product/${p.id}`).send({ question: `Question number ${i} here` })).status);
    expect(codes).toEqual([201, 201, 201, 201, 201, 429]);
  });

  it('hides moderated questions from the public list, and only admins can moderate', async () => {
    const p = await makeProduct();
    const c = await customer();
    const q = (await c.agent.post(`/api/questions/product/${p.id}`).send({ question: 'Spam spam spam spam' })).body.question;
    expect((await c.agent.patch(`/api/admin/questions/${q.id}`).send({ isHidden: true })).status).toBe(403);
    expect((await request(app).get('/api/admin/questions')).status).toBe(401);
    const a = await admin();
    expect((await a.agent.patch(`/api/admin/questions/${q.id}`).send({ isHidden: true })).status).toBe(200);
    expect((await request(app).get(`/api/questions/product/${p.id}`)).body.total).toBe(0);
    expect((await a.agent.get('/api/admin/questions').query({ status: 'all' })).body.questions.some((x: any) => x.id === q.id)).toBe(true);
    expect((await a.agent.delete(`/api/admin/questions/${q.id}`)).status).toBe(200);
    expect((await a.agent.delete(`/api/admin/questions/${q.id}`)).status).toBe(404);
  });
});
