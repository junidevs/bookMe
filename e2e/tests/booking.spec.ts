import { expect, test } from 'playwright/test';
import { bookChosenSlot, calendar, form, pickRandomSlot } from './helpers.ts';

test('books a visit from the card', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Umów wizytę w Studio Fala' })).toBeVisible();
  await calendar(page).locator('bookme-tile').nth(1).click();
  const { hour } = await pickRandomSlot(page);
  await calendar(page).locator('bookme-button').click();
  const summary = form(page).locator('[data-testid=summary]');
  await expect(summary).toContainText('Koloryzacja');
  await expect(summary).toContainText(hour);
  await expect(form(page).locator('bookme-button[variant=primary]')).toContainText('320');
  await form(page).getByText('Zmień termin').click();
  await expect(calendar(page)).toBeVisible();
  await bookChosenSlot(page);
  await expect(page.getByRole('button', { name: 'Dodaj do kalendarza' })).toBeVisible();
});

test('a slot clicked in the list goes into the card', async ({ page }) => {
  await page.goto('/');
  const pill = page.locator('.next-service').nth(2).locator('button.pill').first();
  const time = (await pill.locator('.pill-time').textContent())?.trim() ?? '';
  await pill.click();
  await expect(calendar(page).locator('bookme-tile').nth(2)).toHaveAttribute('selected', '');
  await expect(calendar(page).locator('[data-testid=hour]')).toHaveText(time);
  await expect(page.locator('#booking')).toBeInViewport();
});

test('the "Next" button fits on a 1280 × 900 screen', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop layout');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(calendar(page).locator('bookme-button')).toBeInViewport({ ratio: 1 });
});

test('works in English', async ({ page }) => {
  await page.goto('/en');
  await expect(page.getByRole('heading', { name: 'Book a visit at Studio Fala' })).toBeVisible();
  await expect(calendar(page).getByText('Haircut')).toBeVisible();
  await page.getByRole('link', { name: 'Switch language to Polish' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('booking works without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...rest: unknown[]
    ) {
      if (/webgl/i.test(type)) return null;
      return (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof original;
  });
  await page.goto('/');
  await pickRandomSlot(page);
  await bookChosenSlot(page);
  // The still image of the salon stays in place of the scene.
  await expect(page.locator('.scene')).toHaveAttribute('data-mode', 'still');
  expect(
    await page.locator('.scene-still').evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBeGreaterThan(0);
});
