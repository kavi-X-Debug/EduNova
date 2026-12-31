/**
 * The one place the browser security policy is defined. Used by vite.config.ts (preview server and the <meta> tag in
 * the built page) and checked against vercel.json by src/app/security.test.ts.
 * When a backend is added, put its exact origin in connect-src. Never add 'unsafe-inline' or 'unsafe-eval' to script-src.
 */
const directives: Record<string, string> = {
  'default-src': "'self'",
  'script-src': "'self'",
  'style-src': "'self' https://fonts.googleapis.com",
  'font-src': "'self' https://fonts.gstatic.com",
  'img-src': "'self' data:",
  'media-src': "'self'",
  'connect-src': "'self'",
  'object-src': "'none'",
  'base-uri': "'none'",
  'form-action': "'self'",
};
const join = (d: Record<string, string>) => Object.entries(d).map(([k, v]) => `${k} ${v}`).join('; ');

/** For the <meta> tag: works on any host, but browsers ignore frame-ancestors there. */
export const META_CSP = join(directives);

export const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': join({ ...directives, 'frame-ancestors': "'none'" }),
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(self), geolocation=(), payment=(), usb=(), browsing-topics=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=31536000',
};
