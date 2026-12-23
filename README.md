# Terra & Kiln

A self-contained e-commerce storefront for a fictional handcrafted ceramics studio. This repository is the
baseline target for a mobile web performance optimization benchmark: it is intentionally complete and polished,
with realistic performance costs in the payload, JavaScript and animation of the page.

## Quick start

Requires Node.js 22+.

```bash
npm ci
npm run build
PORT=3000 npm start
```

On Windows PowerShell:

```powershell
npm ci
npm run build
$env:PORT=3000; npm start
```

The server defaults to port 3000 when `PORT` is unset. Everything – HTML, JS, CSS, fonts, images, vendor scripts
and the JSON API – is served by the single Express process, with no runtime network fetches or external services.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | API on :3000 + Vite dev server on :5173 |
| `npm run build` | Production build into `dist/` (unminified, single bundle) |
| `npm start` | Serve `dist/` and `/api` on `PORT` |
| `npm test` | Playwright smoke tests (run `npm run build` first) |
| `npm run perf -- --runs 3` | Mobile Lighthouse 13 · Home/Shop/Product + Puppeteer INP at 4× CPU |
| `npm run assets` | Regenerate deterministic PNGs in `public/images/` |
| `npm run data` | Regenerate `server/data/products.json` and `reviews.json` |

Set `CHROME_PATH` to point the performance harness at a specific Chrome/Chromium binary. `npm run perf` starts its
own production server on port 3210 unless `PERF_URL` is provided.

## Structure

```
server/            Express 5 app, JSON API, deterministic seed data
src/               React 19 + React Router 7 client
  components/      Header, footer, promo, cards, stars
  context/         Top-level store context (catalog, carousel, newsletter, cart)
  lib/             API helpers, fuzzy search/recommendations, similarity
  pages/           Home, Shop, Product, Cart, 404
public/            Images, self-hosted TTFs, analytics + chat vendor scripts
tools/             Deterministic asset and seed-data generators
tests/e2e/         Playwright smoke suite
scripts/           Perf harness, protected-file check, dev runner
```

## Routes

- `/` — promo banner, full-bleed hero, featured carousel, new arrivals, pairings, testimonials, newsletter
- `/shop` — 48-piece catalog with search (including typo suggestions), category filters and sorting
- `/product/:slug` — primary item `terracotta-vessel`; price history chart, room preview, reviews, related pieces
- `/cart` — localStorage basket, quantities, `TERRA10` promo code, purchase analytics event
- `*` — styled 404 fallback

## JSON API

- `GET /api/config`
- `GET /api/products?category=&q=&sort=` → `{ products, total }`
- `GET /api/products/:slug` → product + reviews + 4 related + 12-month price history
- `GET /api/testimonials`
- `POST /api/newsletter`
- `POST /api/collect` → `204`

## Benchmark baseline

The committed seed data is deterministic: 48 products, 12 per category, with 2,513 reviews, and 52 procedural PNGs
(48 product renders, hero, room preview, collection header, logo). The app intentionally ships an unminified
single bundle with Bootstrap, Font Awesome, Chart.js, lodash, all moment locales and core-js, two uncompressed
TTF fonts without `font-display`, and no compression or caching headers.

Baseline characteristics expected on the benchmark's mobile profile:

- CLS ≈ 0.163 on Home, Shop and Product, with < 0.02 spread across runs (promo banner revealed after fonts settle).
- INP ≥ 250 ms on the Home, Shop and Product flows at 4× CPU slowdown.
- Large above-the-fold images and generous first-visit bytes by design.

See `AGENTS.md` (identical to `CLAUDE.md`) for the scoring weights, hard validity gates, protected files and the
explicit list of allowed optimizations.
