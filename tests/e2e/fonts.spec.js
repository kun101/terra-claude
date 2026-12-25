import { expect, test } from '@playwright/test';

const CART = [{ id: 'hearth-mug-S', slug: 'hearth-mug', name: 'Hearth Mug', image: '/images/products/hearth-mug.png', size: 'S', price: 40, quantity: 2 }];

// The complete fonts are only there for characters that visitors type. If this fails after a change of content, extend
// the subsets in tools/generate-fonts.sh and src/fonts.css.
test('the content never needs the complete fonts', async ({ page, request }) => {
  const complete = [];
  page.on('request', (event) => {
    if (/-full[^/]*\.woff2/.test(event.url())) complete.push(`${event.url()} on ${page.url()}`);
  });
  const { products } = await (await request.get('/api/products')).json();

  for (const url of ['/', '/cart', '/product/none', '/nope']) {
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
  }

  // All product names, descriptions and review titles, in the styles that show them.
  await page.goto('/product/terracotta-vessel');
  await page.evaluate((texts) => {
    document.querySelector('.review-title').textContent = texts.join(' ');
  }, products.flatMap((product) => [product.name, String(product.price), ...product.reviews.map((review) => review.title)]));
  await page.waitForTimeout(300);

  await page.evaluate((cart) => localStorage.setItem('store-cart', JSON.stringify(cart)), CART);
  await page.goto('/cart');
  await page.getByRole('button', { name: /checkout|order/i }).first().click();
  await expect(page.getByRole('heading', { name: /Thank you/ }).first()).toBeVisible();
  await page.waitForTimeout(300);
  expect(complete).toEqual([]);
});

test('a typed character outside the subset fetches the complete font', async ({ page }) => {
  await page.goto('/shop');
  const complete = page.waitForResponse((response) => /inter-regular-full[^/]*\.woff2/.test(response.url()));
  await page.getByTestId('search-input').fill('žluť');
  expect((await complete).ok()).toBe(true);
});
