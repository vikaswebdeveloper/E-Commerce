import { prisma } from '../db.js';

/** Accounts that never confirmed their email within this many days are removed (they hold no orders). */
export const UNVERIFIED_TTL_DAYS = 3;

export async function purgeUnverifiedAccounts(): Promise<number> {
  const r = await prisma.user.deleteMany({
    where: {
      role: 'CUSTOMER',
      emailVerifiedAt: null,
      createdAt: { lt: new Date(Date.now() - UNVERIFIED_TTL_DAYS * 86400_000) },
      orders: { none: {} },
      returns: { none: {} },
    },
  });
  return r.count;
}
