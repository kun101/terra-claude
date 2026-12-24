import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import { CachedBody, FAST_QUALITY, sendCached } from './respond.js';

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');

function readData() {
  const products = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'products.json'), 'utf8'));
  const reviews = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'reviews.json'), 'utf8'));
  return { products, reviews };
}

// The seed data ships with the build and never changes while the server runs, so it is parsed and indexed once.
const { products: PRODUCTS, reviews: REVIEWS } = readData();
const PRODUCTS_BY_SLUG = new Map(PRODUCTS.map((product) => [product.slug, product]));
const REVIEWS_BY_SLUG = new Map(PRODUCTS.map((product) => [product.slug, []]));
for (const review of REVIEWS) REVIEWS_BY_SLUG.get(review.productSlug)?.push(review);

const CATEGORIES = [
  { id: 'vases', label: 'Vases', image: '/images/products/terracotta-vessel.png' },
  { id: 'tableware', label: 'Tableware', image: '/images/products/speckled-breakfast-bowl.png' },
  { id: 'planters', label: 'Planters', image: '/images/products/terra-cylinder-planter.png' },
  { id: 'sculptural', label: 'Sculptural', image: '/images/products/cairn-object.png' },
];

export const TESTIMONIALS = [
  {
    id: 't1',
    name: 'Mara Ellison',
    location: 'Portland, OR',
    quote:
      'I have slowly replaced most of my cupboard with pieces from this studio. Everything feels considered, from the weight in your hand to the way the glaze catches the light.',
    rating: 5,
    productSlug: 'speckled-breakfast-bowl',
  },
  {
    id: 't2',
    name: 'Devon Park',
    location: 'Austin, TX',
    quote:
      'The terracotta vessel was my first purchase and it is still the piece guests ask about. It manages to be both sculptural and useful, which is rare.',
    rating: 5,
    productSlug: 'terracotta-vessel',
  },
  {
    id: 't3',
    name: 'Priya Raman',
    location: 'Chicago, IL',
    quote:
      'Packaging was thoughtful, shipping was quick, and the mug feels like it was made for my hand. I have already ordered two more as gifts.',
    rating: 5,
    productSlug: 'hearth-mug',
  },
  {
    id: 't4',
    name: 'Jonah Fields',
    location: 'Asheville, NC',
    quote:
      'There is a quiet confidence in this work. Nothing is over-decorated; the form and the clay do the talking. My planter has aged beautifully on the porch.',
    rating: 5,
    productSlug: 'mossy-footed-planter',
  },
  {
    id: 't5',
    name: 'Clara Whitmore',
    location: 'Brooklyn, NY',
    quote:
      'I bought a serving platter for a dinner party and ended up using it every day since. It cleans up easily and still looks like an heirloom.',
    rating: 4,
    productSlug: 'fig-and-ash-serving-platter',
  },
  {
    id: 't6',
    name: 'Elliot Sato',
    location: 'Seattle, WA',
    quote:
      'Small-batch means small differences, and that is exactly what I wanted. The two bud vases I ordered are clearly siblings, not copies.',
    rating: 5,
    productSlug: 'sandstone-bud-vase',
  },
];

const CONFIG = {
  store: {
    name: 'Terra & Kiln',
    tagline: 'Hand-thrown stoneware from a small coastal studio',
    currency: 'USD',
    freeShippingThreshold: 75,
    studio: 'Kiln House, Mendocino Coast',
    hours: 'Studio visits by appointment, Thu–Sat',
  },
  promo: {
    text: 'Free studio shipping over $75 · Use code TERRA10 for 10% off your first order',
    code: 'TERRA10',
  },
  heroImage: '/images/hero.png',
  collectionImage: '/images/collection-header.png',
  categories: CATEGORIES,
  announcement: 'New autumn glaze run is live — small batches only.',
};

function tokenVector(product) {
  const weights = new Map();
  const add = (token, weight) => {
    if (!token) return;
    weights.set(token, (weights.get(token) || 0) + weight);
  };
  add(`category:${product.category}`, 1.4);
  add(`color:${product.colorway}`, 0.9);
  for (const tag of product.tags) add(`tag:${tag}`, 1);
  if (product.materials) {
    add(`clay:${product.materials.clay}`, 0.8);
    add(`glaze:${product.materials.glaze}`, 0.8);
    add(`finish:${product.materials.finish}`, 0.5);
  }
  add(`price:${Math.round(product.price / 40)}`, 0.4);
  return weights;
}

function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const value of a.values()) na += value * value;
  for (const value of b.values()) nb += value * value;
  for (const [key, value] of a) {
    const other = b.get(key);
    if (other) dot += value * other;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function buildRelated(product, products) {
  const base = tokenVector(product);
  return products
    .filter((candidate) => candidate.slug !== product.slug)
    .map((candidate) => ({
      product: candidate,
      score:
        cosine(base, tokenVector(candidate)) +
        (candidate.category === product.category ? 0.12 : 0) +
        (candidate.rating >= 4.6 ? 0.04 : 0),
    }))
    .sort((a, b) => b.score - a.score || a.product.slug.localeCompare(b.product.slug))
    .slice(0, 4)
    .map(({ product: candidate }) => ({
      slug: candidate.slug,
      name: candidate.name,
      category: candidate.category,
      price: candidate.price,
      rating: candidate.rating,
      reviewCount: candidate.reviewCount,
      image: candidate.image,
      badge: candidate.badge,
      shortDescription: candidate.shortDescription,
    }));
}

function hashSlug(slug) {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i += 1) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildPriceHistory(product) {
  const seed = hashSlug(product.slug);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return months.map((label, index) => {
    const wobble = Math.sin((seed % 97) * 0.37 + index * 0.9) * 0.055;
    const drift = (index - 6) * 0.004;
    const price = Math.round(product.price * (1 + wobble + drift));
    const demand = Math.round(38 + Math.abs(Math.sin(seed * 0.011 + index * 0.68)) * 46 + (index > 8 ? 8 : 0));
    return { month: `2025-${String(index + 1).padStart(2, '0')}`, label, price, demand };
  });
}

function normalizeQuery(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

const HAYSTACKS = new Map(
  PRODUCTS.map((product) => [
    product.slug,
    [
      product.name,
      product.categoryLabel,
      product.shortDescription,
      product.description,
      product.tags.join(' '),
      product.materials.clay,
      product.materials.glaze,
      product.colorway,
    ]
      .join(' ')
      .toLowerCase(),
  ]),
);

function matchesQuery(product, query) {
  if (!query) return true;
  const haystack = HAYSTACKS.get(product.slug);
  return query
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => haystack.includes(token));
}

const SORTS = {
  'price-asc': (a, b) => a.price - b.price || a.slug.localeCompare(b.slug),
  'price-desc': (a, b) => b.price - a.price || a.slug.localeCompare(b.slug),
  rating: (a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount,
  featured: (a, b) =>
    (b.featured ? 1 : 0) - (a.featured ? 1 : 0) ||
    (a.featuredRank ?? 999) - (b.featuredRank ?? 999) ||
    a.slug.localeCompare(b.slug),
};

export function listProducts({ category = '', query = '', sort = 'featured' } = {}) {
  return PRODUCTS.filter((product) => {
    if (category && category !== 'all' && product.category !== category) return false;
    return matchesQuery(product, query);
  }).sort(Object.hasOwn(SORTS, sort) ? SORTS[sort] : SORTS.featured);
}

export function reviewsFor(slug) {
  return REVIEWS_BY_SLUG.get(slug);
}

export function productDetail(slug) {
  const product = PRODUCTS_BY_SLUG.get(slug);
  if (!product) return null;
  return {
    ...product,
    reviews: REVIEWS_BY_SLUG.get(slug)
      .slice()
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    related: buildRelated(product, PRODUCTS),
    priceHistory: buildPriceHistory(product),
  };
}

const JSON_OPTIONS = { type: 'application/json; charset=utf-8', cacheControl: 'no-cache' };
const responses = new Map();
const MAX_LIST_RESPONSES = 64;
let listResponses = 0;

/** Serialises a response once per key; later requests reuse the same bytes, ETag and compressed variants. */
function cachedJson(key, build, options = JSON_OPTIONS) {
  let entry = responses.get(key);
  if (!entry) {
    entry = new CachedBody(build(), options);
    responses.set(key, entry);
  }
  return entry;
}

const productJson = new Map();
function productWithReviewsJson(product) {
  let json = productJson.get(product.slug);
  if (!json) {
    json = JSON.stringify({ ...product, reviews: REVIEWS_BY_SLUG.get(product.slug) });
    productJson.set(product.slug, json);
  }
  return json;
}

function productListEntry(params) {
  const products = listProducts(params);
  // Different queries often resolve to the same list, so the cache is keyed by the result, not the input.
  const key = `list:${products.map((product) => product.slug).join()}`;
  if (!responses.has(key)) {
    if (listResponses >= MAX_LIST_RESPONSES) {
      for (const cached of responses.keys()) {
        if (cached.startsWith('list:') && cached !== DEFAULT_LIST_KEY) {
          responses.delete(cached);
          listResponses -= 1;
          break;
        }
      }
    }
    listResponses += 1;
  }
  return cachedJson(
    key,
    () => `{"products":[${products.map(productWithReviewsJson).join()}],"total":${products.length}}`,
    // Over a megabyte, and not used by the site itself: not worth seconds of compression.
    { ...JSON_OPTIONS, quality: FAST_QUALITY },
  );
}

const DEFAULT_LIST_KEY = `list:${listProducts().map((product) => product.slug).join()}`;

/** Entries for parameterless GET URLs, looked up before the request reaches Express. */
const direct = new Map();

export function directApiEntry(url) {
  return direct.get(url);
}

/** Serialises the common responses up front, and compresses the largest one. */
export async function warmApi() {
  direct.set('/api/config', cachedJson('config', () => JSON.stringify(CONFIG)));
  direct.set('/api/testimonials', cachedJson('testimonials', () => JSON.stringify({ testimonials: TESTIMONIALS })));
  direct.set('/api/products', productListEntry());
  for (const { slug } of PRODUCTS) direct.set(`/api/products/${slug}`, productEntry(slug));
  await direct.get('/api/products').encoded('br');
}

function productEntry(slug) {
  return cachedJson(`product:${slug}`, () => JSON.stringify(productDetail(slug)));
}

export const api = Router();

api.get('/config', (req, res) => {
  sendCached(req, res, cachedJson('config', () => JSON.stringify(CONFIG)));
});

api.get('/products', (req, res) => {
  sendCached(
    req,
    res,
    productListEntry({
      category: normalizeQuery(req.query.category),
      query: normalizeQuery(req.query.q),
      sort: String(req.query.sort || 'featured'),
    }),
  );
});

api.get('/products/:slug', (req, res) => {
  if (!PRODUCTS_BY_SLUG.has(req.params.slug)) {
    res.status(404).json({ error: 'Product not found', slug: req.params.slug });
    return;
  }
  sendCached(req, res, productEntry(req.params.slug));
});

api.get('/testimonials', (req, res) => {
  sendCached(req, res, cachedJson('testimonials', () => JSON.stringify({ testimonials: TESTIMONIALS })));
});

api.post('/newsletter', (req, res) => {
  const email = String(req.body?.email || '').trim();
  const valid = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email);
  if (!valid) {
    res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
    return;
  }
  res.json({ ok: true, email });
});

api.post('/collect', (req, res) => {
  res.status(204).end();
});

api.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});
