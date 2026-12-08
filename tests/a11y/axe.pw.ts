import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** WCAG 2.2 A and AA, the level the site aims for. */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const SCREENS = {
  phone: { width: 390, height: 844 },
  desktop: { width: 1440, height: 900 },
} as const;

async function expectNoViolations(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const summary = violations.map(
    (v) => `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join('\n    ')}`,
  );
  expect(summary, `${label}\n${summary.join('\n')}`).toEqual([]);
}

async function open(page: Page, path: string) {
  await page.goto(path);
  // Wait until the events island has hydrated (Astro drops the ssr attribute) and loaded every event.
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect(page.locator('#events article').first()).toBeVisible();
  await expect(page.getByText('loading all events')).toHaveCount(0);
}

for (const theme of ['light', 'dark'] as const) {
  for (const [screen, viewport] of Object.entries(SCREENS)) {
    test.describe(`${screen}, ${theme} theme`, () => {
      test.use({ viewport });

      test.beforeEach(async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      });

      test('event list', async ({ page }) => {
        await open(page, '/');
        await expectNoViolations(page, 'event list');
      });

      test('week view', async ({ page }) => {
        await open(page, '/');
        if (screen === 'phone') await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Week' }).click();
        else await page.getByRole('group', { name: 'Show events as' }).getByRole('button', { name: 'Week' }).click();
        await expect(page.getByRole('group', { name: 'Pick a day' })).toBeVisible();
        await expectNoViolations(page, 'week view');
      });

      test('event details', async ({ page }) => {
        await open(page, '/');
        const id = (await page.locator('#events article').first().getAttribute('aria-labelledby'))!.replace(/^event-/, '');
        await open(page, `/?event=${id}`);
        await expect(page.locator('#event-detail')).toBeVisible();
        await expectNoViolations(page, 'event details');
      });

      test('saved events and quick picks', async ({ page }) => {
        await open(page, '/');
        await page.getByRole('group', { name: 'Quick picks' }).getByRole('button', { name: 'Free for kids' }).click();
        await page.locator('#events article').first().getByRole('button', { name: /^Save/ }).click();
        await expectNoViolations(page, 'quick pick and a saved heart');
        await open(page, '/?view=saved');
        await expect(page.getByText(/1 saved event/)).toBeVisible();
        await expectNoViolations(page, 'saved view');
      });

      if (screen === 'phone') {
        test('filter panel', async ({ page }) => {
          await open(page, '/');
          await page.getByRole('button', { name: /^Filters/ }).click();
          const dialog = page.getByRole('dialog', { name: 'Filters' });
          await expect(dialog).toBeVisible();
          // Let the slide-up finish: mid-fade, text is still partly transparent and contrast reads low.
          await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
          await expectNoViolations(page, 'filter panel');
        });
      }

      // The Spanish page: same layout, longer words.
      test('Spanish: event list, quick pick and saved view', async ({ page }) => {
        await open(page, '/es/');
        await expect(page.locator('html')).toHaveAttribute('lang', 'es-US');
        await expectNoViolations(page, 'Spanish event list');
        await page.getByRole('group', { name: 'Atajos' }).getByRole('button', { name: 'Gratis para niños' }).click();
        await page.locator('#events article').first().getByRole('button', { name: /^Guardar/ }).click();
        await open(page, '/es/?view=saved');
        await expect(page.getByText(/1 evento guardado/)).toBeVisible();
        await expectNoViolations(page, 'Spanish saved view');
      });

      if (screen === 'phone') {
        test('Spanish: filter panel', async ({ page }) => {
          await open(page, '/es/');
          await page.getByRole('button', { name: /^Filtros/ }).click();
          const dialog = page.getByRole('dialog', { name: 'Filtros' });
          await expect(dialog).toBeVisible();
          await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
          await expectNoViolations(page, 'Spanish filter panel');
        });
      } else {
        test('Spanish: event details and week view', async ({ page }) => {
          await open(page, '/es/');
          const id = (await page.locator('#events article').first().getAttribute('aria-labelledby'))!.replace(/^event-/, '');
          await open(page, `/es/?event=${id}`);
          await expect(page.locator('#event-detail')).toBeVisible();
          await expectNoViolations(page, 'Spanish event details');
          await page.getByRole('group', { name: 'Mostrar eventos como' }).getByRole('button', { name: 'Semana' }).click();
          await expect(page.getByRole('group', { name: 'Elija un día' })).toBeVisible();
          await expectNoViolations(page, 'Spanish week view');
        });
      }
    });
  }
}

test.describe('Spanish-speaking visitor on the English page', () => {
  test.use({ locale: 'es-US', viewport: SCREENS.phone });

  test('sees the offer of the Spanish page, which keeps their filters', async ({ page }) => {
    await open(page, '/?when=weekend');
    const banner = page.locator('#lang-banner');
    await expect(banner).toBeVisible();
    await expectNoViolations(page, 'language banner');
    await banner.getByRole('link', { name: 'Ver en español' }).click();
    await expect(page).toHaveURL(/\/es\/\?when=weekend/);
    await open(page, '/');
    await expect(page.locator('#lang-banner')).toBeHidden();
  });
});
