import { prisma } from '../db.js';
import { parseImages } from '../lib/validate.js';

export type Line = { id?: string; productId: string; variantId: string | null; quantity: number };

/**
 * Turns cart lines (from the database for members, from the browser for guests) into priced, stock-checked
 * items. Prices and stock ALWAYS come from the database, never from the client.
 * Lines for products/variants that are gone, inactive, or that need a variant choice are silently dropped.
 */
export async function resolveLines(lines: Line[]) {
  const products = await prisma.product.findMany({
    where: { id: { in: [...new Set(lines.map((l) => l.productId))] }, isActive: true },
    include: { variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
  });
  const byId = new Map(products.map((p) => [p.id, p]));
  const items = [];
  for (const l of lines) {
    const p = byId.get(l.productId);
    if (!p) continue;
    const v = l.variantId ? p.variants.find((x) => x.id === l.variantId) : null;
    if (l.variantId && !v) continue; // variant was removed or switched off
    if (!l.variantId && p.variants.length > 0) continue; // a variant must be chosen
    const price = v?.price ?? p.price;
    const stock = v?.stock ?? p.stock;
    items.push({
      id: l.id ?? `${p.id}:${v?.id ?? ''}`,
      productId: p.id,
      variantId: v?.id ?? null,
      variantLabel: v?.label ?? null,
      quantity: l.quantity,
      available: stock >= l.quantity,
      product: { id: p.id, name: p.name, slug: p.slug, price, mrp: v?.mrp ?? p.mrp, stock, images: parseImages(p.images) },
    });
  }
  const subtotal = items.reduce((s, i) => s + i.product.price * i.quantity, 0);
  return { items, subtotal, count: items.reduce((s, i) => s + i.quantity, 0) };
}
