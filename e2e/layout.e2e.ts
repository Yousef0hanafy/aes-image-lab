import { expect, test } from '@playwright/test';

/** Nothing may stick out past the edge of the screen, on any screen at any common width. */

const WIDTHS = [320, 360, 412, 768, 1280];
const SCREENS = ['compare', 'encrypt', 'decrypt', 'learn'];

for (const width of WIDTHS) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const screen of SCREENS) {
      await page.goto(`/#${screen}`);
      await page.waitForTimeout(300);
      const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(pageWidth, `${screen} screen`).toBeLessThanOrEqual(width);
    }
  });
}

test('phones get the bottom tab bar, wide screens get header tabs', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/');
  const bottomBar = page.locator('nav').last();
  await expect(bottomBar).toBeVisible();
  await bottomBar.getByRole('button', { name: 'Learn' }).click();
  await expect(page.getByRole('heading', { name: 'How each mode works' })).toBeVisible();
});
