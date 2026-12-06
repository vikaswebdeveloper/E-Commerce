import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { MAX_ORDER_VALUE } from '../config.js';
import { AppError } from '../lib/errors.js';
import { text } from '../lib/validate.js';

export const optionSchema = z.object({ name: text(30), values: z.array(text(30)).min(1).max(20) });
export const variantInput = z.object({
  id: z.string().max(40).optional(),
  attrs: z.record(z.string().max(30), z.string().max(30)),
  price: z.number().int().min(1).max(MAX_ORDER_VALUE),
  mrp: z.number().int().min(1).max(MAX_ORDER_VALUE),
  stock: z.number().int().min(0).max(1_000_000),
  isActive: z.boolean().default(true),
});
export type Option = z.infer<typeof optionSchema>;
export type VariantInput = z.infer<typeof variantInput>;

const discountOf = (price: number, mrp: number) => (mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0);

/** Checks the variants against the options (every option chosen once, from the allowed values, no duplicates) and returns their labels. */
export function validateVariants(options: Option[], variants: VariantInput[]): string[] {
  if (options.length === 0) return [];
  if (new Set(options.map((o) => o.name.toLowerCase())).size !== options.length) throw new AppError(400, 'Option names must be unique');
  if (variants.length === 0) throw new AppError(400, 'Add at least one variant for the options you defined');
  const labels = variants.map((v) => {
    if (v.mrp < v.price) throw new AppError(400, 'A variant has an MRP lower than its price');
    const parts = options.map((o) => {
      const val = v.attrs[o.name];
      if (!val || !o.values.includes(val)) throw new AppError(400, `Variant is missing a valid "${o.name}"`);
      return val;
    });
    return parts.join(' / ');
  });
  if (new Set(labels).size !== labels.length) throw new AppError(400, 'Two variants have the same combination of options');
  return labels;
}

/** Replaces a product's variants and re-derives its lowest price / total stock, so listings and sorting keep working unchanged. */
export async function saveVariants(tx: Prisma.TransactionClient, productId: string, options: Option[], variants: VariantInput[], labels: string[]) {
  const existing = await tx.productVariant.findMany({ where: { productId }, select: { id: true } });
  const keep = new Set(variants.map((v) => v.id).filter((x): x is string => !!x && existing.some((e) => e.id === x)));
  await tx.productVariant.deleteMany({ where: { productId, id: { notIn: [...keep] } } });
  for (const [i, v] of variants.entries()) {
    const data = { label: labels[i], attrs: JSON.stringify(v.attrs), price: v.price, mrp: v.mrp, stock: v.stock, isActive: v.isActive, sortOrder: i };
    if (v.id && keep.has(v.id)) await tx.productVariant.update({ where: { id: v.id }, data });
    else await tx.productVariant.create({ data: { ...data, productId } });
  }
  if (options.length === 0) return;
  const active = variants.filter((v) => v.isActive);
  const base = active.length ? active.reduce((a, b) => (b.price < a.price ? b : a)) : variants[0];
  await tx.product.update({
    where: { id: productId },
    data: { price: base.price, mrp: base.mrp, discountPct: discountOf(base.price, base.mrp), stock: active.reduce((s, v) => s + v.stock, 0) },
  });
}
