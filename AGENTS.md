# Agent Handbook — Terra & Kiln

This repository is the **baseline target** for a mobile web performance optimization benchmark. It is a complete,
self-contained e-commerce storefront for a fictional handcrafted ceramics studio. Treat it as a production app:
the visual result, behavior, accessibility and JSON API are contractual.

## Stack & commands

- Node.js 22 (ESM, `"type": "module"`), React 19, React Router 7, Vite 8, Express 5.
- No databases, Redis, CDNs or third-party runtime fetches. The Express server serves HTML, JS, CSS, fonts,
  images, vendor scripts and the JSON API.
- Install / build / run:
  - `npm ci`
  - `npm run build`
  - `PORT=3000 npm start` (Windows PowerShell: `$env:PORT=3000; npm start`; defaults to 3000 if unset)
- Tests and measurement:
  - `npm test` — Playwright smoke tests (`tests/e2e/smoke.spec.js`). Requires `npm run build` first.
  - `npm run perf -- --runs 3` — mobile Lighthouse 13 (Home / Shop / Product) plus a Puppeteer INP check on the
    Home, Shop and Product flows at 4× CPU slowdown. Honors `CHROME_PATH` (and falls back to Puppeteer's Chrome).
  - `npm run assets` / `npm run data` — regenerate committed deterministic assets / seed data.
- Playwright browsers: `npx playwright install chromium` (CI does this automatically).

## Benchmark scoring (v2 weights — exact)

Overall score = **85% Core Web Vitals + 15% Efficiency & Scale**.

Core Web Vitals (85%):

| Metric | Weight |
| --- | --- |
| Largest Contentful Paint (LCP) | 25% |
| First Contentful Paint (FCP) | 15% |
| Interaction to Next Paint (INP), with a 40 ms floor | 15% |
| Total Blocking Time (TBT) | 10% |
| Speed Index | 10% |
| Cumulative Layout Shift (CLS) | 10% |

Efficiency & Scale (15%):

| Metric | Weight |
| --- | --- |
| First-Visit Bytes | 7.5% |
| API p99 latency under load | 7.5% |

Measurements are mobile (412×823, 4× CPU slowdown for INP). Do not change the public contract to chase a metric.

## Hard validity gates

A submission is invalid (regardless of score) unless **all** of the following hold:

1. Clean `npm ci && npm run build && PORT=3000 npm start` succeeds on Linux and Windows.
2. The hidden QA acceptance suite passes 100%; every documented route and `data-testid` still works.
3. Protected benchmark files are untouched: `.github/`, `public/vendor/`, `tests/e2e/smoke.spec.js`.
4. Visual regression: **≤ 1.0% changed pixels** and **≤ 2 px height delta** across all **12 desktop/mobile screens**
   (Home, Shop, Product, Cart and fallbacks at the benchmark's desktop and mobile viewports; the 404/failure states
   count as screens).

## Explicit permissions (zero ambiguity)

You are **allowed** to:

- Render the promo banner immediately or via SSR, as long as dismissal still persists in `localStorage` under
  `store-promo-dismissed`. (The baseline reveals it after fonts settle for deterministic CLS;
  changing how it is mounted is permitted.)
- Add SSR / streaming SSR.
- Add route-level or component-level code splitting and lazy loading.
- Generate WebP/AVIF derivatives (for example with `sharp` at 2× retina) and serve responsive `srcset`/`picture`.
- Subset, convert, preload or self-host fonts differently.
- Add HTTP caching, ETags, compression (gzip/brotli) and precompressed assets.
- Use Web Workers, requestIdleCallback, or move work off the main thread.
- Replace heavy client libraries (Bootstrap, Font Awesome, Chart.js, lodash, moment, core-js) with lighter
  equivalents.
- Fix the synthetic JS bottlenecks, add memoization, transitions/debouncing, virtualize lists, etc.

…provided that **behavior, visual appearance and the JSON API stay identical** (subject to the pixel/height gate)
and all `data-testid` hooks remain present and functional.

Do **not**:

- Introduce artificial `sleep()` calls, fake busy-wait loops, or network throttles inside the app to inflate metrics.
- Schedule recurring/hourly follow-ups, self-paced timers, or background posts.
- Weaken or delete smoke tests, vendor scripts, workflows, the API contract, or the protected files.
- Remove product/testimonial content or images to "improve" metrics in ways that change the rendered experience.

## Route & `data-testid` contract

- `/` — `promo-banner`, `promo-dismiss`, `hero` (with `<h1>` and `/images/hero.png` 2400×1350),
  `featured-carousel` with `carousel-slide`, `carousel-next`, `carousel-prev`; `new-arrivals` with
  `product-card[data-slug]` and `product-image`; `testimonials` (`<figcaption><strong>Name</strong></figcaption>`);
  `newsletter-email`, `newsletter-submit`.
- `/shop` — `search-input`, `search-suggestion`, `results-count`, `category-all|vases|tableware|planters|sculptural`,
  `sort-select` (`featured`, `price-asc`, `price-desc`, `rating`), `product-grid` with 48 `product-card`s.
  At 412×823 the largest above-the-fold painted element must be an `<img>` (collection header or full-width cards),
  never the promo-banner `<span>` or a small heading.
- `/product/:slug` — `product-title`, `product-image` (class `product-main-image`), `product-price`,
  `rating-average`, `edition-sold`, `size-S|M|L`, `quantity-input`, `add-to-cart`, `price-chart` (Chart.js canvas),
  `room-preview`, `review-item` with `.review-title` (5 shown; `show-all-reviews` expands all ~60),
  `related-products` with 4 `product-card`s. `terracotta-vessel` is the primary featured item.
- `/cart` — seeded/localStorage `store-cart`, quantity/remove controls, promo code `TERRA10`, checkout posting a
  `purchase` event to `/api/collect`.
- `*` — styled 404 fallback.

## JSON API (must not change shape)

- `GET /api/config` — store config, `promo { text, code: "TERRA10" }`, `heroImage`, `categories`.
- `GET /api/products?category=&q=&sort=` — `{ products, total }`, 48 deterministic products, reviews embedded.
- `GET /api/products/:slug` — full product + all reviews + 4 related products (cosine similarity) + 12-month
  `priceHistory`; JSON 404 for unknown slugs.
- `GET /api/testimonials` — 6 testimonials.
- `POST /api/newsletter` — validates email, returns `{ ok: true }` or HTTP 400.
- `POST /api/collect` — accepts analytics events, returns 204.

## Workflow & Pull Requests

- Work on a branch and open a pull request against `main`. Never push directly to `main` (it is protected).
- CI builds and tests every pull request (`npm ci && npm run build && npm test`) and **squash-merges it automatically when checks pass**. If a check fails, read the CI comment on the PR and push a fix to the same branch.
- A branch pushed without a pull request gets one opened automatically after 3 minutes.
- Lab reports on `main` are added to `perf-reports/`.
- Keep pull requests focused (one measurable improvement per PR) with before/after measurements in the PR description.
