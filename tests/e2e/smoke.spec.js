import { expect, test } from '@playwright/test';

const CATEGORY_FILTERS = ['all', 'vases', 'tableware', 'planters', 'sculptural'];

function parseMoney(text) {
  return Number(String(text).replace(/[^0-9.]/g, ''));
}

function cartSeed(overrides = {}) {
  return {
    id: 'terracotta-vessel-M',
    slug: 'terracotta-vessel',
    name: 'Terracotta Vessel',
    image: '/images/products/terracotta-vessel.png',
    size: 'M',
    price: 135,
    quantity: 1,
    ...overrides,
  };
}

async function seedCart(page, items) {
  await page.addInitScript((cartItems) => {
    window.localStorage.setItem('store-cart', JSON.stringify(cartItems));
  }, items);
}

test.describe('JSON API contract', () => {
  test('config exposes store, promo, hero and categories', async ({ request }) => {
    const response = await request.get('/api/config');
    expect(response.ok()).toBeTruthy();
    const config = await response.json();
    expect(config.store.name).toBe('Terra & Kiln');
    expect(config.promo.code).toBe('TERRA10');
    expect(config.heroImage).toBe('/images/hero.png');
    expect(config.categories).toHaveLength(4);
    expect(config.categories.map((category) => category.id)).toEqual(CATEGORY_FILTERS.slice(1));
  });

  test('product list contains at least 48 seeded products with reviews', async ({ request }) => {
    const response = await request.get('/api/products');
    expect(response.ok()).toBeTruthy();
    const payload = await response.json();
    expect(payload.total).toBe(payload.products.length);
    expect(payload.products.length).toBeGreaterThanOrEqual(48);
    const featured = payload.products.find((product) => product.slug === 'terracotta-vessel');
    expect(featured).toBeTruthy();
    expect(featured.category).toBe('vases');
    expect(featured.reviews.length).toBeGreaterThanOrEqual(50);
    const totalReviews = payload.products.reduce((sum, product) => sum + (product.reviews?.length || 0), 0);
    expect(totalReviews).toBeGreaterThan(2300);
  });

  test('product list filters by category, query and sort', async ({ request }) => {
    const vases = await (await request.get('/api/products?category=vases')).json();
    expect(vases.total).toBe(12);
    expect(vases.products.every((product) => product.category === 'vases')).toBeTruthy();

    const query = await (await request.get('/api/products?q=terracotta')).json();
    expect(query.total).toBeGreaterThan(0);
    expect(query.total).toBeLessThan(48);

    const ascending = await (await request.get('/api/products?sort=price-asc')).json();
    const prices = ascending.products.map((product) => product.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));

    const descending = await (await request.get('/api/products?sort=price-desc')).json();
    const descendingPrices = descending.products.map((product) => product.price);
    expect(descendingPrices).toEqual([...descendingPrices].sort((a, b) => b - a));
  });

  test('product detail returns reviews, related pieces and price history', async ({ request }) => {
    const response = await request.get('/api/products/terracotta-vessel');
    expect(response.ok()).toBeTruthy();
    const product = await response.json();
    expect(product.slug).toBe('terracotta-vessel');
    expect(product.reviews.length).toBe(60);
    expect(product.related).toHaveLength(4);
    expect(product.related.some((item) => item.slug === product.slug)).toBeFalsy();
    expect(product.priceHistory).toHaveLength(12);
    expect(product.priceHistory.every((point) => point.price > 0 && point.demand >= 0)).toBeTruthy();
  });

  test('unknown product returns JSON 404', async ({ request }) => {
    const response = await request.get('/api/products/does-not-exist');
    expect(response.status()).toBe(404);
    const payload = await response.json();
    expect(payload.error).toBe('Product not found');
  });

  test('testimonials endpoint returns six entries', async ({ request }) => {
    const payload = await (await request.get('/api/testimonials')).json();
    expect(payload.testimonials).toHaveLength(6);
    expect(payload.testimonials[0]).toHaveProperty('name');
    expect(payload.testimonials[0]).toHaveProperty('quote');
    expect(payload.testimonials[0]).toHaveProperty('rating');
  });

  test('newsletter validates addresses', async ({ request }) => {
    const invalid = await request.post('/api/newsletter', { data: { email: 'not-an-email' } });
    expect(invalid.status()).toBe(400);
    expect((await invalid.json()).ok).toBeFalsy();

    const valid = await request.post('/api/newsletter', { data: { email: 'studio@example.com' } });
    expect(valid.ok()).toBeTruthy();
    expect(await valid.json()).toMatchObject({ ok: true });
  });

  test('collect accepts analytics events with 204', async ({ request }) => {
    for (const type of ['page_view', 'add_to_cart', 'purchase']) {
      const response = await request.post('/api/collect', { data: { type, payload: {} } });
      expect(response.status()).toBe(204);
    }
  });
});

test.describe('home', () => {
  test('renders promo, hero, carousel, arrivals, testimonials and newsletter', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('promo-banner')).toBeVisible();
    await expect(page.getByTestId('hero')).toBeVisible();
    await expect(page.getByTestId('hero').locator('h1')).toHaveText(/Objects for slow mornings/);
    await expect(page.getByTestId('hero').locator('img')).toBeVisible();
    await expect(page.getByTestId('featured-carousel')).toBeVisible();
    await expect(page.getByTestId('carousel-slide')).toHaveCount(5);
    await expect(page.getByTestId('new-arrivals').getByTestId('product-card')).toHaveCount(8);
    await expect(page.getByTestId('testimonials').locator('figure')).toHaveCount(6);
    expect(await page.getByTestId('testimonials').locator('figcaption strong').count()).toBe(6);
    await expect(page.getByTestId('newsletter-email')).toBeVisible();
    await expect(page.getByTestId('newsletter-submit')).toBeVisible();
  });

  test('promo banner dismisses and persists in localStorage', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('promo-banner')).toBeVisible();
    await page.getByTestId('promo-dismiss').click();
    await expect(page.getByTestId('promo-banner')).toHaveCount(0);
    expect(await page.evaluate(() => window.localStorage.getItem('store-promo-dismissed'))).toBe('1');
    await page.reload();
    await expect(page.getByTestId('promo-banner')).toHaveCount(0);
  });

  test('carousel next and previous move the track', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('carousel-slide')).toHaveCount(5);
    const track = page.locator('.carousel-track');
    await expect(track).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
    await page.getByTestId('carousel-next').click();
    await expect
      .poll(async () => page.locator('.carousel-track').evaluate((element) => element.style.transform))
      .toContain('translateX(-100%)');
    await page.getByTestId('carousel-prev').click();
    await expect
      .poll(async () => page.locator('.carousel-track').evaluate((element) => element.style.transform))
      .toContain('translateX(0%)');
  });

  test('hero and product renders load cleanly with valid dimensions', async ({ page }) => {
    await page.goto('/');
    const heroImage = page.getByTestId('hero').locator('img');
    await expect(heroImage).toBeVisible();
    await expect.poll(async () => heroImage.evaluate((image) => image.complete && image.naturalWidth > 0)).toBeTruthy();

    const product = page.getByTestId('new-arrivals').getByTestId('product-card').first();
    await product.scrollIntoViewIfNeeded();
    await expect
      .poll(async () => product.getByTestId('product-image').evaluate((image) => image.complete && image.naturalWidth > 0))
      .toBeTruthy();
  });

  test('newsletter submits successfully', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('newsletter-email').fill('maker@example.com');
    await page.getByTestId('newsletter-submit').click();
    await expect(page.getByTestId('newsletter-message')).toContainText(/on the list/i);
  });
});

test.describe('shop', () => {
  test('renders catalog, filters, search and sort controls', async ({ page }) => {
    await page.goto('/shop');
    await expect(page.getByTestId('product-grid')).toBeVisible();
    await expect(page.getByTestId('product-grid').getByTestId('product-card')).toHaveCount(48);
    await expect(page.getByTestId('results-count')).toContainText('48 pieces');
    await expect(page.getByTestId('search-input')).toBeVisible();
    await expect(page.getByTestId('search-suggestion')).toBeVisible();
    await expect(page.getByTestId('sort-select')).toBeVisible();
    for (const category of CATEGORY_FILTERS) {
      await expect(page.getByTestId(`category-${category}`)).toBeVisible();
    }
  });

  test('category filters narrow the grid', async ({ page }) => {
    await page.goto('/shop');
    await page.getByTestId('category-vases').click();
    await expect(page.getByTestId('product-grid').getByTestId('product-card')).toHaveCount(12);
    await expect(page.getByTestId('results-count')).toContainText('12 pieces');
    await page.getByTestId('category-tableware').click();
    await expect(page.getByTestId('product-grid').getByTestId('product-card')).toHaveCount(12);
    await page.getByTestId('category-all').click();
    await expect(page.getByTestId('product-grid').getByTestId('product-card')).toHaveCount(48);
  });

  test('search matches products and suggests corrections for typos', async ({ page }) => {
    await page.goto('/shop');
    await page.getByTestId('search-input').fill('terracotta');
    await expect(page.getByTestId('results-count')).not.toContainText('48 pieces');
    await expect.poll(async () => page.getByTestId('product-grid').getByTestId('product-card').count()).toBeGreaterThan(0);
    const count = await page.getByTestId('product-grid').getByTestId('product-card').count();
    expect(count).toBeLessThan(48);

    await page.getByTestId('search-input').fill('vaze');
    await expect(page.getByTestId('search-suggestion')).toContainText(/vase/i);
    await expect.poll(async () => page.getByTestId('product-grid').getByTestId('product-card').count()).toBeGreaterThan(0);
  });

  test('sorting by price reorders products', async ({ page }) => {
    await page.goto('/shop');
    await expect(page.getByTestId('product-grid').getByTestId('product-card')).toHaveCount(48);
    await page.getByTestId('sort-select').selectOption('price-asc');
    await expect
      .poll(async () =>
        page
          .getByTestId('product-grid')
          .getByTestId('product-card')
          .locator('.product-card-price')
          .evaluateAll((nodes) => nodes.map((node) => Number(node.textContent.replace(/[^0-9.]/g, '')))),
      )
      .toEqual(expect.arrayContaining([expect.any(Number)]));
    const prices = await page
      .getByTestId('product-grid')
      .getByTestId('product-card')
      .locator('.product-card-price')
      .evaluateAll((nodes) => nodes.map((node) => Number(node.textContent.replace(/[^0-9.]/g, ''))));
    expect(prices.length).toBe(48);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));

    await page.getByTestId('sort-select').selectOption('price-desc');
    const descending = await page
      .getByTestId('product-grid')
      .getByTestId('product-card')
      .locator('.product-card-price')
      .evaluateAll((nodes) => nodes.map((node) => Number(node.textContent.replace(/[^0-9.]/g, ''))));
    expect(descending).toEqual([...descending].sort((a, b) => b - a));
  });

  test('mobile above-the-fold LCP candidate is a large image, not the promo span', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 823 });
    await page.goto('/shop');
    await expect(page.getByTestId('promo-banner')).toBeVisible();
    await expect(page.locator('.collection-banner-image')).toBeVisible();
    await page.waitForTimeout(800);

    const imageBox = await page.locator('.collection-banner-image').boundingBox();
    const promoBox = await page.getByTestId('promo-banner').locator('span').boundingBox();
    expect(imageBox).not.toBeNull();
    expect(promoBox).not.toBeNull();
    expect(imageBox.y).toBeLessThan(823);
    expect(imageBox.width).toBeGreaterThanOrEqual(340);
    expect(imageBox.height).toBeGreaterThanOrEqual(255);
    expect(imageBox.width * imageBox.height).toBeGreaterThan(promoBox.width * promoBox.height * 3);
  });
});

test.describe('product detail', () => {
  test('renders core product details and media', async ({ page }) => {
    await page.goto('/product/terracotta-vessel');
    await expect(page.getByTestId('product-title')).toHaveText('Terracotta Vessel');
    const mainImage = page.locator('[data-testid="product-image"].product-main-image');
    await expect(mainImage).toBeVisible();
    await expect.poll(async () => mainImage.evaluate((image) => image.complete && image.naturalWidth > 0)).toBeTruthy();
    await expect(page.getByTestId('product-price')).toContainText('$');
    await expect(page.getByTestId('rating-average')).toHaveText('4.7');
    await expect(page.getByTestId('edition-sold')).toContainText('sold');
    await expect(page.getByTestId('size-S')).toBeVisible();
    await expect(page.getByTestId('size-M')).toBeVisible();
    await expect(page.getByTestId('size-L')).toBeVisible();
    await expect(page.getByTestId('quantity-input')).toHaveValue('1');
    await expect(page.getByTestId('add-to-cart')).toBeVisible();
    await expect(page.getByTestId('price-chart').locator('canvas')).toBeVisible();
    await page.getByTestId('room-preview').scrollIntoViewIfNeeded();
    await expect(page.getByTestId('room-preview')).toBeVisible();
  });

  test('reviews start at five and expand to the full set', async ({ page }) => {
    await page.goto('/product/terracotta-vessel');
    await expect(page.getByTestId('review-item')).toHaveCount(5);
    await expect(page.locator('[data-testid="review-item"] .review-title').first()).toBeVisible();
    await page.getByTestId('show-all-reviews').click();
    await expect(page.getByTestId('review-item')).toHaveCount(60);
    await expect(page.getByTestId('show-all-reviews')).toHaveCount(0);
  });

  test('size selection changes price and add-to-cart updates the basket', async ({ page }) => {
    await page.goto('/product/terracotta-vessel');
    await page.getByTestId('size-S').click();
    const basePrice = parseMoney(await page.getByTestId('product-price').innerText());
    await page.getByTestId('size-L').click();
    await expect.poll(async () => parseMoney(await page.getByTestId('product-price').innerText())).toBe(basePrice + 34);
    await page.getByTestId('quantity-input').fill('2');
    await page.getByTestId('add-to-cart').click();
    await expect(page.getByTestId('cart-count')).toHaveText('2');
    await expect(page.locator('.buy-note')).toContainText(/Added 2/);

    await page.getByTestId('cart-link').click();
    await expect(page.getByTestId('cart-item')).toHaveCount(1);
    await expect(page.getByTestId('cart-item')).toHaveAttribute('data-slug', 'terracotta-vessel');
    await expect(page.getByTestId('cart-item')).toContainText('Size L');
  });

  test('related products section has four cards', async ({ page }) => {
    await page.goto('/product/terracotta-vessel');
    await page.getByTestId('related-products').scrollIntoViewIfNeeded();
    await expect(page.getByTestId('related-products').getByTestId('product-card')).toHaveCount(4);
    await expect(page.getByTestId('related-products').getByTestId('product-image').first()).toBeVisible();
  });

  test('unknown slug shows a styled fallback', async ({ page }) => {
    await page.goto('/product/no-such-piece');
    await expect(page.locator('.product-missing h1')).toBeVisible();
    await expect(page.getByRole('link', { name: /back to the collection/i })).toBeVisible();
  });
});

test.describe('cart', () => {
  test('shows seeded line items and updates totals', async ({ page }) => {
    await seedCart(page, [cartSeed()]);
    await page.goto('/cart');
    await expect(page.getByTestId('cart-item')).toHaveCount(1);
    await expect(page.getByTestId('cart-total')).toHaveText('$135.00');

    await page.getByTestId('cart-quantity').fill('2');
    await expect(page.getByTestId('cart-total')).toHaveText('$270.00');
    await expect(page.getByTestId('cart-item')).toContainText('$270.00');

    await page.getByTestId('cart-remove').click();
    await expect(page.getByTestId('cart-empty')).toBeVisible();
  });

  test('promo code TERRA10 applies ten percent off', async ({ page }) => {
    await seedCart(page, [cartSeed()]);
    await page.goto('/cart');
    await page.getByTestId('promo-input').fill('TERRA10');
    await page.getByTestId('promo-apply').click();
    await expect(page.getByTestId('promo-message')).toContainText(/10% off/i);
    await expect(page.getByTestId('cart-total')).toHaveText('$121.50');

    await page.getByTestId('promo-input').fill('NOPE');
    await page.getByTestId('promo-apply').click();
    await expect(page.getByTestId('promo-message')).toContainText(/not a current/i);
  });

  test('checkout posts a purchase event and confirms the order', async ({ page }) => {
    await seedCart(page, [cartSeed()]);
    await page.goto('/cart');
    const purchase = page.waitForRequest((request) => request.url().includes('/api/collect'));
    await page.getByTestId('checkout-button').click();
    const purchaseRequest = await purchase;
    const body = purchaseRequest.postData();
    if (body) expect(body).toContain('purchase');
    await expect(page.getByTestId('checkout-confirmation')).toBeVisible();
    await expect(page.getByTestId('cart-empty')).toBeVisible();
    await expect(page.getByTestId('cart-count')).toHaveText('0');
  });

  test('empty cart links back to the collection', async ({ page }) => {
    await page.goto('/cart');
    await expect(page.getByTestId('cart-empty')).toBeVisible();
    await expect(page.getByRole('link', { name: /browse the collection/i })).toBeVisible();
  });
});

test.describe('site chrome and fallbacks', () => {
  test('header navigates between home, shop, cart', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: /^Shop$/ }).click();
    await expect(page).toHaveURL(/\/shop$/);
    await page.getByTestId('cart-link').click();
    await expect(page).toHaveURL(/\/cart$/);
    await expect(page.getByTestId('cart-empty')).toBeVisible();
  });

  test('commerce vendor scripts load', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('chat-launcher')).toBeVisible();
    expect(await page.evaluate(() => typeof window.__tkAnalytics?.track)).toBe('function');
  });

  test('unknown route renders the styled 404 page', async ({ page }) => {
    const response = await page.goto('/this-route-does-not-exist');
    expect(response.status()).toBe(200);
    await expect(page.getByTestId('not-found')).toBeVisible();
    await expect(page.getByTestId('not-found').locator('h1')).toBeVisible();
    await page.getByRole('link', { name: /back home/i }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});
