import fs from 'node:fs';
import path from 'node:path';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { allowedOrigins, BACKEND_ROOT, env, isProd } from './config/env.js';
import { one } from './config/db.js';
import * as pub from './controllers/publicController.js';
import { csrfGuard } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { globalLimit } from './middleware/rateLimit.js';
import { api } from './routes/index.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", 'https://checkout.razorpay.com'],
          frameSrc: ['https://api.razorpay.com', 'https://checkout.razorpay.com'],
          connectSrc: ["'self'", 'https://*.razorpay.com'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://*.razorpay.com'],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: isProd ? [] : null,
        },
      },
      // Checkout opens bank pages in a popup; scan tokens must not leak through Referer.
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      referrerPolicy: { policy: 'strict-origin' },
    }),
  );
  app.use(compression());

  app.get('/api/health', async (_req, res) => {
    await one('SELECT 1 AS ok');
    res.json({ status: 'ok' });
  });

  // Before the JSON parser and CSRF guard: signed by Razorpay over the raw bytes, and sent without cookies.
  app.post('/api/v1/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }), pub.webhook);

  app.use('/api', globalLimit, cors({ origin: [...allowedOrigins], credentials: true, exposedHeaders: ['Content-Disposition'], maxAge: 600 }), cookieParser(), express.json({ limit: '50kb' }), csrfGuard, (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  app.use('/api/v1', api);
  app.use('/api', notFoundHandler);

  // In production one server delivers both the API and the built site.
  const dist = path.resolve(BACKEND_ROOT, '../frontend/dist');
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(dist, { index: false }));
    app.get('/{*page}', (_req, res) => res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: dist }));
  }
  app.use(errorHandler);
  return app;
}
