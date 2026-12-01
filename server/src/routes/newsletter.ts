import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { config } from '../config.js';
import { hmac, safeEqual } from '../lib/crypto.js';
import { sendMail } from '../lib/mailer.js';
import { email, parse } from '../lib/validate.js';
import { contactLimiter } from '../middleware/security.js';

export const newsletterRouter = Router();

export const unsubscribeToken = (addr: string) => hmac('newsletter-unsubscribe', addr.toLowerCase());

/** Always answers the same way so the endpoint can't be used to discover who is subscribed. */
newsletterRouter.post('/', contactLimiter(), async (req, res) => {
  const b = parse(z.object({ email, website: z.string().max(200).optional() }), req.body); // `website` = honeypot
  if (!b.website) {
    const existing = await prisma.newsletterSubscriber.findUnique({ where: { email: b.email } });
    if (!existing || existing.unsubscribedAt) {
      await prisma.newsletterSubscriber.upsert({
        where: { email: b.email },
        create: { email: b.email },
        update: { unsubscribedAt: null },
      });
      const unsub = `${config.clientOrigins[0]}/api/newsletter/unsubscribe?email=${encodeURIComponent(b.email)}&token=${unsubscribeToken(b.email)}`;
      await sendMail(
        b.email,
        `You're subscribed to ${config.siteName} updates`,
        `Thanks for subscribing!\n\nAs a welcome gift use code WELCOME10 for 10% off your first order.\n\nYou can unsubscribe at any time: ${unsub}\n\n— ${config.siteName}`,
      );
    }
  }
  res.json({ ok: true });
});

/** One-click unsubscribe from the link in our emails (signed, so nobody can unsubscribe someone else). */
newsletterRouter.get('/unsubscribe', async (req, res) => {
  const q = parse(z.object({ email, token: z.string().min(10).max(100) }), req.query);
  if (safeEqual(q.token, unsubscribeToken(q.email))) {
    await prisma.newsletterSubscriber.updateMany({ where: { email: q.email }, data: { unsubscribedAt: new Date() } });
  }
  res.redirect(302, `${config.clientOrigins[0]}/unsubscribed`);
});
