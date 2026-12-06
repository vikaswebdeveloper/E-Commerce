import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError, notFound } from '../lib/errors.js';
import { id, parse, text } from '../lib/validate.js';
import { authenticate } from '../middleware/auth.js';
import { writeLimiter } from '../middleware/security.js';

export const questionsRouter = Router();

/** "Asha Rao" -> "Asha R." : questions are public, so never show a full name. */
const shortName = (name: string) => {
  const [first, ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
};

/** Public: answered and unanswered (but not hidden) questions for one product. */
questionsRouter.get('/product/:productId', async (req, res) => {
  const productId = parse(id, req.params.productId);
  const page = parse(z.coerce.number().int().min(1).max(500).default(1), req.query.page);
  const where = { productId, isHidden: false };
  const [total, rows] = await Promise.all([
    prisma.productQuestion.count({ where }),
    prisma.productQuestion.findMany({
      where,
      orderBy: [{ answeredAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
      skip: (page - 1) * 10,
      take: 10,
      include: { user: { select: { name: true } } },
    }),
  ]);
  res.json({
    total,
    pages: Math.max(1, Math.ceil(total / 10)),
    questions: rows.map((q) => ({ id: q.id, question: q.question, answer: q.answer, answeredAt: q.answeredAt, createdAt: q.createdAt, askedBy: shortName(q.user.name) })),
  });
});

const DAILY_LIMIT = 5;

/** Signed-in customers can ask a question (max 5 per 24h). The text is stripped of any markup. */
questionsRouter.post('/product/:productId', authenticate, writeLimiter(), async (req, res) => {
  const productId = parse(id, req.params.productId);
  const b = parse(z.object({ question: text(300, 10) }), req.body);
  if (!(await prisma.product.findFirst({ where: { id: productId, isActive: true }, select: { id: true } }))) throw notFound('Product not found');
  const recent = await prisma.productQuestion.count({ where: { userId: req.user!.id, createdAt: { gte: new Date(Date.now() - 24 * 3600_000) } } });
  if (recent >= DAILY_LIMIT) throw new AppError(429, 'You have asked a lot of questions today. Please try again tomorrow.');
  const q = await prisma.productQuestion.create({ data: { productId, userId: req.user!.id, question: b.question } });
  res.status(201).json({ question: { id: q.id, question: q.question, answer: null, answeredAt: null, createdAt: q.createdAt, askedBy: shortName(req.user!.name) } });
});
