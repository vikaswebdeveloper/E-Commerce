import crypto from 'node:crypto';
import { config } from '../config.js';

/** 32-byte key derived from DATA_ENCRYPTION_KEY (preferred) or, failing that, JWT_SECRET. */
const key = () => crypto.createHash('sha256').update(`field-encryption:${config.encryptionKey || config.jwtSecret}`).digest();

/** AES-256-GCM (authenticated encryption). Output: "v1.<iv>.<tag>.<ciphertext>" (base64url). */
export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), data.toString('base64url')].join('.');
}

export function decrypt(payload: string): string {
  const [v, iv, tag, data] = payload.split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Unsupported ciphertext');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
}

export const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string) {
  const x = crypto.createHash('sha256').update(a).digest();
  const y = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(x, y);
}

/** HMAC used for stateless links (e.g. newsletter unsubscribe). */
export const hmac = (purpose: string, value: string) =>
  crypto.createHmac('sha256', config.jwtSecret).update(`${purpose}:${value}`).digest('hex');
