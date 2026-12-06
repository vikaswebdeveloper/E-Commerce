import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// Demo photography: Unsplash CDN (free to use). Every id below was verified to exist.
const photo = (id: string, w = 900) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;
const IMG: Record<string, string> = {
  headphones: '1505740420928-5e560c06d30e', earphones: '1484704849700-f032a568e944', earbuds: '1590658268037-6bf12165a8df',
  smartwatch: '1523275335684-37898b6baf30', watch: '1522312346375-d1a52e2b99b3', band: '1575311373937-040b8e1fd5b6',
  speaker: '1608043152269-423dbba4e7e1', powerbank: '1609091839311-d5365f9ff1c5', laptop: '1496181133206-80ce9b88a853',
  phone: '1511707171634-5f897ff02aa9', camera: '1516035069371-29a1b244cc32',
  tshirt: '1521572163474-6864f9cf17ab', jeans: '1542272604-787c3835535d', runshoes: '1542291026-7eec264c27ff',
  shoes: '1460353581641-37baddab0fa2', sneakers: '1491553895911-0055eca6402d', dress: '1595777457583-95e059d581b8',
  hoodie: '1556821840-3a63f95609a7', jacket: '1551028719-00167b16eac5', sunglasses: '1572635196237-14b3f281503f',
  handbag: '1584917865442-de89df76afd3', fwatch: '1524592094714-0f0654e20314', sneaker2: '1522335789203-aabd1fc54bc9',
  kitchen: '1556909114-f6e7ad7d3136', bottle: '1602143407151-7111542de6e8', bed: '1631049307264-da0ec9d70304',
  lamp: '1507473885765-e6ed057f782c', dinner: '1578749556568-bc2c40e68b61', coffee: '1495474472287-4d71bcdd2085',
  sofa: '1555041469-a586c61ea9bc', livingroom: '1493663284031-b7e3aefcae8e',
  books1: '1544947950-fa07a98d237f', books2: '1512820790803-83ca734da794', books3: '1495446815901-a7297e633e8d', books4: '1524995997946-a1c2e315a42f',
  serum: '1620916566398-39f1143ab7be', moisturiser: '1556228720-195a672e8a03', shampoo: '1535585209827-a15fcdbc4c2d',
  beard: '1503951914875-452162b0f3f1', cosmetics: '1596462502278-27bfdc403348',
  yoga: '1601925260368-ae2f83cf8b7f', dumbbell: '1583454110551-21f2fa2afe61', backpack: '1553062407-98eeb64c6a62',
  sportbottle: '1523362628745-0c100150b504', football: '1579952363873-27f3bade9f55', gym: '1534438327276-14e5300c3a48',
  banner: '1483985988355-763728e1935b',
};

type P = { brand: string; name: string; price: number; mrp: number; img: string[]; points: string[]; featured?: boolean };
const catalog: Record<string, { image: string; products: P[] }> = {
  Electronics: {
    image: 'headphones',
    products: [
      { brand: 'Sonic', name: 'Wireless Noise-Cancelling Headphones', price: 4999, mrp: 7999, img: ['headphones', 'earphones'], featured: true, points: ['Active noise cancellation', '40-hour battery life', 'Fast charge: 10 min = 5 hours', 'Soft memory-foam ear cushions'] },
      { brand: 'Sonic', name: 'True Wireless Earbuds', price: 1999, mrp: 3499, img: ['earbuds', 'earphones'], points: ['Bluetooth 5.3', 'IPX5 sweat resistant', '24-hour total playtime with case', 'Touch controls'] },
      { brand: 'Pulse', name: 'Smart Watch Series 5', price: 6999, mrp: 9999, img: ['smartwatch', 'watch'], featured: true, points: ['1.8" AMOLED display', 'Heart-rate and SpO2 tracking', '7-day battery', 'Water resistant to 50 m'] },
      { brand: 'Pulse', name: 'Fitness Band 3', price: 1499, mrp: 2499, img: ['band', 'watch'], points: ['14-day battery', '24/7 heart-rate monitoring', 'Sleep and stress tracking', '5 ATM water resistant'] },
      { brand: 'Volt', name: 'Portable Bluetooth Speaker', price: 2499, mrp: 3999, img: ['speaker', 'earphones'], points: ['360° room-filling sound', '12-hour playtime', 'IP67 waterproof and dustproof', 'Built-in microphone'] },
      { brand: 'Volt', name: '20000mAh Power Bank', price: 1799, mrp: 2599, img: ['powerbank', 'phone'], points: ['20000mAh capacity', '22.5W fast charging', 'Dual USB-A + USB-C ports', 'Charges 3 devices at once'] },
      { brand: 'Nexa', name: 'Ultra-thin Laptop 14"', price: 54999, mrp: 69999, img: ['laptop', 'phone'], featured: true, points: ['14" Full HD display', '16 GB RAM, 512 GB SSD', 'All-day battery life', 'Backlit keyboard, 1.3 kg'] },
      { brand: 'Nexa', name: 'Smartphone Pro 128GB', price: 24999, mrp: 31999, img: ['phone', 'laptop'], points: ['6.5" AMOLED 120 Hz display', '50 MP triple camera', '5000 mAh with 67W charging', '5G ready'] },
      { brand: 'Lumix', name: 'Mirrorless Camera Kit', price: 42999, mrp: 52999, img: ['camera', 'phone'], points: ['24 MP sensor', '4K video at 30 fps', 'Includes 18-55 mm lens', 'Wi-Fi and Bluetooth transfer'] },
    ],
  },
  Fashion: {
    image: 'dress',
    products: [
      { brand: 'Urban Co', name: 'Classic Cotton T-Shirt', price: 599, mrp: 999, img: ['tshirt', 'hoodie'], points: ['100% combed cotton', 'Regular fit', 'Pre-shrunk, machine washable', 'Available in 6 colours'] },
      { brand: 'Urban Co', name: 'Slim Fit Denim Jeans', price: 1799, mrp: 2999, img: ['jeans', 'tshirt'], featured: true, points: ['Stretch denim for comfort', 'Slim fit, mid rise', 'Fade-resistant wash', '5-pocket styling'] },
      { brand: 'Stride', name: 'Everyday Running Shoes', price: 2999, mrp: 4999, img: ['runshoes', 'shoes'], featured: true, points: ['Breathable knit upper', 'Cushioned midsole', 'Non-slip rubber outsole', 'Lightweight at 260 g'] },
      { brand: 'Stride', name: 'Leather Casual Sneakers', price: 3499, mrp: 5499, img: ['sneakers', 'shoes'], points: ['Genuine leather upper', 'Padded collar', 'Durable cup sole', 'Goes with everything'] },
      { brand: 'Aura', name: 'Printed Summer Dress', price: 1299, mrp: 2199, img: ['dress', 'handbag'], points: ['Flowy lightweight fabric', 'Adjustable straps', 'Knee length', 'Hand wash cold'] },
      { brand: 'Aura', name: 'Hooded Sweatshirt', price: 1499, mrp: 2499, img: ['hoodie', 'tshirt'], points: ['Brushed fleece lining', 'Kangaroo pocket', 'Ribbed cuffs and hem', 'Relaxed fit'] },
      { brand: 'Vanta', name: 'Biker Leather Jacket', price: 7999, mrp: 12999, img: ['jacket', 'jeans'], featured: true, points: ['Genuine lambskin leather', 'Quilted inner lining', 'YKK zippers', 'Slim biker cut'] },
      { brand: 'Vanta', name: 'Classic Aviator Sunglasses', price: 999, mrp: 1999, img: ['sunglasses', 'fwatch'], points: ['UV400 polarised lenses', 'Lightweight metal frame', 'Includes hard case', 'Unisex'] },
      { brand: 'Aura', name: 'Leather Top-handle Handbag', price: 3299, mrp: 5499, img: ['handbag', 'dress'], points: ['Structured vegan leather', 'Detachable shoulder strap', 'Zip-top closure', 'Spacious interior with pockets'] },
      { brand: 'Chrono', name: 'Minimal Analog Watch', price: 2199, mrp: 3999, img: ['fwatch', 'watch'], points: ['Japanese quartz movement', 'Genuine leather strap', 'Scratch-resistant glass', '2-year warranty'] },
    ],
  },
  'Home & Kitchen': {
    image: 'livingroom',
    products: [
      { brand: 'Hearth', name: 'Non-Stick Cookware Set (5 pc)', price: 2799, mrp: 4499, img: ['kitchen', 'dinner'], points: ['PFOA-free non-stick coating', 'Induction and gas compatible', 'Heat-resistant handles', 'Includes 5 pieces'] },
      { brand: 'Hearth', name: 'Stainless Steel Water Bottle', price: 499, mrp: 799, img: ['bottle', 'sportbottle'], points: ['Keeps cold 24 h / hot 12 h', 'BPA-free, leak-proof lid', '750 ml capacity', 'Powder-coated finish'] },
      { brand: 'Nest', name: 'Memory Foam Pillow', price: 899, mrp: 1499, img: ['bed', 'sofa'], points: ['Contour memory foam', 'Cooling gel layer', 'Removable washable cover', 'Orthopaedic neck support'] },
      { brand: 'Nest', name: 'Cotton Bedsheet Set (Queen)', price: 1599, mrp: 2599, img: ['bed', 'livingroom'], featured: true, points: ['300 thread-count cotton', 'Includes 2 pillow covers', 'Deep pocket fits 12" mattress', 'Fade-resistant prints'] },
      { brand: 'Lumen', name: 'LED Desk Lamp', price: 999, mrp: 1599, img: ['lamp', 'livingroom'], points: ['3 colour temperatures', 'Touch dimming, 5 levels', 'Flexible neck', 'Eye-care flicker-free light'] },
      { brand: 'Lumen', name: 'Ceramic Dinner Set (16 pc)', price: 2199, mrp: 3499, img: ['dinner', 'kitchen'], points: ['Service for 4', 'Microwave and dishwasher safe', 'Scratch-resistant glaze', 'Stackable design'] },
      { brand: 'Brew', name: 'Artisan Coffee Beans 500g', price: 649, mrp: 899, img: ['coffee', 'kitchen'], points: ['100% Arabica, medium roast', 'Roasted in small batches', 'Notes of chocolate and caramel', 'Resealable freshness bag'] },
      { brand: 'Nest', name: '3-Seater Fabric Sofa', price: 24999, mrp: 36999, img: ['sofa', 'livingroom'], featured: true, points: ['High-density foam seats', 'Solid wood frame', 'Removable cushion covers', '2-year frame warranty'] },
    ],
  },
  Books: {
    image: 'books4',
    products: [
      { brand: 'Penguin', name: 'The Art of Focus (Paperback)', price: 349, mrp: 499, img: ['books1', 'books3'], points: ['Practical habits for deep work', '256 pages', 'Paperback', 'Bestselling self-improvement title'] },
      { brand: 'Penguin', name: 'Modern Economics Explained', price: 549, mrp: 799, img: ['books2', 'books3'], points: ['Economics in plain language', '384 pages', 'Real-world examples', 'Great for students and professionals'] },
      { brand: 'Harper', name: 'Stories from the Himalayas', price: 299, mrp: 450, img: ['books3', 'books1'], points: ['Collection of 20 short stories', '212 pages', 'Illustrated edition', 'Perfect weekend read'] },
      { brand: 'Harper', name: 'Cooking Made Simple', price: 699, mrp: 999, img: ['books4', 'books2'], points: ['120 easy recipes', 'Step-by-step photos', 'Hardcover, 288 pages', 'Weeknight dinners in 30 minutes'] },
    ],
  },
  Beauty: {
    image: 'cosmetics',
    products: [
      { brand: 'Glow', name: 'Vitamin C Face Serum', price: 599, mrp: 999, img: ['serum', 'moisturiser'], featured: true, points: ['10% Vitamin C + hyaluronic acid', 'Brightens and evens skin tone', 'Fragrance-free', '30 ml'] },
      { brand: 'Glow', name: 'Daily Moisturiser SPF 30', price: 449, mrp: 699, img: ['moisturiser', 'serum'], points: ['Lightweight, non-greasy', 'SPF 30 PA+++ protection', 'Suitable for all skin types', '50 g'] },
      { brand: 'Pure', name: 'Herbal Shampoo 500ml', price: 349, mrp: 549, img: ['shampoo', 'moisturiser'], points: ['Sulphate-free formula', 'Aloe and neem extracts', 'Strengthens and nourishes', '500 ml'] },
      { brand: 'Pure', name: 'Beard Grooming Kit', price: 899, mrp: 1499, img: ['beard', 'shampoo'], points: ['Beard oil, balm and comb', 'Natural cedarwood scent', 'Softens and tames beard', 'Gift-ready box'] },
      { brand: 'Glow', name: 'Makeup Essentials Palette', price: 1299, mrp: 2199, img: ['cosmetics', 'serum'], points: ['12 highly pigmented shades', 'Matte and shimmer finishes', 'Long-wear formula', 'Cruelty-free'] },
    ],
  },
  Sports: {
    image: 'gym',
    products: [
      { brand: 'Fit', name: 'Yoga Mat 6mm', price: 799, mrp: 1299, img: ['yoga', 'gym'], points: ['6 mm cushioned TPE', 'Non-slip texture both sides', 'Includes carry strap', '183 x 61 cm'] },
      { brand: 'Fit', name: 'Adjustable Dumbbell Set', price: 3499, mrp: 5499, img: ['dumbbell', 'gym'], featured: true, points: ['Adjusts from 2 to 20 kg', 'Anti-slip chrome handle', 'Space-saving design', 'Pair of two'] },
      { brand: 'Peak', name: 'Trekking Backpack 45L', price: 2399, mrp: 3799, img: ['backpack', 'sportbottle'], points: ['45 L with rain cover', 'Padded breathable back panel', 'Multiple compartments', 'Water-resistant fabric'] },
      { brand: 'Peak', name: 'Insulated Sports Bottle', price: 649, mrp: 999, img: ['sportbottle', 'bottle'], points: ['Double-wall vacuum insulation', 'One-hand flip cap', 'Fits most cup holders', '1 litre'] },
      { brand: 'Strike', name: 'Match Football (Size 5)', price: 899, mrp: 1499, img: ['football', 'gym'], points: ['Machine-stitched PU cover', 'Butyl bladder holds air', 'Official size 5', 'Great for turf and grass'] },
    ],
  },
};

const discountOf = (price: number, mrp: number) => (mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0);

async function main() {
  const adminEmail = (process.env.ADMIN_EMAIL ?? 'admin@shop.test').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD ?? 'Admin@12345';
  const hash = (p: string) => bcrypt.hash(p, 12);
  const isProd = process.env.NODE_ENV === 'production';
  const isDefaultPw = adminPassword === 'Admin@12345';

  // A publicly known password on an internet-facing admin account is an instant takeover.
  if (isProd && (isDefaultPw || adminPassword.length < 12)) {
    throw new Error('Refusing to seed in production: set a strong ADMIN_PASSWORD (12+ characters, not the default).');
  }
  if (isDefaultPw) {
    console.warn('⚠  ADMIN_PASSWORD is the well-known default. Anyone who can reach this site can log in as admin. Set your own in server/.env.');
  }

  const now = new Date();
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: { name: 'Store Admin', email: adminEmail, passwordHash: await hash(adminPassword), role: 'ADMIN', emailVerifiedAt: now },
  });
  // The demo customer has a public password, so it is only created outside production.
  if (!isProd) {
    await prisma.user.upsert({
      where: { email: 'customer@shop.test' },
      update: {},
      create: { name: 'Demo Customer', email: 'customer@shop.test', passwordHash: await hash('Customer@12345'), role: 'CUSTOMER', emailVerifiedAt: now },
    });
  }
  // Accounts created by earlier seeds predate email verification.
  await prisma.user.updateMany({ where: { email: { in: [adminEmail, 'customer@shop.test'] }, emailVerifiedAt: null }, data: { emailVerifiedAt: now } });

  const keep = new Set<string>();
  let n = 0;
  for (const [catName, { image, products }] of Object.entries(catalog)) {
    // Images already moved into the storage bucket (by `npm run seed:demo`) are never reset to the original web URLs.
    const existingCat = await prisma.category.findUnique({ where: { slug: slugify(catName) }, select: { image: true } });
    const category = await prisma.category.upsert({
      where: { slug: slugify(catName) },
      update: existingCat?.image?.includes('/api/media/') ? {} : { image: photo(IMG[image], 700) },
      create: { name: catName, slug: slugify(catName), image: photo(IMG[image], 700) },
    });
    for (const p of products) {
      const slug = slugify(p.name);
      keep.add(slug);
      n++;
      const data = {
        name: p.name,
        brand: p.brand,
        description: `${p.name} by ${p.brand}. ${p.points[0]}. ${p.points[1]}. Designed to last, with easy 7-day returns and a manufacturer warranty.`,
        price: p.price * 100,
        mrp: p.mrp * 100,
        discountPct: discountOf(p.price, p.mrp),
        images: JSON.stringify(p.img.map((k) => photo(IMG[k]))),
        highlights: JSON.stringify(p.points),
        categoryId: category.id,
        isFeatured: !!p.featured,
        isActive: true,
      };
      // Re-running the seed refreshes demo content but never resets stock or sales.
      const existing = await prisma.product.findUnique({ where: { slug }, select: { images: true } });
      const { images: _keepStored, ...dataWithoutImages } = data as typeof data & { images: string };
      await prisma.product.upsert({
        where: { slug },
        update: existing?.images.includes('/api/media/') ? dataWithoutImages : data,
        create: { ...data, slug, stock: 15 + ((n * 7) % 45), soldCount: (n * 13) % 90 },
      });
    }
  }

  // Remove demo products from earlier seeds (placeholder photos) that are no longer in the catalogue.
  // Demo size / colour variants (created once; later runs only re-sync the product's price and stock summary).
  const DEMO_OPTIONS: Record<string, { name: string; values: string[] }[]> = {
    'slim-fit-denim-jeans': [{ name: 'Size', values: ['28', '30', '32', '34', '36'] }],
    'everyday-running-shoes': [{ name: 'Size', values: ['UK 7', 'UK 8', 'UK 9', 'UK 10'] }, { name: 'Colour', values: ['Black', 'Blue'] }],
    'printed-summer-dress': [{ name: 'Size', values: ['S', 'M', 'L'] }],
    'biker-leather-jacket': [{ name: 'Size', values: ['M', 'L', 'XL'] }, { name: 'Colour', values: ['Black', 'Brown'] }],
  };
  for (const [slug, options] of Object.entries(DEMO_OPTIONS)) {
    const p = await prisma.product.findUnique({ where: { slug }, include: { variants: true } });
    if (!p) continue;
    if (p.variants.length === 0) {
      let combos: Record<string, string>[] = [{}];
      for (const o of options) combos = combos.flatMap((c) => o.values.map((v) => ({ ...c, [o.name]: v })));
      let i = 0;
      for (const attrs of combos) {
        await prisma.productVariant.create({
          data: { productId: p.id, label: options.map((o) => attrs[o.name]).join(' / '), attrs: JSON.stringify(attrs), price: p.price, mrp: p.mrp, stock: i % 5 === 4 ? 0 : 8 + (i % 4) * 3, sortOrder: i },
        });
        i++;
      }
    }
    const vs = await prisma.productVariant.findMany({ where: { productId: p.id, isActive: true } });
    const base = vs.reduce((a, b) => (b.price < a.price ? b : a));
    await prisma.product.update({
      where: { id: p.id },
      data: { options: JSON.stringify(options), price: base.price, mrp: base.mrp, stock: vs.reduce((n, v) => n + v.stock, 0), discountPct: base.mrp > base.price ? Math.round(((base.mrp - base.price) / base.mrp) * 100) : 0 },
    });
  }

  const old = await prisma.product.findMany({ where: { images: { contains: 'picsum.photos' }, slug: { notIn: [...keep] } }, select: { id: true, _count: { select: { orderItems: true } } } });
  for (const o of old) {
    if (o._count.orderItems > 0) await prisma.product.update({ where: { id: o.id }, data: { isActive: false } });
    else await prisma.product.delete({ where: { id: o.id } });
  }

  await prisma.coupon.upsert({ where: { code: 'WELCOME10' }, update: {}, create: { code: 'WELCOME10', type: 'PERCENT', value: 10, minOrder: 50000, maxDiscount: 50000 } });
  await prisma.coupon.upsert({ where: { code: 'FLAT200' }, update: {}, create: { code: 'FLAT200', type: 'FLAT', value: 20000, minOrder: 200000 } });
  await prisma.coupon.upsert({ where: { code: 'FREESHIP' }, update: {}, create: { code: 'FREESHIP', type: 'FLAT', value: 4900, minOrder: 30000 } });

  console.log(`Seeded ${n} products. Admin: ${adminEmail} (password from ADMIN_PASSWORD)${isProd ? '' : '   Demo customer: customer@shop.test / Customer@12345'}`);
  if (old.length) console.log(`Removed/archived ${old.length} old demo products.`);
}

main().finally(() => prisma.$disconnect());
