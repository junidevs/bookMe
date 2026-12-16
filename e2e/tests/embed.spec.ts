import { expect, test } from 'playwright/test';
import { bookChosenSlot, calendar, embedUrl, pickRandomSlot } from './helpers.ts';

test('widgets keep the accent, radius and font of a foreign page', async ({ page, baseURL }) => {
  await page.goto(embedUrl(baseURL));
  const button = calendar(page).locator('bookme-button');
  await expect(button).toBeVisible();
  const style = await button.evaluate((el) => {
    const inner = el.shadowRoot?.querySelector('button');
    const s = inner ? getComputedStyle(inner) : null;
    return { background: s?.backgroundColor, radius: s?.borderTopLeftRadius };
  });
  // The page sets --bookme-accent: #7a2457 and --bookme-radius: 4px.
  expect(style.background).toBe('rgb(122, 36, 87)');
  expect(style.radius).toBe('4px');
  expect(await calendar(page).evaluate((el) => getComputedStyle(el).fontFamily)).toContain(
    'Georgia',
  );
  // A selected tile and the slider keep colours too (light-dark() needs modern CSS output).
  const tile = await calendar(page)
    .locator('bookme-tile[selected]')
    .evaluate((el) => getComputedStyle(el.shadowRoot!.querySelector('button')!).backgroundColor);
  expect(tile).toBe('rgb(122, 36, 87)');
});

test('books a visit on a foreign page', async ({ page, baseURL }) => {
  await page.goto(embedUrl(baseURL));
  await pickRandomSlot(page);
  await bookChosenSlot(page, 'Kasia');
  await expect(page.locator('bookme-reviews li').first()).toBeVisible();
});
