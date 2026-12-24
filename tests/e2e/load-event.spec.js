import { expect, test } from '@playwright/test';

// `load` is the usual signal that a page can be used, so it must not fire before hydration has finished.
test('pages respond as soon as the load event has fired', async ({ browser, baseURL }) => {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.addEventListener('load', () => {
        const count = () => document.querySelectorAll('[data-testid="product-card"]').length;
        document.querySelector('[data-testid="category-vases"]').click();
        queueMicrotask(() => {
          window.cardsAfterClick = count();
        });
      });
    });
    for (let visit = 0; visit < 2; visit += 1) {
      await page.goto('/shop', { waitUntil: 'load' });
      await expect.poll(() => page.evaluate(() => window.cardsAfterClick)).toBe(12);
      expect(await page.evaluate(() => typeof window.__tkAnalytics.track)).toBe('function');
    }
    await context.close();
  }
});
