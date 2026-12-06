import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sendMail = vi.fn(async (..._a: unknown[]) => true);
vi.mock('../src/lib/mailer.js', () => ({ sendMail: (...a: unknown[]) => sendMail(...a) }));

const PW = 'Passw0rd!x';
const addr = () => `new-${Math.random().toString(36).slice(2, 9)}@example.com`;

beforeEach(() => {
  vi.resetModules();
  sendMail.mockClear();
  vi.stubEnv('REQUIRE_EMAIL_VERIFICATION', '1');
});
afterEach(() => vi.unstubAllEnvs());

async function boot() {
  const { createApp } = await import('../src/app.js');
  const request = (await import('supertest')).default;
  const { prisma } = await import('../src/db.js');
  return { api: request(createApp()), prisma };
}
const tokenFromMail = () => String(sendMail.mock.calls.at(-1)?.[2]).match(/token=([0-9a-f]{64})/)![1];

describe('signup needs a confirmed email', () => {
  it('creates no session until the emailed link is opened, then allows sign-in', async () => {
    const { api } = await boot();
    const email = addr();
    const res = await api.post('/api/auth/signup').send({ name: 'Asha Rao', email, password: PW });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ pendingVerification: true, email });
    expect(res.headers['set-cookie']).toBeUndefined(); // no session
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0]).toBe(email);

    const blocked = await api.post('/api/auth/login').send({ email, password: PW });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('EMAIL_NOT_VERIFIED');
    // a wrong password still looks like any other failed login: no way to learn which emails are registered
    expect((await api.post('/api/auth/login').send({ email, password: 'Wr0ng-password' })).status).toBe(401);

    expect((await api.post('/api/auth/verify-email').send({ token: tokenFromMail() })).status).toBe(200);
    const ok = await api.post('/api/auth/login').send({ email, password: PW });
    expect(ok.status).toBe(200);
    expect(ok.body.user.emailVerified).toBe(true);
  });

  it('a confirmation link works once and a bad one is rejected', async () => {
    const { api } = await boot();
    await api.post('/api/auth/signup').send({ name: 'Once Only', email: addr(), password: PW });
    const token = tokenFromMail();
    expect((await api.post('/api/auth/verify-email').send({ token })).status).toBe(200);
    expect((await api.post('/api/auth/verify-email').send({ token })).status).toBe(400);
    expect((await api.post('/api/auth/verify-email').send({ token: 'f'.repeat(64) })).status).toBe(400);
  });

  it('refuses throw-away mailboxes and ignores bots that fill the honeypot', async () => {
    const { api, prisma } = await boot();
    const dis = await api.post('/api/auth/signup').send({ name: 'Temp User', email: 'x@mailinator.com', password: PW });
    expect(dis.status).toBe(400);
    expect(dis.body.code).toBe('DISPOSABLE_EMAIL');
    expect((await api.post('/api/auth/signup').send({ name: 'Temp User', email: 'x@sub.yopmail.com', password: PW })).status).toBe(400);
    const bot = addr();
    expect((await api.post('/api/auth/signup').send({ name: 'Bot Bot', email: bot, password: PW, website: 'http://spam.example' })).status).toBe(201);
    expect(await prisma.user.count({ where: { email: bot } })).toBe(0);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('lets a signed-out person ask for a new link, with a cooldown and no information leak', async () => {
    const { api } = await boot();
    const email = addr();
    await api.post('/api/auth/signup').send({ name: 'Resend Me', email, password: PW });
    sendMail.mockClear();
    const unknown = await api.post('/api/auth/resend-verification-public').send({ email: addr() });
    expect(unknown.status).toBe(200);
    expect(sendMail).not.toHaveBeenCalled();
    // inside the 60s cooldown nothing is sent, but the answer is identical
    expect((await api.post('/api/auth/resend-verification-public').send({ email })).body).toEqual(unknown.body);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('never locks out admins, and is off when email sending is not configured', async () => {
    const { api, prisma } = await boot();
    const bcrypt = (await import('bcryptjs')).default;
    const adminEmail = addr();
    await prisma.user.create({ data: { name: 'Admin', email: adminEmail, passwordHash: await bcrypt.hash(PW, 4), role: 'ADMIN' } });
    expect((await api.post('/api/auth/login').send({ email: adminEmail, password: PW })).status).toBe(200);

    vi.resetModules();
    vi.unstubAllEnvs();
    vi.stubEnv('MAIL_FROM', '');
    vi.stubEnv('SMTP_HOST', '');
    vi.stubEnv('RESEND_API_KEY', '');
    const { config } = await import('../src/config.js');
    expect(config.requireVerifiedLogin).toBe(false);
    vi.stubEnv('MAIL_FROM', 'Shop <a@b.co>');
    vi.stubEnv('SMTP_HOST', 'smtp.example.com');
    vi.resetModules();
    expect((await import('../src/config.js')).config.requireVerifiedLogin).toBe(true);
  });
});

describe('unconfirmed accounts are cleaned up', () => {
  it('removes old unconfirmed accounts that never ordered, and keeps everything else', async () => {
    const { prisma } = await boot();
    const { purgeUnverifiedAccounts } = await import('../src/services/accounts.js');
    const old = new Date(Date.now() - 4 * 86400_000);
    const mk = (extra: Record<string, unknown>) => prisma.user.create({ data: { name: 'U', email: addr(), passwordHash: 'x', role: 'CUSTOMER', ...extra } });
    const stale = await mk({ createdAt: old });
    const fresh = await mk({});
    const verified = await mk({ createdAt: old, emailVerifiedAt: new Date() });
    const admin = await mk({ createdAt: old, role: 'ADMIN' });
    expect(await purgeUnverifiedAccounts()).toBeGreaterThanOrEqual(1);
    const left = new Set((await prisma.user.findMany({ where: { id: { in: [stale.id, fresh.id, verified.id, admin.id] } } })).map((u) => u.id));
    expect(left.has(stale.id)).toBe(false);
    expect([fresh.id, verified.id, admin.id].every((i) => left.has(i))).toBe(true);
  });
});

describe('spam and abuse limits', () => {
  it('limits account creation per IP', async () => {
    vi.stubEnv('SIGNUP_RATE_LIMIT', '2');
    const { api } = await boot();
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await api.post('/api/auth/signup').send({ name: 'Spam Bot', email: addr(), password: PW })).status);
    expect(codes).toEqual([201, 201, 429, 429]);
  });

  it('limits reviews and questions per IP', async () => {
    vi.stubEnv('WRITE_RATE_LIMIT', '2');
    const { api, prisma } = await boot();
    const bcrypt = (await import('bcryptjs')).default;
    const email = addr();
    await prisma.user.create({ data: { name: 'Writer', email, passwordHash: await bcrypt.hash(PW, 4), role: 'CUSTOMER', emailVerifiedAt: new Date() } });
    const login = await api.post('/api/auth/login').send({ email, password: PW });
    const cookie = login.headers['set-cookie'];
    const cat = await prisma.category.create({ data: { name: `c${Math.random()}`, slug: `c-${Math.random()}` } });
    const p = await prisma.product.create({ data: { name: 'P', slug: `p-${Math.random()}`, description: 'd', price: 100, mrp: 100, stock: 1, categoryId: cat.id } });
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await api.post(`/api/questions/product/${p.id}`).set('Cookie', cookie).send({ question: `Question number ${i} please` })).status);
    expect(codes).toEqual([201, 201, 429, 429]);
  });
});

describe('injection attempts on public inputs', () => {
  const payloads = ["' OR '1'='1", "1; DROP TABLE \"User\"; --", "' UNION SELECT passwordHash FROM \"User\" --", '{"$ne":null}'];

  it('are treated as plain text: no error, no extra rows, tables intact', async () => {
    const { api, prisma } = await boot();
    for (const p of payloads) {
      const byIds = await api.get('/api/products').query({ ids: p });
      expect(byIds.status).toBe(200);
      expect(byIds.body.total).toBe(0);
      expect((await api.get('/api/products').query({ q: p, brand: p, category: p })).status).toBe(200);
      expect((await api.get('/api/products/suggest').query({ q: p })).status).toBe(200);
      expect([400, 404]).toContain((await api.post('/api/orders/track').send({ order: p, email: addr() })).status);
      expect((await api.post('/api/orders/track').send({ order: 'ABCDEFGH', email: p })).status).toBe(400);
      expect([200, 400]).toContain((await api.post('/api/cart/quote').send({ items: [{ productId: p, quantity: 1 }] })).status); // too-long ids are rejected, short ones just match nothing
      expect((await api.post('/api/auth/login').send({ email: p, password: p })).status).toBe(400);
    }
    expect(await prisma.user.count()).toBeGreaterThanOrEqual(0); // the table still exists
  });
});
