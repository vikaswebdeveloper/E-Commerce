import type { RequestHandler } from 'express';
import { pipeline } from 'node:stream';
import { streamImage } from '../services/storage.js';

/**
 * GET /api/media/:name streams a product image out of the PRIVATE B2 bucket.
 * Only server-generated names (uuid.ext) are accepted, so the path can never reach any other object.
 * File names are unique and never rewritten, so the response is cacheable forever (browser + Vercel's edge),
 * which keeps B2 reads and function invocations low.
 */
export const mediaHandler: RequestHandler = async (req, res) => {
  const img = await streamImage(String(req.params.name));
  if (!img) {
    res.status(404).type('text/plain').send('Not found');
    return;
  }
  res.setHeader('Content-Type', img.contentType);
  if (img.length !== undefined) res.setHeader('Content-Length', String(img.length));
  res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  pipeline(img.body, res, () => undefined);
};
