import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import type { User } from '@prisma/client';
import { prisma } from '../db.js';
import { config } from '../config.js';
import { authenticate, COOKIE, setAuthCookie, signToken } from '../middleware/auth.js';
import { authLimiter, signupLimiter } from '../middleware/security.js';
import { isDisposableEmail } from '../lib/disposable.js';
import { AppError, conflict } from '../lib/errors.js';
import { email, parse, password, text } from '../lib/validate.js';
import { sendMail } from '../lib/mailer.js';
import { audit } from '../lib/audit.js';
import { decrypt, encrypt, sha256 } from '../lib/crypto.js';
import { generateRecoveryCodes, generateSecret, normalizeRecovery, otpauthUrl, verifyTotp } from '../lib/totp.js';
import { recomputeRating } from './account.js';

export const authRouter = Router();
// Brute-force limiter for credential endpoints only. It must NOT cover /me or /logout: the SPA calls
// /me on every page load, and counting those would lock real users out after ~30 page views.
const credentialLimiter = authLimiter();
const signupIpLimiter = signupLimiter();
const RESEND_COOLDOWN_MS = 60_000;

const publicUser = (u: User) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  createdAt: u.createdAt,
  emailVerified: !!u.emailVerifiedAt,
  totpEnabled: u.totpEnabled,
});

// A real hash to compare against when the email does not exist (equalises timing).
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', config.bcryptRounds);
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
const hashToken = sha256;
const appUrl = () => config.clientOrigins[0];

/* ---------------------------- helpers ---------------------------- */

async function registerFailure(user: User) {
  const fails = user.failedLogins + 1;
  if (fails >= MAX_FAILS) await audit(user.id, 'ACCOUNT_LOCKED', 'User', user.id, { minutes: LOCK_MINUTES });
  await prisma.user.update({
    where: { id: user.id },
    data: fails >= MAX_FAILS
      ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) }
      : { failedLogins: fails },
  });
}

/** Accepts a 6-digit authenticator code OR a one-time recovery code. Codes can never be replayed. */
async function verifySecondFactor(user: User, code: string): Promise<boolean> {
  if (!user.totpEnabled || !user.totpSecret) return false;
  const step = verifyTotp(decrypt(user.totpSecret), code.trim(), user.totpLastStep);
  if (step !== null) {
    // Conditional update: two concurrent requests with the same code cannot both succeed.
    const r = await prisma.user.updateMany({ where: { id: user.id, totpLastStep: { lt: step } }, data: { totpLastStep: step } });
    return r.count === 1;
  }
  const hashes: string[] = JSON.parse(user.recoveryCodes || '[]');
  const idx = hashes.indexOf(sha256(normalizeRecovery(code)));
  if (idx < 0) return false;
  hashes.splice(idx, 1);
  await prisma.user.update({ where: { id: user.id }, data: { recoveryCodes: JSON.stringify(hashes) } });
  return true;
}

async function issueVerification(user: User) {
  const token = crypto.randomBytes(32).toString('hex');
  await prisma.user.update({
    where: { id: user.id },
    data: { verifyTokenHash: hashToken(token), verifyExpires: new Date(Date.now() + 24 * 3600_000), verifySentAt: new Date() },
  });
  await sendMail(
    user.email,
    'Confirm your email address',
    `Hi ${user.name},\n\nWelcome to ${config.siteName}! Please confirm your email address (link valid for 24 hours):\n${appUrl()}/verify-email?token=${token}\n\nIf you did not create this account, you can ignore this email.\n\n— ${config.siteName}`,
  );
}

async function requirePasswordAndCode(userId: string, pw: string, code?: string) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await bcrypt.compare(pw, u.passwordHash))) throw new AppError(400, 'Password is incorrect');
  if (u.totpEnabled && (!code || !(await verifySecondFactor(u, code)))) throw new AppError(400, 'Two-factor code is incorrect');
  return u;
}

/* ----------------------------- signup / login ----------------------------- */

authRouter.post('/signup', signupIpLimiter, credentialLimiter, async (req, res) => {
  // Strict schema: `role` etc. are ignored, so privilege escalation via mass assignment is impossible.
  const body = parse(z.object({ name: text(80, 2), email, password, website: z.string().max(200).optional() }), req.body);
  // Honeypot: bots fill every field. Pretend success so they learn nothing.
  if (body.website) return res.status(201).json({ pendingVerification: true, email: body.email });
  if (isDisposableEmail(body.email)) throw new AppError(400, 'Please use a permanent email address: throw-away mailboxes are not accepted', 'DISPOSABLE_EMAIL');
  if (await prisma.user.findUnique({ where: { email: body.email } })) throw conflict('An account with this email already exists');
  const user = await prisma.user.create({
    data: { name: body.name, email: body.email, passwordHash: await bcrypt.hash(body.password, config.bcryptRounds), role: 'CUSTOMER' },
  });
  // Awaited: serverless hosts may freeze the function right after the response is sent.
  await issueVerification(user);
  if (config.requireVerifiedLogin) {
    // No session yet: the account only works once the emailed link has been opened.
    return res.status(201).json({ pendingVerification: true, email: user.email });
  }
  setAuthCookie(res, signToken(user.id, user.tokenVersion));
  res.status(201).json({ user: publicUser(user) });
});

authRouter.post('/login', credentialLimiter, async (req, res) => {
  const body = parse(z.object({ email, password: z.string().min(1).max(200), code: z.string().min(6).max(16).optional() }), req.body);
  const user = await prisma.user.findUnique({ where: { email: body.email } });
  const generic = new AppError(401, 'Invalid email or password');

  if (!user) {
    await bcrypt.compare(body.password, DUMMY_HASH);
    throw generic;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) throw new AppError(429, 'Account temporarily locked. Try again later.');

  if (!(await bcrypt.compare(body.password, user.passwordHash))) {
    await registerFailure(user);
    throw generic;
  }
  if (user.isBlocked) throw new AppError(403, 'This account has been suspended');
  // Only said after the password was right, so it cannot be used to find out which emails are registered.
  if (config.requireVerifiedLogin && !user.emailVerifiedAt && user.role !== 'ADMIN') {
    throw new AppError(403, 'Please confirm your email address first. We sent you a link when you signed up.', 'EMAIL_NOT_VERIFIED');
  }

  if (user.totpEnabled) {
    // Password was right but no code yet: ask for it WITHOUT counting a failure or issuing a session.
    if (!body.code) throw new AppError(401, 'Enter the 6-digit code from your authenticator app', 'MFA_REQUIRED');
    if (!(await verifySecondFactor(user, body.code))) {
      await registerFailure(user);
      throw new AppError(401, 'That code is not valid or was already used', 'MFA_INVALID');
    }
  }

  if (user.failedLogins || user.lockedUntil) {
    await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  }
  setAuthCookie(res, signToken(user.id, user.tokenVersion));
  if (user.role === 'ADMIN') await audit(user.id, 'ADMIN_LOGIN', 'User', user.id, { ip: req.ip });
  res.json({ user: publicUser(user) });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});

/** "Sign out everywhere": invalidates every session on every device (this one stays signed in). */
authRouter.post('/logout-all', authenticate, async (req, res) => {
  const u = await prisma.user.update({ where: { id: req.user!.id }, data: { tokenVersion: { increment: 1 } } });
  setAuthCookie(res, signToken(u.id, u.tokenVersion));
  await audit(u.id, 'SESSIONS_REVOKED', 'User', u.id);
  res.json({ ok: true });
});

authRouter.get('/me', authenticate, async (req, res) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  res.json({ user: publicUser(u) });
});

authRouter.patch('/me', authenticate, async (req, res) => {
  const body = parse(z.object({ name: text(80, 2) }), req.body);
  const u = await prisma.user.update({ where: { id: req.user!.id }, data: { name: body.name } });
  res.json({ user: publicUser(u) });
});

authRouter.post('/change-password', credentialLimiter, authenticate, async (req, res) => {
  const body = parse(z.object({ currentPassword: z.string().min(1).max(200), newPassword: password }), req.body);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!(await bcrypt.compare(body.currentPassword, u.passwordHash))) throw new AppError(400, 'Current password is incorrect');
  const updated = await prisma.user.update({
    where: { id: u.id },
    data: { passwordHash: await bcrypt.hash(body.newPassword, config.bcryptRounds), tokenVersion: { increment: 1 } },
  });
  // Invalidate all other sessions, keep this one signed in.
  setAuthCookie(res, signToken(updated.id, updated.tokenVersion));
  await audit(u.id, 'PASSWORD_CHANGED', 'User', u.id);
  res.json({ ok: true });
});

/* ----------------------------- password reset ----------------------------- */

authRouter.post('/forgot-password', credentialLimiter, async (req, res) => {
  const body = parse(z.object({ email }), req.body);
  const started = Date.now();
  const user = await prisma.user.findUnique({ where: { email: body.email } });
  if (user && !user.isBlocked) {
    const token = crypto.randomBytes(32).toString('hex');
    await prisma.user.update({
      where: { id: user.id },
      data: { resetTokenHash: hashToken(token), resetExpires: new Date(Date.now() + 60 * 60_000) },
    });
    await sendMail(
      user.email,
      `Reset your ${config.siteName} password`,
      `Hi ${user.name},\n\nUse this link to choose a new password (valid for 1 hour):\n${appUrl()}/reset-password?token=${token}\n\nIf you did not ask for this, you can ignore this email; your password stays the same.\n\n— ${config.siteName}`,
    );
  }
  // Same response AND similar timing whether or not the account exists (no user enumeration):
  // sending mail takes noticeable time, so pad every response to a fixed minimum.
  const MIN_MS = config.isTest ? 0 : 800;
  const wait = MIN_MS - (Date.now() - started);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  res.json({ ok: true, message: 'If that email exists, a reset link has been sent.' });
});

authRouter.post('/reset-password', credentialLimiter, async (req, res) => {
  const body = parse(z.object({ token: z.string().min(10).max(200), password }), req.body);
  const user = await prisma.user.findFirst({
    where: { resetTokenHash: hashToken(body.token), resetExpires: { gt: new Date() } },
  });
  if (!user) throw new AppError(400, 'Reset link is invalid or has expired');
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await bcrypt.hash(body.password, config.bcryptRounds),
      resetTokenHash: null,
      resetExpires: null,
      failedLogins: 0,
      lockedUntil: null,
      tokenVersion: { increment: 1 },
      // Having received the reset email proves control of the address.
      emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
    },
  });
  await audit(user.id, 'PASSWORD_RESET', 'User', user.id);
  res.json({ ok: true });
});

/* ----------------------------- email verification ----------------------------- */

authRouter.post('/verify-email', credentialLimiter, async (req, res) => {
  const { token } = parse(z.object({ token: z.string().min(10).max(200) }), req.body);
  const user = await prisma.user.findFirst({ where: { verifyTokenHash: hashToken(token), verifyExpires: { gt: new Date() } } });
  if (!user) throw new AppError(400, 'This confirmation link is invalid or has expired');
  await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date(), verifyTokenHash: null, verifyExpires: null } });
  res.json({ ok: true });
});

/** Signed-out version for people who cannot sign in yet. Always answers the same, and has a per-address cooldown. */
authRouter.post('/resend-verification-public', credentialLimiter, async (req, res) => {
  const { email: addr } = parse(z.object({ email }), req.body);
  const user = await prisma.user.findUnique({ where: { email: addr } });
  if (user && !user.emailVerifiedAt && (!user.verifySentAt || Date.now() - user.verifySentAt.getTime() > RESEND_COOLDOWN_MS)) await issueVerification(user);
  res.json({ ok: true });
});

authRouter.post('/resend-verification', credentialLimiter, authenticate, async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!user.emailVerifiedAt) await issueVerification(user);
  res.json({ ok: true });
});

/* ----------------------------- two-factor authentication ----------------------------- */

/** Step 1: create a secret (stored encrypted, not active yet). Requires the current password. */
authRouter.post('/2fa/setup', credentialLimiter, authenticate, async (req, res) => {
  const { password: pw } = parse(z.object({ password: z.string().min(1).max(200) }), req.body);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!(await bcrypt.compare(pw, u.passwordHash))) throw new AppError(400, 'Password is incorrect');
  if (u.totpEnabled) throw conflict('Two-factor authentication is already enabled');
  const secret = generateSecret();
  await prisma.user.update({ where: { id: u.id }, data: { totpSecret: encrypt(secret) } });
  res.json({ secret, otpauthUrl: otpauthUrl(secret, u.email, config.siteName) });
});

/** Step 2: prove the app works by entering a code. Returns one-time recovery codes (shown only once). */
authRouter.post('/2fa/enable', credentialLimiter, authenticate, async (req, res) => {
  const { code } = parse(z.object({ code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code') }), req.body);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (u.totpEnabled) throw conflict('Two-factor authentication is already enabled');
  if (!u.totpSecret) throw new AppError(400, 'Start the setup first');
  const step = verifyTotp(decrypt(u.totpSecret), code, 0);
  if (step === null) throw new AppError(400, 'That code is not correct. Check the time on your phone and try again.');
  const recovery = generateRecoveryCodes();
  const updated = await prisma.user.update({
    where: { id: u.id },
    data: {
      totpEnabled: true,
      totpLastStep: step,
      recoveryCodes: JSON.stringify(recovery.map((c) => sha256(normalizeRecovery(c)))),
      tokenVersion: { increment: 1 }, // sign out any other device
    },
  });
  setAuthCookie(res, signToken(updated.id, updated.tokenVersion));
  await audit(u.id, 'MFA_ENABLED', 'User', u.id);
  res.json({ ok: true, recoveryCodes: recovery });
});

authRouter.post('/2fa/disable', credentialLimiter, authenticate, async (req, res) => {
  const b = parse(z.object({ password: z.string().min(1).max(200), code: z.string().min(6).max(16) }), req.body);
  const u = await requirePasswordAndCode(req.user!.id, b.password, b.code);
  if (!u.totpEnabled) throw new AppError(400, 'Two-factor authentication is not enabled');
  await prisma.user.update({ where: { id: u.id }, data: { totpEnabled: false, totpSecret: null, totpLastStep: 0, recoveryCodes: '[]' } });
  await audit(u.id, 'MFA_DISABLED', 'User', u.id);
  res.json({ ok: true });
});

/* ----------------------------- privacy: export + delete ----------------------------- */

/** Everything we hold about the signed-in user, as a downloadable JSON file. */
authRouter.get('/me/export', authenticate, async (req, res) => {
  const id = req.user!.id;
  const [user, addresses, orders, reviews, wishlist] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id } }),
    prisma.address.findMany({ where: { userId: id } }),
    prisma.order.findMany({ where: { userId: id }, include: { items: true, returnRequest: true } }),
    prisma.review.findMany({ where: { userId: id } }),
    prisma.wishlistItem.findMany({ where: { userId: id }, include: { product: { select: { name: true, slug: true } } } }),
  ]);
  res.setHeader('Content-Disposition', 'attachment; filename="my-shop-data.json"');
  res.json({
    exportedAt: new Date().toISOString(),
    profile: publicUser(user),
    addresses,
    orders: orders.map((o) => ({ ...o, shippingAddress: JSON.parse(o.shippingAddress) })),
    reviews,
    wishlist: wishlist.map((w) => w.product),
  });
});

/**
 * Delete account. Personal data is erased; order records are kept (anonymised account) because
 * accounting / tax rules require them. Blocked while an order is still in progress.
 */
authRouter.delete('/me', credentialLimiter, authenticate, async (req, res) => {
  const b = parse(z.object({ password: z.string().min(1).max(200), code: z.string().min(6).max(16).optional() }), req.body);
  if (req.user!.role === 'ADMIN') throw new AppError(403, 'Admin accounts cannot be deleted here');
  const u = await requirePasswordAndCode(req.user!.id, b.password, b.code);

  const open = await prisma.order.count({ where: { userId: u.id, status: { in: ['PENDING_PAYMENT', 'PAID', 'PROCESSING', 'SHIPPED'] } } });
  if (open > 0) throw conflict('You have orders in progress. Wait until they are delivered or cancel them first.');

  const reviewed = (await prisma.review.findMany({ where: { userId: u.id }, select: { productId: true } })).map((r) => r.productId);
  await prisma.$transaction([
    prisma.address.deleteMany({ where: { userId: u.id } }),
    prisma.cartItem.deleteMany({ where: { userId: u.id } }),
    prisma.wishlistItem.deleteMany({ where: { userId: u.id } }),
    prisma.review.deleteMany({ where: { userId: u.id } }),
    prisma.user.update({
      where: { id: u.id },
      data: {
        name: 'Deleted customer',
        email: `deleted+${u.id}@deleted.invalid`,
        passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), config.bcryptRounds),
        isBlocked: true,
        tokenVersion: { increment: 1 },
        resetTokenHash: null,
        resetExpires: null,
        verifyTokenHash: null,
        verifyExpires: null,
        totpEnabled: false,
        totpSecret: null,
        recoveryCodes: '[]',
      },
    }),
  ]);
  for (const pid of reviewed) await recomputeRating(pid);
  await prisma.newsletterSubscriber.deleteMany({ where: { email: u.email } });
  await audit(u.id, 'ACCOUNT_DELETED', 'User', u.id);
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});
