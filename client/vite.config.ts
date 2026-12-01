import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const api = process.env.VITE_API_TARGET ?? 'http://localhost:4000';

/**
 * Link-preview images must be ABSOLUTE urls. Fill __SITE_URL__ from SITE_URL (set it to your real domain) or,
 * on Vercel, from the production domain Vercel provides. Falls back to a relative path in local builds.
 */
function siteUrl(): Plugin {
  const origin = (process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/+$/, '');
  return { name: 'site-url', transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', origin) };
}

export default defineConfig({
  plugins: [react(), siteUrl()],
  server: {
    port: 5173,
    host: true, // listen on 0.0.0.0 so other devices on the network can open http://<your-ip>:5173
    // Same-origin for the browser, so the httpOnly auth cookie works from any device.
    proxy: { '/api': api, '/uploads': api },
  },
  preview: { port: 5173, host: true, proxy: { '/api': api, '/uploads': api } },
});
