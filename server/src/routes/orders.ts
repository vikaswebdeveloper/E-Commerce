import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { AppError, conflict, forbidden, notFound } from '../lib/errors.js';
import { email, id, parse, text } from '../lib/validate.js';
import { addressSchema } from './account.js';
import { createOrder } from '../services/checkout.js';
import { authLimiter, guestLimiter } from '../middleware/security.js';
import { cancelOrder, expireStaleOrdersThrottled, serializeOrder } from '../services/orders.js';
import { createGatewayOrder, publicKeyId } from '../services/razorpay.js';
import { sendMail } from '../lib/mailer.js';
import { config, TX_OPTS } from '../config.js';

export const ordersRouter = Router();

/** Starts the Razorpay payment (or the COD confirmation email) for a freshly created order. Shared by member and guest checkout. */
async function startPayment(order: { id: string; total: number; paymentMethod: string }, to: string) {
  if (order.paymentMethod === 'RAZORPAY') {
    try {
      const g = await createGatewayOrder(order.total, order.id);
      await prisma.order.update({ where: { id: order.id }, data: { razorpayOrderId: g.id } });
      return { keyId: publicKeyId(), razorpayOrderId: g.id, amount: order.total, currency: 'INR' };
    } catch {
      await cancelOrder(order.id).catch(() => undefined);
      throw new AppError(502, 'Payment gateway unavailable, please try again');
    }
  }
  await sendMail(
    to,
    `Order #${order.id.slice(-8).toUpperCase()} confirmed`,
    `Thanks for your order!

Order #${order.id.slice(-8).toUpperCase()}
Total: ₹${order.total / 100} (Cash on delivery)

We'll let you know when it ships.

— ${config.siteName}`,
  );
  return null;
}

/* ---- Guest checkout: no account needed. Everything below is public, so it is rate limited and re-validated server-side. ---- */
const GUEST_COD_MAX = 500_000; // paise: bigger cash-on-delivery orders need an account or online payment

const guestSchema = z.object({
  email,
  address: addressSchema.omit({ isDefault: true }),
  items: z.array(z.object({ productId: id, variantId: id.nullable().optional(), quantity: z.number().int().min(1).max(20) })).min(1).max(20),
  paymentMethod: z.enum(['RAZORPAY', 'COD']),
  couponCode: z.string().trim().toUpperCase().max(30).optional(),
});

ordersRouter.post('/guest', guestLimiter(), async (req, res) => {
  const b = parse(guestSchema, req.body);
  await expireStaleOrdersThrottled(config.pendingOrderTtlMinutes);
  const order = await prisma.$transaction(async (tx) => {
    const created = await createOrder(tx, {
      userId: null,
      guestEmail: b.email,
      lines: b.items.map((i) => ({ productId: i.productId, variantId: i.variantId ?? null, quantity: i.quantity })),
      address: b.address,
      paymentMethod: b.paymentMethod,
      couponCode: b.couponCode,
    });
    if (created.paymentMethod === 'COD' && created.total > GUEST_COD_MAX) {
      throw new AppError(400, 'Cash on delivery for guests is limited to ₹5,000. Please pay online or create an account.');
    }
    return created;
  }, TX_OPTS);
  const payment = await startPayment(order, b.email);
  res.status(201).json({ order: serializeOrder(order), payment });
});

/** Order tracking for guests (and members who are signed out): order number + the email used at checkout. */
ordersRouter.post('/track', authLimiter(), async (req, res) => {
  const b = parse(z.object({ order: z.string().trim().toLowerCase().regex(/^#?[a-z0-9]{8}$/, 'Enter the 8-character order number').transform((x) => x.replace('#', '')), email }), req.body);
  const o = await prisma.order.findFirst({
    where: { id: { endsWith: b.order }, OR: [{ guestEmail: b.email }, { user: { email: b.email } }] },
    include: { items: true },
  });
  // Same answer whether the number or the email was wrong, so neither can be probed.
  if (!o) throw notFound('We could not find an order with those details');
  res.json({ order: serializeOrder(o) });
});

ordersRouter.use(authenticate);

const checkoutSchema = z.object({
  addressId: id,
  paymentMethod: z.enum(['RAZORPAY', 'COD']),
  couponCode: z.string().trim().toUpperCase().max(30).optional(),
});

/**
 * Checkout. All money values are computed server-side from the DB; the client only
 * supplies *which* address / payment method / coupon. Stock is reserved atomically.
 */
ordersRouter.post('/', async (req, res) => {
  const b = parse(checkoutSchema, req.body);
  const userId = req.user!.id;
  if (config.requireVerifiedEmail && !req.user!.emailVerified) {
    throw new AppError(403, 'Please confirm your email address before placing an order', 'EMAIL_NOT_VERIFIED');
  }
  // Serverless hosts have no timers: free stock held by abandoned unpaid orders here (at most every 5 min).
  await expireStaleOrdersThrottled(config.pendingOrderTtlMinutes);

  const address = await prisma.address.findFirst({ where: { id: b.addressId, userId } });
  if (!address) throw new AppError(400, 'Select a valid delivery address');

  const cart = await prisma.cartItem.findMany({ where: { userId } });
  if (cart.length === 0) throw new AppError(400, 'Your cart is empty');

  const order = await prisma.$transaction(async (tx) => {
    const created = await createOrder(tx, {
      userId,
      guestEmail: null,
      lines: cart.map((c) => ({ productId: c.productId, variantId: c.variantId, quantity: c.quantity })),
      address,
      paymentMethod: b.paymentMethod,
      couponCode: b.couponCode,
    });
    await tx.cartItem.deleteMany({ where: { userId } });
    return created;
  }, TX_OPTS);

  const payment = await startPayment(order, req.user!.email);
  res.status(201).json({ order: serializeOrder(order), payment });
});

ordersRouter.get('/', async (req, res) => {
  const orders = await prisma.order.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
    include: { items: true, returnRequest: true },
    take: 100,
  });
  res.json({ orders: orders.map(serializeOrder) });
});

ordersRouter.get('/:id', async (req, res) => {
  const o = await prisma.order.findUnique({ where: { id: String(req.params.id) }, include: { items: true, returnRequest: true } });
  // Same 404 for "doesn't exist" and "not yours" so IDs can't be probed.
  if (!o || (o.userId !== req.user!.id && req.user!.role !== 'ADMIN')) throw notFound('Order not found');
  res.json({ order: serializeOrder(o) });
});

/** Re-initiate payment for an unpaid order (e.g. user closed the Razorpay modal). */
ordersRouter.post('/:id/pay', async (req, res) => {
  const o = await prisma.order.findFirst({ where: { id: String(req.params.id), userId: req.user!.id } });
  if (!o) throw notFound('Order not found');
  if (o.paymentMethod !== 'RAZORPAY' || o.status !== 'PENDING_PAYMENT' || !o.razorpayOrderId) throw conflict('Order is not awaiting payment');
  res.json({ payment: { keyId: publicKeyId(), razorpayOrderId: o.razorpayOrderId, amount: o.total, currency: 'INR' } });
});

ordersRouter.post('/:id/cancel', async (req, res) => {
  const o = await prisma.order.findUnique({ where: { id: String(req.params.id) } });
  if (!o || o.userId !== req.user!.id) throw notFound('Order not found');
  if (o.status === 'SHIPPED' || o.status === 'DELIVERED') throw forbidden('Shipped orders cannot be cancelled');
  const updated = await cancelOrder(o.id);
  res.json({ order: serializeOrder(updated) });
});

const RETURN_REASONS = ['DEFECTIVE', 'WRONG_ITEM', 'NOT_AS_DESCRIBED', 'NO_LONGER_NEEDED', 'OTHER'] as const;

/** Ask to return a delivered order within the return window. One request per order. */
ordersRouter.post('/:id/return', async (req, res) => {
  const b = parse(z.object({ reason: z.enum(RETURN_REASONS), details: text(1000).optional() }), req.body);
  const o = await prisma.order.findUnique({ where: { id: String(req.params.id) }, include: { returnRequest: true } });
  if (!o || o.userId !== req.user!.id) throw notFound('Order not found');
  if (o.status !== 'DELIVERED') throw conflict('Only delivered orders can be returned');
  const deliveredAt = o.deliveredAt ?? o.updatedAt;
  if (Date.now() - deliveredAt.getTime() > config.returnWindowDays * 86400_000) {
    throw new AppError(409, `The ${config.returnWindowDays}-day return window for this order has closed`);
  }
  if (o.returnRequest) throw conflict('A return has already been requested for this order');
  const created = await prisma.returnRequest.create({
    data: { orderId: o.id, userId: req.user!.id, reason: b.reason, details: b.details ?? null },
  });
  if (config.mail.supportEmail) {
    await sendMail(
      config.mail.supportEmail,
      `Return requested: order #${o.id.slice(-8).toUpperCase()}`,
      `Customer ${req.user!.email} requested a return.\nReason: ${b.reason}\n${b.details ?? ''}`,
    );
  }
  res.status(201).json({ returnRequest: created });
});
