import { expect, test } from '@playwright/test';

/** Opens a page but holds back its client code until the returned function is called. */
async function openStatic(page, url) {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/assets/*.js', async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto(url, { waitUntil: 'load' });
  return release;
}

test.describe('input before the client code has loaded', () => {
  test('button presses are replayed', async ({ page }) => {
    const release = await openStatic(page, '/');
    await page.getByTestId('promo-dismiss').click();
    await page.getByTestId('carousel-next').click();
    await page.getByTestId('carousel-next').click();
    release();
    await expect(page.getByTestId('promo-banner')).toHaveCount(0);
    await expect(page.locator('.dot').nth(2)).toHaveClass(/active/);
  });

  test('typed text and selections are kept', async ({ page }) => {
    const release = await openStatic(page, '/shop');
    await page.getByTestId('search-input').fill('mug');
    await page.getByTestId('sort-select').selectOption('price-desc');
    release();
    await expect(page.getByTestId('results-count')).not.toContainText('48 pieces');
    await expect(page.getByTestId('search-input')).toHaveValue('mug');
    await expect(page.getByTestId('sort-select')).toHaveValue('price-desc');
    const prices = await page.locator('.product-card-price').evaluateAll((nodes) =>
      nodes.map((node) => Number(node.firstChild.data.replace(/[^0-9.]/g, ''))),
    );
    expect(prices).toEqual([...prices].sort((a, b) => b - a));
  });

  test('a quantity chosen early reaches the basket', async ({ page }) => {
    const release = await openStatic(page, '/product/terracotta-vessel');
    await page.getByTestId('size-L').click();
    await page.getByTestId('quantity-input').fill('4');
    await page.getByTestId('add-to-cart').click();
    release();
    await expect(page.getByTestId('size-L')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('quantity-input')).toHaveValue('4');
    await expect(page.getByTestId('cart-count')).toHaveText('4');
    await expect(page.locator('.buy-note')).toContainText('Added 4 × Terracotta Vessel (L)');
  });
});
