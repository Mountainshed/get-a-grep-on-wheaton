import { expect, test } from '@playwright/test';

/**
 * How many whole events fit while scrolling, on the part of the screen a
 * browser leaves for the page. Keeps the list dense: it once showed one or two.
 */
const SCREENS = [
  { name: 'small phone', width: 375, height: 553, atLeast: 4 },
  { name: 'phone', width: 393, height: 659, atLeast: 5 },
  { name: 'laptop', width: 1366, height: 641, atLeast: 8 },
];

for (const { name, width, height, atLeast } of SCREENS) {
  test.describe(name, () => {
    test.use({ viewport: { width, height } });

    test(`fits at least ${atLeast} events while scrolling`, async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
      const rows = page.locator('#events article');
      const overlap = await page.evaluate(() => {
        const bar = document.querySelector('.explorer-search')!;
        return getComputedStyle(bar).position === 'sticky' ? bar.getBoundingClientRect().height + 32 : 32;
      });
      await rows.nth(4).evaluate((el, top) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - top), overlap);
      const visible = await rows.evaluateAll((els, top) => {
        const tabs = [...document.querySelectorAll('nav')].find((n) => getComputedStyle(n).position === 'fixed');
        const bottom = tabs?.getBoundingClientRect().height ? tabs.getBoundingClientRect().top : window.innerHeight;
        return els.map((el) => el.getBoundingClientRect()).filter((r) => r.top >= top - 1 && r.bottom <= bottom).length;
      }, overlap);
      expect(visible).toBeGreaterThanOrEqual(atLeast);
    });
  });
}

for (const path of ['/', '/es/']) {
  test.describe(`320px wide, ${path}`, () => {
    test.use({ viewport: { width: 320, height: 568 } });

    test('nothing sticks out of the page or an event row', async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
      const spills = await page.locator('#events article').evaluateAll((rows) =>
        rows
          .filter((row) => {
            const text = row.querySelector('h3')!.parentElement!;
            const edge = text.getBoundingClientRect().right + 1;
            return [...text.querySelectorAll('p > span')].some((el) => el.getBoundingClientRect().right > edge);
          })
          .map((row) => row.textContent),
      );
      expect(spills).toEqual([]);
    });
  });
}

test.describe('event details on a phone', () => {
  test.use({ viewport: { width: 393, height: 659 } });

  test('open from a row in a panel; Back and Esc close it', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    const link = page.locator('#events article h3 a').nth(2);
    const panel = page.getByRole('dialog').locator('#event-detail');
    await link.click();
    await expect(panel).toBeVisible();
    await expect(page).toHaveURL(/event=/);
    await page.goBack();
    await expect(panel).toBeHidden();
    await expect(link).toBeFocused();
    await link.click();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(page).not.toHaveURL(/event=/);
  });
});
