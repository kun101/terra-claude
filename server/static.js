import fs from 'node:fs';
import path from 'node:path';
import { CachedBody } from './respond.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const IMMUTABLE = 'public, max-age=31536000, immutable';
const ONE_DAY = 'public, max-age=86400, stale-while-revalidate=604800';

/**
 * Indexes the build output once at startup and serves files from memory. Lookups only ever hit paths that
 * existed in `root`, so there is no path traversal surface. Files are read lazily, on first request.
 */
export class StaticFiles {
  constructor(root) {
    this.root = root;
    this.files = new Map();
    this.entries = new Map();
    if (fs.existsSync(root)) this.index(root, '');
    // The page template is not a page; server/pages.js renders it.
    this.files.delete('/index.html');
  }

  index(directory, prefix) {
    for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
      if (item.name.startsWith('.')) continue;
      const url = `${prefix}/${item.name}`;
      const file = path.join(directory, item.name);
      if (item.isDirectory()) this.index(file, url);
      else if (TYPES[path.extname(item.name).toLowerCase()]) this.files.set(url, file);
    }
  }

  get(url) {
    const cached = this.entries.get(url);
    if (cached) return cached;
    const file = this.files.get(url);
    if (!file) return null;
    const type = TYPES[path.extname(file).toLowerCase()];
    // Vite fingerprints everything in /assets/; other public files keep stable names and revalidate.
    const cacheControl = url.startsWith('/assets/') ? IMMUTABLE : ONE_DAY;
    const entry = new CachedBody(fs.readFileSync(file), { type, cacheControl });
    this.entries.set(url, entry);
    return entry;
  }

  /** Compress every text asset in the background so the first visitor does not wait for brotli. */
  async warm() {
    for (const url of this.files.keys()) {
      if (/\.(?:js|css|html|svg|json)$/.test(url)) await this.get(url).warm();
    }
  }
}
