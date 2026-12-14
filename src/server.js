import {processMail} from './mail.js';

import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { auth, identity } from './auth.js';
import { inquiries } from './inquiries.js';
import { rent } from './rent.js';
import { payments, handleStripeWebhook } from './payments.js';
import { generateRents } from './recurring.js';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { photos } from './photos.js';
import { listings } from './listings.js';
import { q } from './db.js';

export const app = express();

if (process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 1);
}

app.use(helmet({
  referrerPolicy: {
    policy: 'strict-origin-when-cross-origin'
  },
  contentSecurityPolicy: {
    directives: {
      upgradeInsecureRequests:
        process.env.NODE_ENV === 'production' ? [] : null,
      frameSrc: [
        "'self'",
        'https://www.google.com',
        'https://maps.google.com',
        'https://google.com'
      ],
      scriptSrc: [
        "'self'",
        'https://unpkg.com'
      ],
      styleSrc: [
        "'self'",
        'https://unpkg.com',
        "'unsafe-inline'"
      ],
      imgSrc: [
        "'self'",
        'data:',
        'blob:',
        'https://tile.openstreetmap.org',
        'https://unpkg.com'
      ],
    }
  }
}));

app.use('/api/listings', (req,res,next)=> req.method==='POST' && req.path==='/' ? express.json({limit:'7mb'})(req,res,next) : next());
app.post('/api/payments/stripe/webhook',express.raw({type:'application/json',limit:'128kb'}),handleStripeWebhook);
app.use(express.json({ limit: '32kb' }));

app.use('/api/auth', rateLimit({
  windowMs: 60000,
  limit: 30
}));

app.use('/api', identity);
app.use('/api/auth', auth);
app.use('/api', inquiries, rent);
app.use('/api/payments', payments);
app.use('/api/listings', photos, listings);

app.get('/api/health', async (req, res) => {
  await q('SELECT 1');
  res.json({ ok: true });
});

app.use('/api', (req, res) => {
  res.status(404).json({
    error: 'Endpoint not found'
  });
});

app.get('/architecture', (req,res) => res.sendFile(fileURLToPath(new URL('../docs/architecture.html', import.meta.url))));
app.get('/compare', (req,res) => res.sendFile(fileURLToPath(new URL('../docs/compare.html', import.meta.url))));
app.use(express.static(
  fileURLToPath(new URL('../public/', import.meta.url))
));

app.use((err, req, res, next) => {
  const status =
    err.code === '23505'
      ? 409
      : err.status || 500;

  if (status >= 500) {
    console.error(err.message);
  }

  res.status(status).json({
    error:
      status === 503 && err.message === 'Payment simulator disabled'
        ? 'Payments are unavailable. Use the fictional practice demo.'
        : status >= 500
        ? 'Server error'
        : err.code === '23505'
          ? 'Record already exists'
          : err.message
  });
});

if (
  process.argv[1] &&
  import.meta.url ===
    pathToFileURL(resolve(process.argv[1])).href
) {
  const port = process.env.PORT || 3000;

  app.listen(port, '0.0.0.0', () => {
    console.log('========================================');
    console.log('Balay server started successfully');
    console.log(`Local URL: http://localhost:${port}`);
    console.log(`Project Path: ${process.cwd()}`);
    console.log(`Architecture: http://localhost:${port}/architecture`);
    console.log(`Comparison: http://localhost:${port}/compare`);
    console.log('========================================');
  });

  async function notify() {
    try { await processMail(); }
    catch { console.error('Notification queue unavailable'); }
    finally { setTimeout(notify, 5000).unref(); }
  }
  notify();
  let busy = false;

  async function tick() {
    if (busy) return;

    busy = true;

    try {
      await generateRents();
    } catch (e) {
      console.error(
        'Rent generation:',
        e.code || e.message
      );
    } finally {
      busy = false;
    }
  }

  tick();
  setInterval(tick, 60000).unref();
}
