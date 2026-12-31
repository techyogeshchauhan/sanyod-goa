import { z } from 'zod';

/**
 * Import zod from here in shared and browser code. By default zod tries whether it may build code from
 * text; the website's security policy forbids that (siteHeaders.ts) and every try is reported in the
 * browser console. The server has no such policy and keeps the faster way.
 */
if ('document' in globalThis) z.config({ jitless: true });

export { z };
