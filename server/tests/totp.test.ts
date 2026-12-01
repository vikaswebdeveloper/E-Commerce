import { describe, expect, it } from 'vitest';
import { base32Decode, base32Encode, generateRecoveryCodes, generateSecret, hotp, normalizeRecovery, otpauthUrl, stepAt, verifyTotp } from '../src/lib/totp.js';
import { decrypt, encrypt, hmac, safeEqual } from '../src/lib/crypto.js';

describe('TOTP (RFC 4226 / 6238)', () => {
  // Official test vectors: ASCII secret "12345678901234567890", 6 digits
  const secret = Buffer.from('12345678901234567890');
  it('matches the RFC 4226 HOTP test vectors', () => {
    const expected = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
    expected.forEach((code, counter) => expect(hotp(secret, counter)).toBe(code));
  });

  it('matches the RFC 6238 TOTP vector (T=59s -> ...287082)', () => {
    expect(hotp(secret, Math.floor(59 / 30))).toBe('287082');
  });

  it('round-trips base32 and rejects invalid input', () => {
    const buf = Buffer.from('hello world 12345');
    expect(base32Decode(base32Encode(buf)).equals(buf)).toBe(true);
    expect(base32Encode(Buffer.from('12345678901234567890'))).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(() => base32Decode('not*valid')).toThrow();
  });

  it('generates 160-bit random secrets', () => {
    const a = generateSecret();
    expect(a).toMatch(/^[A-Z2-7]{32}$/);
    expect(generateSecret()).not.toBe(a);
  });

  it('accepts the current code and +-1 step of clock drift, nothing else', () => {
    const s = generateSecret();
    const now = Date.now();
    const at = (offset: number) => hotp(base32Decode(s), stepAt(now) + offset);
    expect(verifyTotp(s, at(0), 0, now)).toBe(stepAt(now));
    expect(verifyTotp(s, at(-1), 0, now)).toBe(stepAt(now) - 1);
    expect(verifyTotp(s, at(1), 0, now)).toBe(stepAt(now) + 1);
    expect(verifyTotp(s, at(2), 0, now)).toBeNull();
    expect(verifyTotp(s, at(-3), 0, now)).toBeNull();
  });

  it('never accepts the same step twice (replay protection)', () => {
    const s = generateSecret();
    const now = Date.now();
    const code = hotp(base32Decode(s), stepAt(now));
    const step = verifyTotp(s, code, 0, now)!;
    expect(step).not.toBeNull();
    expect(verifyTotp(s, code, step, now)).toBeNull(); // same code, step already used
  });

  it('rejects malformed codes', () => {
    const s = generateSecret();
    for (const bad of ['', '12345', '1234567', 'abcdef', '12 345', '１２３４５６']) expect(verifyTotp(s, bad)).toBeNull();
  });

  it('builds a standard otpauth URL', () => {
    const url = otpauthUrl('ABCDEF', 'a@b.co', 'Shop');
    expect(url).toBe('otpauth://totp/Shop:a%40b.co?secret=ABCDEF&issuer=Shop&algorithm=SHA1&digits=6&period=30');
  });

  it('creates unique, normalisable recovery codes', () => {
    const codes = generateRecoveryCodes();
    expect(new Set(codes).size).toBe(8);
    expect(codes[0]).toMatch(/^[0-9a-f]{5}-[0-9a-f]{5}$/);
    expect(normalizeRecovery('A1B2C-3D4E5')).toBe('a1b2c3d4e5');
  });
});

describe('field encryption', () => {
  it('round-trips and never stores plaintext', () => {
    const c = encrypt('JBSWY3DPEHPK3PXP');
    expect(c).not.toContain('JBSWY3DPEHPK3PXP');
    expect(c.startsWith('v1.')).toBe(true);
    expect(decrypt(c)).toBe('JBSWY3DPEHPK3PXP');
  });
  it('uses a fresh IV every time', () => {
    expect(encrypt('same')).not.toBe(encrypt('same'));
  });
  it('detects tampering (authenticated encryption)', () => {
    const [v, iv, tag, data] = encrypt('secret').split('.');
    const flipped = Buffer.from(data, 'base64url');
    flipped[0] ^= 1;
    expect(() => decrypt([v, iv, tag, flipped.toString('base64url')].join('.'))).toThrow();
    expect(() => decrypt('garbage')).toThrow();
  });
  it('safeEqual + hmac behave', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
    expect(hmac('p', 'v')).toBe(hmac('p', 'v'));
    expect(hmac('p', 'v')).not.toBe(hmac('q', 'v'));
  });
});
