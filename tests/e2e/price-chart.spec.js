import { expect, test } from '@playwright/test';

const canvasIsDrawn = (page) =>
  page.getByTestId('price-chart').locator('canvas').evaluate((canvas) => {
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    return data.some((value) => value > 0);
  });

/** Remembers what the chart looks like now, or returns how many of its colour values changed since then. */
const compareWithSnapshot = (page) =>
  page.getByTestId('price-chart').locator('canvas').evaluate((canvas) => {
    const flat = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d');
    flat.fillStyle = '#fff';
    flat.fillRect(0, 0, canvas.width, canvas.height);
    flat.drawImage(canvas, 0, 0);
    const { data } = flat.getImageData(0, 0, canvas.width, canvas.height);
    const before = window.chartSnapshot;
    if (!before) {
      window.chartSnapshot = data;
      return 0;
    }
    return data.reduce((changed, value, index) => changed + (Math.abs(value - before[index]) > 16 ? 1 : 0), 0);
  });

test.describe('price chart', () => {
  test('is drawn without Chart.js, which takes over with the same picture on first contact', async ({ page }) => {
    const chartJs = [];
    page.on('request', (request) => {
      if (/\/price-chart-(?!mount)[^/]*\.js$/.test(request.url())) chartJs.push(request.url());
    });
    await page.goto('/product/terracotta-vessel');
    const chart = page.getByTestId('price-chart');
    await chart.scrollIntoViewIfNeeded();
    await expect.poll(() => canvasIsDrawn(page)).toBe(true);
    expect(chartJs).toHaveLength(0);
    await page.waitForTimeout(500);
    await compareWithSnapshot(page);

    // Pointing at the legend area loads Chart.js but shows no tooltip.
    const box = await chart.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height - 24);
    await expect.poll(() => chartJs.length).toBe(1);
    await page.waitForTimeout(500);
    expect(await compareWithSnapshot(page)).toBeLessThan(40);

    await page.mouse.move(box.x + box.width / 2, box.y + 100, { steps: 3 });
    await expect.poll(() => compareWithSnapshot(page)).toBeGreaterThan(1000);
  });

  test('loading its code leaves the page styles alone', async ({ page }) => {
    await page.goto('/product/terracotta-vessel');
    await page.getByTestId('price-chart').scrollIntoViewIfNeeded();
    await expect.poll(() => canvasIsDrawn(page)).toBe(true);
    await page.waitForTimeout(500);
    await expect(page.getByTestId('add-to-cart')).toHaveCSS('font-size', '13px');
    await expect(page.getByTestId('add-to-cart')).toHaveCSS('border-top-left-radius', '12px');
  });
});
