/**
 * The ONE place the store's identity lives. To rename the store, change `name` here, `SITE_NAME` on the server
 * (emails, 2FA app label), the favicon files in client/public, and the <title>/meta in client/index.html.
 */
export const BRAND = {
  name: 'Kartora',
  tagline: 'Everything you love, delivered.',
  /** Default <title> for pages that don't set their own. */
  title: 'Kartora — Everything you love, delivered',
} as const;

/** "Checkout | Kartora" */
export const pageTitle = (page?: string) => (page ? `${page} | ${BRAND.name}` : BRAND.title);
