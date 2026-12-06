import type { Prisma } from '@prisma/client';
import { MAX_ORDER_VALUE } from '../config.js';
import { AppError, conflict } from '../lib/errors.js';
import { parseImages } from '../lib/validate.js';
import { computeDiscount, computeShipping } from './pricing.js';

export type OrderLine = { productId: string; variantId: string | null; quantity: number };
export type Ship = { fullName: string; phone: string; line1: string; line2?: string | null; city: string; state: string; pincode: string };

/**
 * Creates an order inside an existing transaction (shared by member and guest checkout).
 * Prices come from the database; stock is reserved with conditional updates, so it can never oversell
 * even under concurrent checkouts; the coupon limit is enforced atomically.
 */
export async function createOrder(
  tx: Prisma.TransactionClient,
  o: { userId: string | null; guestEmail: string | null; lines: OrderLine[]; address: Ship; paymentMethod: 'RAZORPAY' | 'COD'; couponCode?: string },
) {
  if (o.lines.length === 0) throw new AppError(400, 'Your cart is empty');
  const priced: { productId: string; variantId: string | null; variantLabel: string | null; name: string; image: string | null; price: number; quantity: number }[] = [];
  let subtotal = 0;

  for (const l of o.lines) {
    const p = await tx.product.findUnique({ where: { id: l.productId }, include: { variants: true } });
    if (!p || !p.isActive) throw conflict('An item in your cart is no longer available');
    const v = l.variantId ? p.variants.find((x) => x.id === l.variantId && x.isActive) : null;
    if (l.variantId && !v) throw conflict(`An option of "${p.name}" is no longer available`);
    if (!l.variantId && p.variants.some((x) => x.isActive)) throw new AppError(400, `Please choose an option for "${p.name}"`);

    if (v) {
      const r = await tx.productVariant.updateMany({ where: { id: v.id, isActive: true, stock: { gte: l.quantity } }, data: { stock: { decrement: l.quantity } } });
      if (r.count !== 1) throw conflict(`Not enough stock for "${p.name}" (${v.label})`);
    }
    const r = await tx.product.updateMany({ where: { id: p.id, isActive: true, stock: { gte: l.quantity } }, data: { stock: { decrement: l.quantity } } });
    if (r.count !== 1) throw conflict(`Not enough stock for "${p.name}"`);

    const price = v?.price ?? p.price;
    subtotal += price * l.quantity;
    // Keeps every money column well inside Postgres INT4 and under Razorpay's per-order ceiling.
    if (subtotal > MAX_ORDER_VALUE) throw new AppError(400, 'Order value exceeds ₹5,00,000. Please split it into smaller orders.');
    priced.push({ productId: p.id, variantId: v?.id ?? null, variantLabel: v?.label ?? null, name: p.name, image: parseImages(p.images)[0] ?? null, price, quantity: l.quantity });
  }

  let discount = 0;
  let couponCode: string | null = null;
  if (o.couponCode) {
    const coupon = await tx.coupon.findUnique({ where: { code: o.couponCode } });
    discount = computeDiscount(coupon, subtotal);
    const used = await tx.coupon.updateMany({
      where: coupon!.usageLimit === null ? { id: coupon!.id } : { id: coupon!.id, usedCount: { lt: coupon!.usageLimit } },
      data: { usedCount: { increment: 1 } },
    });
    if (used.count !== 1) throw new AppError(400, 'Coupon usage limit reached');
    couponCode = coupon!.code;
  }
  const shipping = computeShipping(subtotal - discount);
  const total = subtotal - discount + shipping;
  const cod = o.paymentMethod === 'COD';

  const created = await tx.order.create({
    data: {
      userId: o.userId,
      guestEmail: o.guestEmail,
      status: cod ? 'PROCESSING' : 'PENDING_PAYMENT',
      paymentMethod: o.paymentMethod,
      paymentStatus: 'PENDING',
      subtotal,
      discount,
      shipping,
      total,
      couponCode,
      shippingAddress: JSON.stringify({
        fullName: o.address.fullName, phone: o.address.phone, line1: o.address.line1, line2: o.address.line2 ?? null,
        city: o.address.city, state: o.address.state, pincode: o.address.pincode,
      }),
      items: { create: priced },
    },
    include: { items: true },
  });
  if (cod) {
    for (const l of o.lines) await tx.product.update({ where: { id: l.productId }, data: { soldCount: { increment: l.quantity } } });
  }
  return created;
}
