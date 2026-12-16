import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from 'playwright/test';
import { calendar, signIn } from './helpers.ts';

async function audit(page: Page): Promise<void> {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    test('booking page', async ({ page }) => {
      await page.goto('/');
      // A slot, or "no free slots that day" when earlier runs have filled today.
      const cal = calendar(page);
      await expect(
        cal.locator('[data-testid=hour]').or(cal.locator('.time p.muted:not(:empty)')),
      ).toBeVisible();
      await page.locator('bookme-reviews').scrollIntoViewIfNeeded();
      await expect(page.locator('bookme-reviews li').first()).toBeVisible();
      await audit(page);
    });

    test('panel', async ({ page }) => {
      await page.goto('/panel/');
      await expect(page.getByRole('link', { name: 'Zaloguj się' })).toBeVisible();
      await audit(page);
    });

    test('signed-in panel: every section', async ({ page }) => {
      await signIn(page);
      const sections = [
        ['dashboard', '[data-testid=stat-today]'],
        ['agenda', '.range-label'],
        ['team', 'section.team .person'],
        ['services', '.tile'],
        ['reviews', '.review'],
      ] as const;
      for (const [hash, ready] of sections) {
        await page.goto(`/panel/#${hash}`);
        await expect(page.locator(ready).first()).toBeVisible();
        await audit(page);
      }
    });

    test('sign-in screen', async ({ page }) => {
      await page.goto('/panel/');
      await page.getByRole('link', { name: 'Zaloguj się' }).click();
      await expect(page.getByLabel('Login')).toBeVisible();
      await audit(page);
    });
  });
}
