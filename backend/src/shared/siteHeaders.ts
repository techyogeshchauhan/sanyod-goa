/**
 * Security headers of the website's own pages, sent by the API when it serves the built site
 * (modules/site) and by `vite preview`. The API's JSON answers have their own (helmet, app.ts).
 *
 * The content security policy names everything a page may load. A new outside host (video, audio, map,
 * font, picture, analytics) must be added here, otherwise browsers block it.
 */
const CONTENT_SECURITY_POLICY: Record<string, string[]> = {
  'default-src': ["'self'"],
  // The hash is the onload attribute of the font link in index.html, the only inline script (site.test.ts checks it).
  // YouTube: only the two files of its player interface (components/videos), not the whole site.
  'script-src': [
    "'self'",
    "'unsafe-hashes'",
    "'sha256-1jAmyYXcRq6zFldLe/GCgIDJBiOONdXjTLgEFMDnDSM='",
    'https://www.youtube.com/iframe_api',
    'https://www.youtube.com/s/player/',
  ],
  // SweetAlert2 and the personality test write their own styles.
  'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
  // blob: previews of a chosen file; i.ytimg.com: video thumbnails.
  'img-src': ["'self'", 'data:', 'blob:', 'https://images.unsplash.com', 'https://i.ytimg.com'],
  'frame-src': ["'self'", 'https://www.youtube.com', 'https://www.youtube-nocookie.com', 'https://www.google.com'],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  // No other website may show these pages inside its own.
  'frame-ancestors': ["'none'"],
};

export const SITE_HEADERS: Record<string, string> = {
  'Content-Security-Policy': Object.entries(CONTENT_SECURITY_POLICY)
    .map(([name, sources]) => `${name} ${sources.join(' ')}`)
    .join('; '),
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  // Not no-referrer: YouTube refuses to play embedded videos without it.
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  // Browsers use HTTPS only, for a year. Not for subdomains: some may not have a certificate.
  'Strict-Transport-Security': 'max-age=31536000',
};
