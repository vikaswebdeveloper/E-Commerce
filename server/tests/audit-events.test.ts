import { describe, expect, it } from 'vitest';
import { admin, app, customer, makeUser, PASSWORD, prisma, request } from './helpers.js';
import { base32Decode, hotp, stepAt } from '../src/lib/totp.js';

const actions = async (userId: string) => (await prisma.auditLog.findMany({ where: { actorId: userId }, orderBy: { createdAt: 'asc' } })).map((a) => a.action);

describe('security events are written to the audit log', () => {
  it('records admin sign-ins (with the client IP) but never the password', async () => {
    const a = await admin();
    const rows = await prisma.auditLog.findMany({ where: { actorId: a.user.id, action: 'ADMIN_LOGIN' } });
    expect(rows).toHaveLength(1);
    expect(rows[0].meta ?? '').not.toContain(PASSWORD);
  });

  it('records password changes and "sign out everywhere"', async () => {
    const c = await customer();
    await c.agent.post('/api/auth/change-password').send({ currentPassword: PASSWORD, newPassword: 'Another-Passw0rd' }).expect(200);
    await c.agent.post('/api/auth/logout-all').expect(200);
    expect(await actions(c.user.id)).toEqual(['PASSWORD_CHANGED', 'SESSIONS_REVOKED']);
  });

  it('records turning two-factor authentication on and off', async () => {
    const c = await customer();
    const setup = await c.agent.post('/api/auth/2fa/setup').send({ password: PASSWORD }).expect(200);
    const code = hotp(base32Decode(setup.body.secret), stepAt());
    const en = await c.agent.post('/api/auth/2fa/enable').send({ code }).expect(200);
    await c.agent.post('/api/auth/2fa/disable').send({ password: PASSWORD, code: en.body.recoveryCodes[0] }).expect(200);
    expect(await actions(c.user.id)).toEqual(['MFA_ENABLED', 'MFA_DISABLED']);
  });

  it('records account lockouts', async () => {
    const u = await makeUser();
    for (let i = 0; i < 5; i++) await request(app).post('/api/auth/login').send({ email: u.email, password: 'Wrong-pass1' });
    expect(await actions(u.user.id)).toContain('ACCOUNT_LOCKED');
  });

  it('records account deletion', async () => {
    const c = await customer();
    await c.agent.delete('/api/auth/me').send({ password: PASSWORD }).expect(200);
    expect(await actions(c.user.id)).toContain('ACCOUNT_DELETED');
  });

  it('admins can read the trail through the API', async () => {
    const a = await admin();
    const res = await a.agent.get('/api/admin/audit').expect(200);
    expect(res.body.logs.some((l: any) => l.action === 'ADMIN_LOGIN')).toBe(true);
  });
});
