import crypto from 'node:crypto';

/** RFC 4648 base32 (what authenticator apps expect for the shared secret). */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.replace(/=+$/, '').replace(/\s+/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error('Invalid base32');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export const generateSecret = () => base32Encode(crypto.randomBytes(20)); // 160 bits

/** RFC 4226 HOTP (HMAC-SHA1, 6 digits). */
export function hotp(secret: Buffer, counter: number, digits = 6): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', secret).update(msg).digest();
  const offset = h[h.length - 1] & 0xf;
  const bin = ((h[offset] & 0x7f) << 24) | (h[offset + 1] << 16) | (h[offset + 2] << 8) | h[offset + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}

export const STEP_SECONDS = 30;
export const stepAt = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS);

/**
 * Checks a 6-digit code against the current step ±1 (clock drift). Returns the matched step, or null.
 * Only steps NEWER than `lastUsedStep` are accepted, so a code can never be replayed.
 */
export function verifyTotp(secretB32: string, code: string, lastUsedStep = 0, now = Date.now(), window = 1): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const secret = base32Decode(secretB32);
  const current = stepAt(now);
  let matched: number | null = null;
  for (let s = current - window; s <= current + window; s++) {
    const expected = hotp(secret, s);
    // constant-time compare for every candidate (no early exit leaks which step matched)
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(code)) && s > lastUsedStep) matched = s;
  }
  return matched;
}

export function otpauthUrl(secretB32: string, account: string, issuer: string) {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  return `otpauth://totp/${label}?secret=${secretB32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${STEP_SECONDS}`;
}

/** Ten-character one-time recovery codes, e.g. "a1b2c-3d4e5". */
export function generateRecoveryCodes(count = 8): string[] {
  return Array.from({ length: count }, () => {
    const h = crypto.randomBytes(5).toString('hex');
    return `${h.slice(0, 5)}-${h.slice(5)}`;
  });
}
export const normalizeRecovery = (c: string) => c.toLowerCase().replace(/[^a-z0-9]/g, '');
