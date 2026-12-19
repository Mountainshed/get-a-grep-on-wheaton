import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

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

/** Let a panel finish sliding in: mid-fade, text is still partly transparent and contrast reads low. */
async function settled(panel: Locator) {
  await expect(panel).toBeVisible();
  await panel.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
}

async function open(page: Page, path: string) {
  await page.goto(path);
  // Wait until the events island has hydrated (Astro drops the ssr attribute) and loaded every event.
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect(page.locator('#events .event-card').first()).toBeVisible();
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
        const id = (await page.locator('#events .event-card').first().getAttribute('aria-labelledby'))!.replace(/^event-/, '');
        await open(page, `/?event=${id}`);
        await settled(page.getByRole('dialog').filter({ has: page.locator('#event-detail') }));
        await expectNoViolations(page, 'event details');
      });

      test('saved events and quick picks', async ({ page }) => {
        await open(page, '/');
        await page.getByRole('group', { name: 'Quick picks' }).getByRole('button', { name: 'Family & Kids' }).click();
        await page.locator('#events .event-card').first().getByRole('button', { name: /^Save/ }).click();
        await expectNoViolations(page, 'quick pick and a saved heart');
        await open(page, '/?view=saved');
        await expect(page.getByText(/1 saved event/)).toBeVisible();
        await expectNoViolations(page, 'saved view');
      });

      test('filter panel and New to Wheaton', async ({ page }) => {
        await open(page, '/');
        await page.getByRole('button', { name: /^All Filters/ }).click();
        const dialog = page.getByRole('dialog', { name: 'Filters' });
        await settled(dialog);
        await expectNoViolations(page, 'filter panel');
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();

        if (screen === 'phone') await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'New here' }).click();
        else await page.getByRole('button', { name: 'New to Wheaton?' }).click();
        const links = page.getByRole('dialog', { name: 'New to Wheaton?' });
        await settled(links);
        await expectNoViolations(page, 'New to Wheaton');
        await links.getByRole('button', { name: 'Close' }).click();
        await expect(links).toBeHidden();
      });

      // The Spanish page: same layout, longer words.
      test('Spanish: event list, quick pick and saved view', async ({ page }) => {
        await open(page, '/es/');
        await expect(page.locator('html')).toHaveAttribute('lang', 'es-US');
        await expectNoViolations(page, 'Spanish event list');
        await page.getByRole('group', { name: 'Atajos' }).getByRole('button', { name: 'Familia y niños' }).click();
        await page.locator('#events .event-card').first().getByRole('button', { name: /^Guardar/ }).click();
        await open(page, '/es/?view=saved');
        await expect(page.getByText(/1 evento guardado/)).toBeVisible();
        await expectNoViolations(page, 'Spanish saved view');
      });

      if (screen === 'phone') {
        test('Spanish: filter panel', async ({ page }) => {
          await open(page, '/es/');
          await page.getByRole('button', { name: /^Más filtros/ }).click();
          const dialog = page.getByRole('dialog', { name: 'Filtros' });
          await settled(dialog);
          await expectNoViolations(page, 'Spanish filter panel');
        });
      } else {
        test('Spanish: event details and week view', async ({ page }) => {
          await open(page, '/es/');
          const id = (await page.locator('#events .event-card').first().getAttribute('aria-labelledby'))!.replace(/^event-/, '');
          await open(page, `/es/?event=${id}`);
          await settled(page.getByRole('dialog').filter({ has: page.locator('#event-detail') }));
          await expectNoViolations(page, 'Spanish event details');
          await page.keyboard.press('Escape');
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
