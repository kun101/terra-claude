import { expect, test } from '@playwright/test';

test('adding to the basket is reported once, with what was added', async ({ page }) => {
  await page.goto('/product/terracotta-vessel');
  // Playwright cannot read the body of a beacon, so the calls are recorded instead.
  await page.evaluate(() => {
    const { track } = window.__tkAnalytics;
    window.tracked = [];
    window.__tkAnalytics.track = (...event) => {
      window.tracked.push(event);
      track(...event);
    };
  });
  await page.getByTestId('size-M').click();
  await page.getByTestId('quantity-input').fill('3');
  const beacon = page.waitForRequest((request) => request.url().endsWith('/api/collect'));
  await page.getByTestId('add-to-cart').click();
  // Changes after the click must not end up in the event.
  await page.getByTestId('size-L').click();
  await beacon;

  const tracked = await page.evaluate(() => window.tracked);
  expect(tracked).toHaveLength(1);
  const [type, payload] = tracked[0];
  expect(type).toBe('add_to_cart');
  expect(payload).toMatchObject({ slug: 'terracotta-vessel', name: 'Terracotta Vessel', size: 'M', quantity: 3 });
  expect(payload.price).toBeGreaterThan(0);
});
