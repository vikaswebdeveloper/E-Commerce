/**
 * Test data for trying the whole shop: customers, orders in every status, reviews, questions, returns,
 * guest orders and newsletter sign-ups, plus product / category photos moved into the Backblaze B2 bucket.
 *
 *   npm run seed:demo            add the data (does nothing if it is already there)
 *   npm run seed:demo -- --reset remove the demo data first and create it again
 *
 * Everything it creates uses an @demo.shop.test email, so it is easy to find and remove.
 * Run `npm run seed` first (it creates the products).
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { b2Enabled } from '../src/config.js';
import { MEDIA_PREFIX, saveImage } from '../src/services/storage.js';

if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_DATA !== '1') {
  console.error('Refusing to add demo data in production (set ALLOW_DEMO_DATA=1 if you really mean it).');
  process.exit(1);
}

const prisma = new PrismaClient();
const DOMAIN = '@demo.shop.test';
const DEMO_PASSWORD = 'Demo@12345';
const day = 86400_000;
const pick = <T,>(a: T[], n: number) => a[n % a.length];
// A small deterministic pseudo-random generator, so every run produces the same demo data.
let seed = 42;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));

/* ---------- 1. photos: web URLs -> the B2 bucket ---------- */
async function moveToBucket(url: string, cache: Map<string, string>): Promise<string> {
  if (!/^https:\/\/images\.unsplash\.com\//.test(url)) return url;
  const hit = cache.get(url);
  if (hit) return hit;
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`download failed (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 2 * 1024 * 1024) throw new Error('image over 2 MB');
  const ext = buf[0] === 0xff && buf[1] === 0xd8 ? 'jpg' : buf.subarray(1, 4).toString() === 'PNG' ? 'png' : buf.subarray(8, 12).toString() === 'WEBP' ? 'webp' : null;
  if (!ext) throw new Error('not a jpg/png/webp image');
  const stored = await saveImage(buf, ext);
  cache.set(url, stored);
  return stored;
}

async function photos() {
  if (!b2Enabled) return console.log('Photos: B2 is not configured, keeping the original web photos.');
  const cache = new Map<string, string>();
  let moved = 0;
  let failed = 0;
  for (const c of await prisma.category.findMany({ where: { image: { startsWith: 'https://images.unsplash.com/' } } })) {
    try { await prisma.category.update({ where: { id: c.id }, data: { image: await moveToBucket(c.image!, cache) } }); moved++; } catch (e) { failed++; console.warn(`  category ${c.name}: ${(e as Error).message}`); }
  }
  for (const p of await prisma.product.findMany({ select: { id: true, name: true, images: true } })) {
    const urls: string[] = JSON.parse(p.images || '[]');
    if (!urls.some((u) => u.startsWith('https://images.unsplash.com/'))) continue;
    const next: string[] = [];
    for (const u of urls) {
      try { next.push(await moveToBucket(u, cache)); moved++; } catch (e) { next.push(u); failed++; console.warn(`  ${p.name}: ${(e as Error).message}`); }
    }
    await prisma.product.update({ where: { id: p.id }, data: { images: JSON.stringify(next) } });
  }
  console.log(`Photos: ${moved} uploaded to the bucket${failed ? `, ${failed} failed (kept as web photos)` : ''}. They are served through ${MEDIA_PREFIX}<file>.`);
}

/* ---------- 2. people, orders, reviews ---------- */
const NAMES = ['Aarav Sharma', 'Diya Patel', 'Vihaan Gupta', 'Ananya Iyer', 'Rohan Mehta', 'Isha Reddy', 'Kabir Singh', 'Meera Nair', 'Arjun Verma', 'Saanvi Joshi', 'Neel Desai', 'Tara Kapoor'];
const CITIES: [string, string, string][] = [['Mumbai', 'Maharashtra', '400001'], ['Pune', 'Maharashtra', '411001'], ['Bengaluru', 'Karnataka', '560001'], ['Delhi', 'Delhi', '110001'], ['Chennai', 'Tamil Nadu', '600001'], ['Hyderabad', 'Telangana', '500001'], ['Kolkata', 'West Bengal', '700001'], ['Ahmedabad', 'Gujarat', '380001']];
const COURIERS = ['Delhivery', 'Blue Dart', 'India Post', 'Ecom Express'];
const GOOD = ['Excellent quality, exactly as described.', 'Great value for the price. Delivery was quick too.', 'Really happy with this purchase, would buy again.', 'Looks even better in person. Highly recommend!', 'Solid build and works perfectly.'];
const OK = ['Good product, but delivery took a little longer than expected.', 'Decent for the price. Packaging could be better.', 'Does the job. Nothing special but no complaints.'];
const BAD = ['Not quite what I expected; the finish is average.', 'Had a small defect on arrival, support helped me out.'];
const QUESTIONS: [string, string | null][] = [
  ['Does this come with a warranty?', 'Yes, it comes with a 1-year manufacturer warranty. Keep the invoice handy.'],
  ['Is cash on delivery available for this item?', 'Yes, cash on delivery is available on orders up to your pincode limit.'],
  ['Can I return it if it does not fit or work for me?', 'Absolutely. Returns are accepted within 7 days of delivery.'],
  ['How long does delivery usually take?', 'Orders are dispatched within 24 hours and arrive in 3 to 6 business days.'],
  ['Is the colour the same as in the pictures?', 'The photos are taken in natural light; the colour is very close to what you see.'],
  ['Will this be restocked soon if it sells out?', null],
  ['Is a GST invoice provided?', null],
  ['Does it come gift wrapped?', null],
];

async function people() {
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const products = await prisma.product.findMany({ where: { isActive: true }, include: { variants: { where: { isActive: true } } }, orderBy: { slug: 'asc' } });
  if (products.length === 0) throw new Error('No products found. Run `npm run seed` first.');

  const users = [];
  for (const [i, name] of NAMES.entries()) {
    const email = `${name.split(' ')[0].toLowerCase()}.${name.split(' ')[1].toLowerCase()}${DOMAIN}`;
    const [city, state, pincode] = pick(CITIES, i);
    const u = await prisma.user.create({
      data: {
        name, email, passwordHash: hash, role: 'CUSTOMER', emailVerifiedAt: new Date(), createdAt: new Date(Date.now() - int(10, 60) * day),
        addresses: { create: { fullName: name, phone: `98${String(10000000 + i * 137913).slice(0, 8)}`, line1: `${int(1, 99)}, ${pick(['MG Road', 'Park Street', 'Lake View Apartments', 'Green Park', 'Station Road'], i)}`, city, state, pincode, isDefault: true } },
      },
      include: { addresses: true },
    });
    users.push(u);
  }

  // Order mix: mostly delivered, some in flight, a few cancelled.
  const STATUSES = ['DELIVERED', 'DELIVERED', 'DELIVERED', 'DELIVERED', 'DELIVERED', 'DELIVERED', 'SHIPPED', 'SHIPPED', 'PROCESSING', 'PROCESSING', 'PAID', 'CANCELLED', 'PENDING_PAYMENT'];
  const delivered: { userId: string; productId: string; at: Date; orderId: string }[] = [];
  let orders = 0;
  for (let n = 0; n < 34; n++) {
    const guest = n % 9 === 8;
    const u = guest ? null : pick(users, n * 5 + 1);
    const status = pick(STATUSES, n * 7 + 3);
    const created = new Date(Date.now() - int(1, 28) * day - int(0, 20) * 3600_000);
    const lines: { p: (typeof products)[number]; v: (typeof products)[number]["variants"][number] | null; qty: number }[] = [];
    for (let k = 0; k < int(1, 3); k++) {
      const p = pick(products, n * 11 + k * 17 + 2);
      if (lines.some((l) => l.p.id === p.id)) continue;
      const v = p.variants.length ? pick(p.variants, n + k) : null;
      lines.push({ p, v, qty: int(1, 2) });
    }
    const subtotal = lines.reduce((a, l) => a + (l.v?.price ?? l.p.price) * l.qty, 0);
    const discount = n % 6 === 0 ? Math.min(Math.floor(subtotal / 10), 50000) : 0;
    const shipping = subtotal - discount >= 99900 ? 0 : 4900;
    const total = subtotal - discount + shipping;
    const cod = n % 3 === 0 && total <= 500000;
    const paid = !cod && !['PENDING_PAYMENT', 'CANCELLED'].includes(status);
    const [city, state, pincode] = pick(CITIES, n);
    const name = u ? u.name : `Guest ${pick(['Rahul', 'Priya', 'Sameer'], n)}`;
    const shipped = ['SHIPPED', 'DELIVERED'].includes(status) ? new Date(created.getTime() + 1 * day) : null;
    const deliveredAt = status === 'DELIVERED' ? new Date(created.getTime() + int(3, 6) * day) : null;
    const order = await prisma.order.create({
      data: {
        userId: u?.id ?? null,
        guestEmail: guest ? `guest${n}${DOMAIN}` : null,
        status, paymentMethod: cod ? 'COD' : 'RAZORPAY',
        paymentStatus: status === 'CANCELLED' ? 'FAILED' : paid || (cod && status === 'DELIVERED') ? 'PAID' : 'PENDING',
        subtotal, discount, shipping, total, couponCode: discount ? 'WELCOME10' : null,
        razorpayOrderId: !cod ? `order_demo_${n}_${Math.random().toString(36).slice(2, 8)}` : null,
        razorpayPaymentId: paid ? `pay_demo_${n}_${Math.random().toString(36).slice(2, 8)}` : null,
        shippingAddress: JSON.stringify({ fullName: name, phone: `99${String(20000000 + n * 91357).slice(0, 8)}`, line1: `${int(1, 99)}, Demo Street`, line2: null, city, state, pincode }),
        courier: shipped ? pick(COURIERS, n) : null, trackingNumber: shipped ? `DM${100000 + n * 7919}` : null,
        shippedAt: shipped, deliveredAt, createdAt: created,
        items: { create: lines.map((l) => ({ productId: l.p.id, variantId: l.v?.id ?? null, variantLabel: l.v?.label ?? null, name: l.p.name, image: JSON.parse(l.p.images)[0] ?? null, price: l.v?.price ?? l.p.price, quantity: l.qty })) },
      },
    });
    orders++;
    if (status !== 'CANCELLED') {
      for (const l of lines) await prisma.product.update({ where: { id: l.p.id }, data: { soldCount: { increment: status === 'PENDING_PAYMENT' ? 0 : l.qty } } });
    }
    if (status === 'DELIVERED' && u) for (const l of lines) delivered.push({ userId: u.id, productId: l.p.id, at: deliveredAt!, orderId: order.id });
  }

  // Reviews from people who received the product (one per person per product).
  const done = new Set<string>();
  let reviews = 0;
  for (const [i, d] of delivered.entries()) {
    const key = `${d.userId}:${d.productId}`;
    if (done.has(key) || i % 4 === 3) continue;
    done.add(key);
    const rating = pick([5, 5, 4, 5, 4, 3, 5, 4, 2], i * 3 + 1);
    const comment = pick(rating >= 4 ? GOOD : rating === 3 ? OK : BAD, i);
    await prisma.review.create({ data: { userId: d.userId, productId: d.productId, rating, title: rating >= 4 ? 'Worth it' : rating === 3 ? 'Okay' : 'Could be better', comment, createdAt: new Date(d.at.getTime() + int(1, 4) * day) } });
    reviews++;
  }
  for (const p of products) {
    const agg = await prisma.review.aggregate({ where: { productId: p.id }, _avg: { rating: true }, _count: true });
    if (agg._count) await prisma.product.update({ where: { id: p.id }, data: { ratingAvg: Math.round((agg._avg.rating ?? 0) * 10) / 10, ratingCount: agg._count } });
  }

  // Questions and answers.
  let qa = 0;
  for (const [i, [q, a]] of QUESTIONS.entries()) {
    const asked = new Date(Date.now() - int(2, 20) * day);
    await prisma.productQuestion.create({ data: { productId: pick(products, i * 5 + 3).id, userId: pick(users, i * 3).id, question: q, answer: a, answeredAt: a ? new Date(asked.getTime() + day) : null, createdAt: asked } });
    qa++;
  }
  // Two of the delivered orders have return requests in different states.
  let returns = 0;
  for (const [i, status] of (['REQUESTED', 'APPROVED'] as const).entries()) {
    const d = delivered.find((x, idx) => idx % 5 === i + 1 && !done.has(`ret:${x.orderId}`));
    if (!d) continue;
    done.add(`ret:${d.orderId}`);
    await prisma.returnRequest.create({ data: { orderId: d.orderId, userId: d.userId, reason: i ? 'WRONG_ITEM' : 'DEFECTIVE', details: i ? 'Received a different size.' : 'Stopped working after two days.', status, adminNote: status === 'APPROVED' ? 'Pickup scheduled.' : null } });
    returns++;
  }
  // Newsletter sign-ups, and a coupon that is used up.
  for (let i = 0; i < 10; i++) await prisma.newsletterSubscriber.create({ data: { email: `news${i}${DOMAIN}`, createdAt: new Date(Date.now() - int(1, 30) * day) } });
  await prisma.coupon.upsert({ where: { code: 'DEMOEXPIRED' }, update: {}, create: { code: 'DEMOEXPIRED', type: 'PERCENT', value: 15, expiresAt: new Date(Date.now() - 5 * day) } });
  await prisma.coupon.upsert({ where: { code: 'DEMOLIMIT' }, update: {}, create: { code: 'DEMOLIMIT', type: 'FLAT', value: 10000, usageLimit: 1, usedCount: 1 } });

  console.log(`Demo data: ${users.length} customers, ${orders} orders (incl. guests), ${reviews} reviews, ${qa} questions, ${returns} returns, 10 newsletter sign-ups.`);
  console.log(`Customers sign in with their email (e.g. ${users[0].email}) and password ${DEMO_PASSWORD}.`);
}

async function reset() {
  const demoUsers = await prisma.user.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } });
  const ids = demoUsers.map((u) => u.id);
  await prisma.returnRequest.deleteMany({ where: { userId: { in: ids } } });
  await prisma.order.deleteMany({ where: { OR: [{ userId: { in: ids } }, { guestEmail: { endsWith: DOMAIN } }] } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } }); // reviews, questions, addresses, carts cascade
  await prisma.newsletterSubscriber.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  // soldCount / ratings are rebuilt below; start from clean numbers for the demo products.
  await prisma.product.updateMany({ data: { soldCount: 0, ratingAvg: 0, ratingCount: 0 } });
  console.log('Removed the previous demo data.');
}

async function main() {
  if (process.argv.includes('--reset')) await reset();
  await photos();
  if (await prisma.user.count({ where: { email: { endsWith: DOMAIN } } })) {
    console.log('Demo customers and orders are already there. Use `npm run seed:demo -- --reset` to rebuild them.');
    return;
  }
  await people();
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
