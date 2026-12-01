import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app, customer, loginAs, makeAddress, makeProduct, makeUser, PASSWORD, prisma, readyToCheckout, request } from './helpers.js';
import { base32Decode, hotp, stepAt } from '../src/lib/totp.js';
import { sha256 } from '../src/lib/crypto.js';

const codeAt = (secret: string, offset = 0) => hotp(base32Decode(secret), stepAt() + offset);

/** Turns on 2FA for a user through the real API and returns what a real user would hold. */
async function enable2fa(c: Awaited<ReturnType<typeof customer>>) {
  const setup = await c.agent.post('/api/auth/2fa/setup').send({ password: PASSWORD }).expect(200);
  const secret: string = setup.body.secret;
  const en = await c.agent.post('/api/auth/2fa/enable').send({ code: codeAt(secret) }).expect(200);
  return { secret, recovery: en.body.recoveryCodes as string[] };
}

describe('two-factor authentication', () => {
  it('requires the password to start setup and stores the secret encrypted', async () => {
    const c = await customer();
    expect((await c.agent.post('/api/auth/2fa/setup').send({ password: 'wrong' })).status).toBe(400);
    const res = await c.agent.post('/api/auth/2fa/setup').send({ password: PASSWORD }).expect(200);
    expect(res.body.otpauthUrl).toContain('otpauth://totp/');
    const row = await prisma.user.findUnique({ where: { id: c.user.id } });
    expect(row!.totpSecret).toBeTruthy();
    expect(row!.totpSecret).not.toContain(res.body.secret); // encrypted at rest
    expect(row!.totpEnabled).toBe(false); // not active until a code is proven
  });

  it('refuses to enable with a wrong code, and enables with the right one', async () => {
    const c = await customer();
    const { body } = await c.agent.post('/api/auth/2fa/setup').send({ password: PASSWORD }).expect(200);
    expect((await c.agent.post('/api/auth/2fa/enable').send({ code: '000000' })).status).toBe(400);
    expect((await c.agent.post('/api/auth/2fa/enable').send({ code: 'abcdef' })).status).toBe(400);
    const ok = await c.agent.post('/api/auth/2fa/enable').send({ code: codeAt(body.secret) });
    expect(ok.status).toBe(200);
    expect(ok.body.recoveryCodes).toHaveLength(8);
    const row = await prisma.user.findUnique({ where: { id: c.user.id } });
    expect(row!.totpEnabled).toBe(true);
    expect(row!.recoveryCodes).not.toContain(ok.body.recoveryCodes[0]); // only hashes are stored
  });

  describe('login with 2FA on', () => {
    beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: Date.now() }));
    afterEach(() => vi.useRealTimers());

    it('asks for a code (without issuing a session) when only the password is given', async () => {
      const c = await customer();
      await enable2fa(c);
      const res = await request(app).post('/api/auth/login').send({ email: c.email, password: PASSWORD });
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('MFA_REQUIRED');
      expect(res.headers['set-cookie']).toBeUndefined();
    });

    it('rejects a wrong code and never leaks which factor failed to an attacker without the password', async () => {
      const c = await customer();
      await enable2fa(c);
      const wrongCode = await request(app).post('/api/auth/login').send({ email: c.email, password: PASSWORD, code: '123456' });
      expect(wrongCode.status).toBe(401);
      expect(wrongCode.headers['set-cookie']).toBeUndefined();
      const wrongPw = await request(app).post('/api/auth/login').send({ email: c.email, password: 'Wrong-pass1', code: '123456' });
      expect(wrongPw.body.error).toBe('Invalid email or password'); // password is checked first
    });

    it('accepts a fresh code, and a code can never be used twice (replay)', async () => {
      const c = await customer();
      const { secret } = await enable2fa(c);
      vi.setSystemTime(Date.now() + 61_000); // move past the step used during setup
      const code = codeAt(secret);
      const first = await request(app).post('/api/auth/login').send({ email: c.email, password: PASSWORD, code });
      expect(first.status).toBe(200);
      const replay = await request(app).post('/api/auth/login').send({ email: c.email, password: PASSWORD, code });
      expect(replay.status).toBe(401);
      expect(replay.body.code).toBe('MFA_INVALID');
    });

    it('the code from setup cannot be reused to log in', async () => {
      const c = await customer();
      const { secret } = await enable2fa(c);
      const res = await request(app).post('/api/auth/login').send({ email: c.email, password: PASSWORD, code: codeAt(secret) });
      expect(res.status).toBe(401);
    });

    it('recovery codes work exactly once', async () => {
      const c = await customer();
      const { recovery } = await enable2fa(c);
      const ok = await request(app).post('/api/auth/login').send({ email: c.email, password: PASSWORD, code: recovery[0] });
      expect(ok.status).toBe(200);
      const again = await request(app).post('/api/auth/login').send({ email: c.email, password: PASSWORD, code: recovery[0] });
      expect(again.status).toBe(401);
      expect((await request(app).post('/api/auth/login').send({ email: c.email, password: PASSWORD, code: recovery[1].toUpperCase() })).status).toBe(200);
    });

    it('counts wrong codes towards the account lockout', async () => {
      const c = await customer();
      await enable2fa(c);
      for (let i = 0; i < 5; i++) await request(app).post('/api/auth/login').send({ email: c.email, password: PASSWORD, code: '000000' });
      const res = await request(app).post('/api/auth/login').send({ email: c.email, password: PASSWORD, code: '000000' });
      expect(res.status).toBe(429);
    });
  });

  it('disabling needs the password AND a valid code', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    try {
      const c = await customer();
      const { secret, recovery } = await enable2fa(c);
      expect((await c.agent.post('/api/auth/2fa/disable').send({ password: 'wrong', code: recovery[0] })).status).toBe(400);
      expect((await c.agent.post('/api/auth/2fa/disable').send({ password: PASSWORD, code: '000000' })).status).toBe(400);
      vi.setSystemTime(Date.now() + 61_000);
      expect((await c.agent.post('/api/auth/2fa/disable').send({ password: PASSWORD, code: codeAt(secret) })).status).toBe(200);
      const row = await prisma.user.findUnique({ where: { id: c.user.id } });
      expect(row).toMatchObject({ totpEnabled: false, totpSecret: null });
      expect((await request(app).post('/api/auth/login').send({ email: c.email, password: PASSWORD })).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });

  it('enabling 2FA signs out other devices', async () => {
    const u = await makeUser();
    const phone = await loginAs(u.email);
    const laptop = await loginAs(u.email);
    const setup = await laptop.post('/api/auth/2fa/setup').send({ password: PASSWORD }).expect(200);
    await laptop.post('/api/auth/2fa/enable').send({ code: codeAt(setup.body.secret) }).expect(200);
    expect((await phone.get('/api/auth/me')).status).toBe(401);
    expect((await laptop.get('/api/auth/me')).status).toBe(200);
  });
});

describe('email verification', () => {
  it('confirms the address with a valid link and rejects bad / expired / reused links', async () => {
    const c = await customer();
    expect((await c.agent.get('/api/auth/me')).body.user.emailVerified).toBe(false);
    const token = 'a'.repeat(64);
    await prisma.user.update({ where: { id: c.user.id }, data: { verifyTokenHash: sha256(token), verifyExpires: new Date(Date.now() + 60_000) } });

    expect((await request(app).post('/api/auth/verify-email').send({ token: 'b'.repeat(64) })).status).toBe(400);
    expect((await request(app).post('/api/auth/verify-email').send({ token })).status).toBe(200);
    expect((await c.agent.get('/api/auth/me')).body.user.emailVerified).toBe(true);
    expect((await request(app).post('/api/auth/verify-email').send({ token })).status).toBe(400); // single use

    const old = 'c'.repeat(64);
    await prisma.user.update({ where: { id: c.user.id }, data: { verifyTokenHash: sha256(old), verifyExpires: new Date(Date.now() - 1000) } });
    expect((await request(app).post('/api/auth/verify-email').send({ token: old })).status).toBe(400);
  });

  it('signup sends a verification token that is stored hashed', async () => {
    const res = await request(app).post('/api/auth/signup').send({ name: 'Ver Ify', email: `v${Date.now()}@test.dev`, password: PASSWORD });
    expect(res.body.user.emailVerified).toBe(false);
    const row = await prisma.user.findUnique({ where: { email: res.body.user.email } });
    expect(row!.verifyTokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row!.verifyExpires!.getTime()).toBeGreaterThan(Date.now());
  });
});

describe('sessions', () => {
  it('"sign out everywhere" invalidates all other sessions but keeps this one', async () => {
    const u = await makeUser();
    const a = await loginAs(u.email);
    const b = await loginAs(u.email);
    await a.post('/api/auth/logout-all').expect(200);
    expect((await b.get('/api/auth/me')).status).toBe(401);
    expect((await a.get('/api/auth/me')).status).toBe(200);
  });
});

describe('privacy: export and account deletion', () => {
  it('exports the user data as a file, without password hashes or 2FA secrets', async () => {
    const c = await customer();
    await makeAddress(c.user.id);
    const res = await c.agent.get('/api/auth/me/export').expect(200);
    expect(res.headers['content-disposition']).toMatch(/attachment/);
    expect(res.body.profile.email).toBe(c.email);
    expect(res.body.addresses).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|totpSecret|recoveryCodes|\$2[aby]\$/);
    expect((await request(app).get('/api/auth/me/export')).status).toBe(401);
  });

  it('requires the password to delete the account', async () => {
    const c = await customer();
    expect((await c.agent.delete('/api/auth/me').send({ password: 'wrong' })).status).toBe(400);
    expect((await c.agent.delete('/api/auth/me').send({})).status).toBe(400);
    expect((await c.agent.get('/api/auth/me')).status).toBe(200);
  });

  it('is blocked while an order is still in progress', async () => {
    const c = await customer();
    const p = await makeProduct();
    const addr = await readyToCheckout(c, [{ id: p.id, qty: 1 }]);
    await c.agent.post('/api/orders').send({ addressId: addr, paymentMethod: 'COD' }).expect(201);
    expect((await c.agent.delete('/api/auth/me').send({ password: PASSWORD })).status).toBe(409);
  });

  it('erases personal data, keeps order records anonymised, and the account can never log in again', async () => {
    const c = await customer();
    const p = await makeProduct();
    await makeAddress(c.user.id);
    await c.agent.put(`/api/reviews/product/${p.id}`).send({ rating: 5, comment: 'Nice product here' }).expect(200);
    await c.agent.post(`/api/wishlist/${p.id}`).expect(201);
    const addr = await readyToCheckout(c, [{ id: p.id, qty: 1 }]);
    const order = (await c.agent.post('/api/orders').send({ addressId: addr, paymentMethod: 'COD' }).expect(201)).body.order;
    await c.agent.post(`/api/orders/${order.id}/cancel`).expect(200); // no order left in progress

    await c.agent.delete('/api/auth/me').send({ password: PASSWORD }).expect(200);

    const row = (await prisma.user.findUnique({ where: { id: c.user.id } }))!;
    expect(row.email).toMatch(/^deleted\+.*@deleted\.invalid$/);
    expect(row.name).toBe('Deleted customer');
    expect(row.isBlocked).toBe(true);
    expect(await prisma.address.count({ where: { userId: c.user.id } })).toBe(0);
    expect(await prisma.review.count({ where: { userId: c.user.id } })).toBe(0);
    expect(await prisma.wishlistItem.count({ where: { userId: c.user.id } })).toBe(0);
    expect(await prisma.order.count({ where: { userId: c.user.id } })).toBe(1); // accounting record retained
    expect((await prisma.product.findUnique({ where: { id: p.id } }))!.ratingCount).toBe(0);
    expect((await c.agent.get('/api/auth/me')).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: c.email, password: PASSWORD })).status).toBe(401);
  });

  it('admin accounts cannot be deleted through this endpoint', async () => {
    const { admin } = await import('./helpers.js');
    const a = await admin();
    expect((await a.agent.delete('/api/auth/me').send({ password: PASSWORD })).status).toBe(403);
  });
});
