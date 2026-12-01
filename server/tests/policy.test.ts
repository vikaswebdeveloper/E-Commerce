import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

/** Boots a fresh app with some env switched on, plus helpers that build users without the shared test app. */
async function boot(env: Record<string, string>) {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const { createApp } = await import('../src/app.js');
  const { prisma } = await import('../src/db.js');
  const { signToken } = await import('../src/middleware/auth.js');
  const request = (await import('supertest')).default;
  const api = request(createApp());
  const user = async (role: 'CUSTOMER' | 'ADMIN', extra: Record<string, unknown> = {}) => {
    const u = await prisma.user.create({ data: { name: 'Policy User', email: `pol-${Math.random().toString(36).slice(2)}@test.dev`, passwordHash: 'x', role, ...extra } });
    return { u, cookie: `token=${signToken(u.id, u.tokenVersion)}` };
  };
  return { api, prisma, user };
}

describe('REQUIRE_VERIFIED_EMAIL', () => {
  async function checkoutAs(verified: boolean, env: Record<string, string>) {
    const { api, prisma, user } = await boot(env);
    const { u, cookie } = await user('CUSTOMER', verified ? { emailVerifiedAt: new Date() } : {});
    const cat = await prisma.category.create({ data: { name: `Pol ${Math.random()}`, slug: `pol-${Math.random()}` } });
    const p = await prisma.product.create({ data: { name: 'P', slug: `p-${Math.random()}`, description: 'd', price: 10000, mrp: 10000, stock: 5, categoryId: cat.id } });
    const addr = await prisma.address.create({ data: { userId: u.id, fullName: 'A B', phone: '9876543210', line1: '1 Road', city: 'Pune', state: 'MH', pincode: '411001' } });
    await prisma.cartItem.create({ data: { userId: u.id, productId: p.id, quantity: 1 } });
    return api.post('/api/orders').set('Cookie', cookie).send({ addressId: addr.id, paymentMethod: 'COD' });
  }

  it('blocks unverified customers from ordering when enabled', async () => {
    const res = await checkoutAs(false, { REQUIRE_VERIFIED_EMAIL: '1' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('EMAIL_NOT_VERIFIED');
  });
  it('lets verified customers order', async () => {
    expect((await checkoutAs(true, { REQUIRE_VERIFIED_EMAIL: '1' })).status).toBe(201);
  });
  it('is off by default (no friction for demos)', async () => {
    expect((await checkoutAs(false, {})).status).toBe(201);
  });
});

describe('REQUIRE_ADMIN_2FA', () => {
  it('blocks admins without 2FA from the admin API, but not once they have it', async () => {
    const { api, user } = await boot({ REQUIRE_ADMIN_2FA: '1' });
    const noMfa = await user('ADMIN');
    const blocked = await api.get('/api/admin/stats').set('Cookie', noMfa.cookie);
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('MFA_SETUP_REQUIRED');

    const withMfa = await user('ADMIN', { totpEnabled: true });
    expect((await api.get('/api/admin/stats').set('Cookie', withMfa.cookie)).status).toBe(200);
  });

  it('does not interfere when the switch is off', async () => {
    const { api, user } = await boot({});
    const a = await user('ADMIN');
    expect((await api.get('/api/admin/stats').set('Cookie', a.cookie)).status).toBe(200);
  });
});
