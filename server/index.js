import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { api, directApiEntry, warmApi } from './api.js';
import { sendCached } from './respond.js';
import { StaticFiles } from './static.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 3000);

const files = new StaticFiles(DIST);

const app = express();
app.disable('x-powered-by');

app.use(express.json({ limit: '256kb' }));
app.use(express.urlencoded({ extended: false }));

app.get('/healthz', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, uptime: process.uptime() });
});

app.use('/api', api);

if (!files.get('/index.html')) {
  console.warn('[terra] dist/index.html not found. Run `npm run build` before starting the production server.');
}

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const entry = files.get(req.path) || files.get('/index.html');
  if (!entry) {
    res.status(503).type('text/plain').send('Build output not found. Run `npm run build` first.');
    return;
  }
  sendCached(req, res, entry);
});

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON body' });
    return;
  }
  console.error('[terra] unhandled error', err);
  res.status(500).json({ error: 'Internal server error' });
});

const server = http.createServer((req, res) => {
  // Cached responses need no routing, body parsing or serialisation, so they skip the Express stack.
  if (req.method === 'GET') {
    const entry = directApiEntry(req.url) || files.get(req.url);
    if (entry) {
      sendCached(req, res, entry);
      return;
    }
  }
  app(req, res);
});

server.keepAliveTimeout = 65_000;

server.listen(PORT, () => {
  console.log(`[terra] Terra & Kiln listening on http://localhost:${PORT}`);
  Promise.all([warmApi(), files.warm()]).catch((error) => console.error('[terra] cache warm-up failed', error));
});
