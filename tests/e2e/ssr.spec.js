import { expect, test } from '@playwright/test';

const PAGES = ['/', '/shop', '/shop?category=vases', '/product/terracotta-vessel', '/cart', '/product/none', '/nope'];

test.describe('server rendering', () => {
  test('pages are complete without JavaScript', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();

    await page.goto('/');
    await expect(page.getByTestId('promo-banner')).toBeVisible();
    await expect(page.getByTestId('hero').locator('h1')).toBeVisible();
    await expect(page.getByTestId('new-arrivals').getByTestId('product-card')).toHaveCount(8);
    await expect(page.getByTestId('testimonials').locator('figure')).toHaveCount(6);

    await page.goto('/shop');
    await expect(page.getByTestId('product-card')).toHaveCount(48);
    await page.goto('/shop?category=planters');
    await expect(page.getByTestId('results-count')).toContainText('12 pieces · Planters');

    await page.goto('/product/hearth-mug');
    await expect(page.getByTestId('product-title')).toHaveText('Hearth Mug');
    await expect(page.getByTestId('review-item')).toHaveCount(5);
    await expect(page.getByTestId('related-products').getByTestId('product-card')).toHaveCount(4);

    await page.goto('/product/none');
    await expect(page.locator('.product-missing h1')).toHaveText('That piece has left the studio.');
    await page.goto('/index.html');
    await expect(page.getByTestId('not-found')).toBeVisible();
    await context.close();
  });

  test('hydration keeps the server markup and logs nothing', async ({ page }) => {
    const problems = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text());
    });
    for (const url of PAGES) {
      await page.goto(url, { waitUntil: 'networkidle' });
    }
    expect(problems).toEqual([]);
  });

  test('responses are cacheable and compressed', async ({ request }) => {
    const first = await request.get('/shop', { headers: { 'Accept-Encoding': 'br' } });
    expect(first.headers()['content-encoding']).toBe('br');
    const { etag } = first.headers();
    expect(etag).toBeTruthy();
    const second = await request.get('/shop', { headers: { 'Accept-Encoding': 'br', 'If-None-Match': etag } });
    expect(second.status()).toBe(304);
  });
});

test.describe('client navigation', () => {
  test('moves between pages without reloading and handles history', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      window.sameDocument = true;
    });
    await page.getByRole('link', { name: 'Shop the collection' }).click();
    await expect(page).toHaveURL(/\/shop$/);
    await expect(page.getByTestId('product-card')).toHaveCount(48);

    await page.locator('[data-testid="product-card"][data-slug="hearth-mug"]').click();
    await expect(page.getByTestId('product-title')).toHaveText('Hearth Mug');
    await page.getByTestId('size-L').click();
    await page.getByTestId('related-products').getByTestId('product-card').first().click();
    await expect(page.getByTestId('product-title')).not.toHaveText('Hearth Mug');
    await expect(page.getByTestId('size-S')).toHaveAttribute('aria-pressed', 'true');

    await page.goBack();
    await expect(page.getByTestId('product-title')).toHaveText('Hearth Mug');
    await page.goBack();
    await expect(page.getByTestId('product-grid')).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId('hero')).toBeVisible();
    expect(await page.evaluate(() => window.sameDocument)).toBe(true);
  });

  test('footer links switch the category filter', async ({ page }) => {
    await page.goto('/shop');
    await page.locator('.site-footer').getByRole('link', { name: 'Tableware' }).click();
    await expect(page).toHaveURL(/category=tableware/);
    await expect(page.getByTestId('category-tableware')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('product-card')).toHaveCount(12);
  });

  test('the newsletter draft survives navigation and steers the pairings', async ({ page }) => {
    await page.goto('/');
    const pairings = page.locator('.pairing-list li');
    const initial = await pairings.allInnerTexts();
    await page.getByTestId('newsletter-email').fill('planter');
    await expect.poll(() => pairings.allInnerTexts()).not.toEqual(initial);
    await page.getByTestId('cart-link').click();
    await expect(page.getByTestId('cart-empty')).toBeVisible();
    await page.getByRole('link', { name: 'Terra and Kiln home' }).click();
    await expect(page.getByTestId('newsletter-email')).toHaveValue('planter');
  });
});

test('saved basket and dismissed promo are applied before hydration', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('store-promo-dismissed', '1');
    localStorage.setItem(
      'store-cart',
      JSON.stringify([
        {
          id: 'hearth-mug-S',
          slug: 'hearth-mug',
          name: 'Hearth Mug',
          image: '/images/products/hearth-mug.png',
          size: 'S',
          price: 40,
          quantity: 3,
        },
      ]),
    );
  });
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/assets/*.js', async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto('/cart', { waitUntil: 'commit' });
  await expect(page.locator('.site-header')).toBeVisible();
  await expect(page.getByTestId('promo-banner')).toBeHidden();
  await expect(page.getByTestId('cart-empty')).toBeHidden();
  release();
  await expect(page.getByTestId('cart-item')).toHaveCount(1);
  await expect(page.getByTestId('cart-count')).toHaveText('3');
  await expect(page.getByTestId('promo-banner')).toHaveCount(0);
});
