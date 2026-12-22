import { expect, test } from '@playwright/test';

/**
 * How many whole events fit while scrolling, on the part of the screen a
 * browser leaves for the page. Keeps the list dense: it once showed one or two.
 */
const SCREENS = [
  { name: 'small phone', width: 375, height: 553, atLeast: 3 },
  { name: 'phone', width: 393, height: 659, atLeast: 4 },
  { name: 'laptop', width: 1366, height: 641, atLeast: 7 },
];

for (const { name, width, height, atLeast } of SCREENS) {
  test.describe(name, () => {
    test.use({ viewport: { width, height } });

    test(`fits at least ${atLeast} events while scrolling`, async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
      const rows = page.locator('#events .event-card');
      const overlap = await page.evaluate(() => {
        // The navbar and the day heading under it both stay put.
        const heading = document.querySelector('#events h3[id^="day-"]')!.parentElement!;
        return document.querySelector('header')!.getBoundingClientRect().height + heading.getBoundingClientRect().height;
      });
      await expect(page.getByText('loading all events')).toHaveCount(0);
      // From the first event of the first open day.
      await rows.first().evaluate((el, top) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - top), overlap);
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
      const spills = await page.locator('#events .event-card').evaluateAll((rows) =>
        rows
          .filter((row) => {
            const edge = row.getBoundingClientRect().right + 1;
            const box = (s: string) => row.querySelector(s)!.getBoundingClientRect();
            const place = row.querySelector('.event-place')?.getBoundingClientRect();
            const crowded = place !== undefined && box('.event-labels').left < place.right;
            return crowded || [...row.querySelectorAll('.event-time, .pill, button')].some((el) => el.getBoundingClientRect().right > edge);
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
    const link = page.locator('#events .event-card [data-event-button]').nth(2);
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

test.describe('controls on a desktop', () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test('every filter pill fits on one line, with the view switch and Share', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    const pills = page.getByRole('group', { name: 'Quick picks' });
    expect(await pills.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await expect(page.getByRole('button', { name: /^All Filters/ })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Share' })).toBeInViewport({ ratio: 1 });
  });

  test('searching or filtering hides the highlights; Clear all brings them back', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    const highlights = page.getByRole('region', { name: 'Highlights' });
    const clear = page.getByRole('button', { name: 'Clear all' });
    await expect(highlights).toBeVisible();
    await expect(clear).toBeHidden();
    await page.getByRole('searchbox').fill('library');
    await expect(highlights).toBeHidden();
    await clear.click();
    await expect(highlights).toBeVisible();
    await page.getByRole('group', { name: 'Quick picks' }).getByRole('button', { name: 'Wheaton' }).click();
    await expect(highlights).toBeHidden();
    await expect(page).toHaveURL(/town=wheaton/);
    await page.getByRole('button', { name: 'Remove filter: Wheaton' }).click();
    await expect(highlights).toBeVisible();
  });

  test('details opened from a highlight give focus back to it', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    const link = page.locator('.highlight h3 a').last();
    await link.click();
    await expect(page.getByRole('dialog').locator('#event-detail')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(link).toBeFocused();
  });
});

for (const [screen, viewport] of Object.entries({ phone: { width: 393, height: 659 }, desktop: { width: 1366, height: 768 } })) {
  test.describe(`day threads on a ${screen}`, () => {
    test.use({ viewport });

    test('fold and open days, and step from one day to the next', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
      await expect(page.getByText('loading all events')).toHaveCount(0);
      // The "ongoing" thread has no date; the days do.
      const days = page.locator('.thread.is-day:not(#thread-ongoing)');
      const first = days.nth(0);
      const toggle = first.locator('h3 [data-thread-toggle]');
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(first.locator('.event-card').first()).toBeVisible();
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(first.locator('.event-card')).toHaveCount(0);
      await toggle.click();
      await expect(first.locator('.event-card').first()).toBeVisible();

      // Folded days are opened on arrival, with their heading right under the navbar.
      const bar = (await page.locator('header').first().boundingBox())!.height;
      for (const i of [1, 2, 3]) {
        await days.nth(i - 1).getByRole('button', { name: 'Next day' }).click();
        const heading = days.nth(i).locator('h3 [data-thread-toggle]');
        await expect(heading).toHaveAttribute('aria-expanded', 'true');
        await expect(heading).toBeFocused();
        const top = (await heading.boundingBox())!.y;
        expect(Math.abs(top - bar)).toBeLessThanOrEqual(3);
      }
      await days.nth(3).getByRole('button', { name: 'Previous day' }).click();
      await expect(days.nth(2).locator('h3 [data-thread-toggle]')).toBeFocused();
    });

    test('the line down the side folds a day too, and keeps its heading in view', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
      const day = page.locator('.thread.is-day').first();
      await day.locator('.event-card').last().evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await day.locator(':scope > .thread-body > .thread-line').evaluate((el) => (el as HTMLElement).click());
      await expect(day.locator('.thread-body')).toHaveCount(0);
      await expect(day.locator('h3')).toBeInViewport();
    });

    test('Collapse all leaves an overview of days; Expand all opens them', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
      await expect(page.getByText('loading all events')).toHaveCount(0);
      await page.getByRole('button', { name: 'Collapse all' }).click();
      await expect(page.locator('.event-card')).toHaveCount(0);
      expect(await page.locator('.thread.is-day').count()).toBeGreaterThan(3);
      await page.getByRole('button', { name: 'Expand all' }).click();
      await expect(page.locator('.thread.is-day [data-thread-toggle][aria-expanded="false"]')).toHaveCount(0);
    });
  });
}
