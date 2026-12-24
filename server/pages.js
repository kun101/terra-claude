import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { dataUrl, matchRoute } from '../src/lib/routes.js';
import { listProducts } from './api.js';
import { pageData, searchIndex } from './page-data.js';
import { CachedBody } from './respond.js';

const HTML = { type: 'text/html; charset=utf-8', cacheControl: 'no-cache' };
const JSON_DATA = { type: 'application/json; charset=utf-8', cacheControl: 'no-cache' };
const CATEGORIES = new Set(listProducts().map((product) => product.category));
const SLUGS = new Set(listProducts().map((product) => product.slug));
// Review ages ("2 months ago") move with the clock, so product pages are rendered again after a while.
const PRODUCT_MAX_AGE_MS = 10 * 60 * 1000;

const PAGE_MODULES = {
  home: 'src/pages/Home.jsx',
  shop: 'src/pages/Shop.jsx',
  product: 'src/pages/Product.jsx',
  cart: 'src/pages/Cart.jsx',
  notfound: 'src/pages/NotFound.jsx',
};

const embedJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

/** Renders pages on the server and keeps the finished responses. There is one cached entry per distinct page. */
export class Pages {
  constructor(dist, template, manifest, renderer) {
    this.dist = dist;
    this.manifest = manifest;
    this.template = template;
    this.renderer = renderer;
    this.cache = new Map();
  }

  static async load(root) {
    const dist = path.join(root, 'dist');
    const template = path.join(dist, 'index.html');
    const renderer = path.join(root, 'dist-server', 'entry-server.js');
    // Without a build (`npm run dev`) only the page data is available.
    if (!fs.existsSync(template) || !fs.existsSync(renderer)) return new Pages();
    const manifest = JSON.parse(fs.readFileSync(path.join(dist, '.vite', 'manifest.json'), 'utf8'));
    return new Pages(dist, fs.readFileSync(template, 'utf8'), manifest, await import(pathToFileURL(renderer).href));
  }

  /** URLs of a page's own chunk and everything it imports, to be loaded together with the entry. */
  modules(page) {
    const files = new Set();
    const visit = (key) => {
      const chunk = this.manifest[key];
      if (!chunk || chunk.isEntry || files.has(chunk.file)) return;
      files.add(chunk.file);
      chunk.imports?.forEach(visit);
    };
    visit(PAGE_MODULES[page]);
    return [...files].map((file) => `'/${file}'`).join();
  }

  styles(page) {
    const source = PAGE_MODULES[page].replace(/jsx$/, 'css');
    const { file } = Object.values(this.manifest).find((entry) => entry.src?.endsWith(source));
    return fs.readFileSync(path.join(this.dist, file), 'utf8').trim();
  }

  html(pathname, search, now) {
    const route = matchRoute(pathname);
    const data = pageData(route, now);
    const body = this.renderer.render({ pathname, search, data });
    return this.template
      .replace('/*page-styles*/', () => this.styles(route.page))
      .replace('/*page-modules*/', () => this.modules(route.page))
      .replace('<!--app-->', () => body)
      .replace('<!--page-data-->', () => embedJson(data));
  }

  cached(key, maxAge, options, build) {
    const existing = this.cache.get(key);
    if (existing && Date.now() < existing.expires) return existing.entry;
    const entry = new CachedBody(build(), options);
    this.cache.set(key, { entry, expires: Date.now() + maxAge });
    return entry;
  }

  /** The HTML for any URL, or null when there is no build. Everything that does not match a page renders the 404 page. */
  page(url) {
    if (!this.renderer) return null;
    const [rawPath, query = ''] = url.split('?', 2);
    const route = matchRoute(rawPath);
    if (route.page === 'product') {
      const known = SLUGS.has(route.slug);
      const pathname = `/product/${known ? route.slug : '-'}`;
      return this.cached(pathname, known ? PRODUCT_MAX_AGE_MS : Infinity, HTML, () =>
        this.html(pathname, '', new Date()),
      );
    }
    if (route.page === 'shop') {
      const category = new URLSearchParams(query).get('category');
      const search = CATEGORIES.has(category) ? `?category=${category}` : '';
      return this.cached(`/shop${search}`, Infinity, HTML, () => this.html('/shop', search));
    }
    const pathname = { home: '/', cart: '/cart', notfound: '/404' }[route.page];
    return this.cached(pathname, Infinity, HTML, () => this.html(pathname, ''));
  }

  /** The JSON behind a page, for client-side navigation. Returns null for unknown URLs. */
  data(url) {
    const match = /^\/_data\/(home|shop|search|product\/([a-z0-9-]+))\.json$/.exec(url);
    if (!match) return null;
    if (match[1] === 'search') {
      return this.cached(url, Infinity, JSON_DATA, () => JSON.stringify(searchIndex));
    }
    const route = match[2] ? { page: 'product', slug: match[2] } : { page: match[1] };
    if (route.slug && !SLUGS.has(route.slug)) return null;
    return this.cached(url, route.slug ? PRODUCT_MAX_AGE_MS : Infinity, JSON_DATA, () =>
      JSON.stringify(pageData(route, new Date())),
    );
  }

  /** Render and compress every page in the background, most visited first. */
  async warm() {
    if (!this.renderer) return;
    const products = [...SLUGS].map((slug) => `/product/${slug}`);
    for (const url of ['/', '/shop', '/product/terracotta-vessel', '/cart', '/404', ...products]) {
      await this.page(url).warm();
      const json = dataUrl(matchRoute(url));
      if (json) await this.data(json).warm();
    }
    await this.data('/_data/search.json').warm();
  }
}
