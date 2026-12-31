import path from 'node:path';
import express, { Router } from 'express';
import { SITE_HEADERS } from '../../shared/siteHeaders';

/**
 * The built website (frontend/dist): its files, and index.html for every page address. Serving it here
 * means that the pages have their security headers wherever the portal is hosted.
 */
export function siteRouter(dir: string): Router {
  const router = Router();
  const index = path.join(dir, 'index.html');
  router.use((_req, res, next) => {
    res.set(SITE_HEADERS);
    next();
  });
  router.use(
    express.static(dir, {
      index: false,
      redirect: false,
      cacheControl: false,
      setHeaders: (res, file) => {
        const [folder] = path.relative(dir, file).split(path.sep);
        // Files in assets/ have a new name whenever they change; index.html must always be fresh.
        const cache = folder === 'assets' ? 'public, max-age=31536000, immutable' : file === index ? 'no-cache' : 'public, max-age=2592000';
        res.setHeader('Cache-Control', cache);
      },
    }),
  );
  router.get('*', (req, res, next) => {
    if (/\.[^/]*$/.test(req.path)) return next(); // a missing or hidden file, not a page
    res.sendFile(index, { cacheControl: false, headers: { 'Cache-Control': 'no-cache' } });
  });
  return router;
}
