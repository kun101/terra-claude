import { expect, test } from '@playwright/test';

test('a typed character outside the subset fetches the complete font', async ({ page }) => {
  await page.goto('/shop');
  const complete = page.waitForResponse((response) => /inter-regular-full[^/]*\.woff2/.test(response.url()));
  await page.getByTestId('search-input').fill('žluť');
  expect((await complete).ok()).toBe(true);
});
