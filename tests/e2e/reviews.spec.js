import { expect, test } from '@playwright/test';

test('all reviews appear even in a tab that renders no frames', async ({ page }) => {
  await page.goto('/product/terracotta-vessel');
  await expect(page.getByTestId('review-item')).toHaveCount(5);
  await page.evaluate(() => {
    // What a background tab does.
    window.requestAnimationFrame = () => 0;
    document.querySelector('[data-testid="show-all-reviews"]').click();
  });
  await expect(page.getByTestId('review-item')).toHaveCount(60);
  // Each review is there once, in the order of the API.
  const titles = await page.locator('.review-title').allInnerTexts();
  const { reviews } = await (await page.request.get('/api/products/terracotta-vessel')).json();
  expect(titles).toEqual(reviews.map((review) => review.title));
});
