import { expect, type Page } from 'playwright/test';

/** The foreign page with the widgets: the next port after bookMe's own. */
export function embedUrl(baseURL: string | undefined): string {
  if (process.env['E2E_EMBED_URL']) return process.env['E2E_EMBED_URL'];
  const url = new URL(baseURL ?? 'http://localhost:8080');
  url.port = String(Number(url.port || 80) + 1);
  return url.origin;
}

export const calendar = (page: Page) => page.locator('bookme-calendar');
export const form = (page: Page) => page.locator('bookme-booking-form');

/**
 * Picks a free slot that parallel tests are unlikely to share: a random day of the next two
 * weeks and a random position of the slider.
 */
export async function pickRandomSlot(page: Page): Promise<{ hour: string; date: string }> {
  const cal = calendar(page);
  // Either a slot or "no free slots that day" once the day has loaded.
  await expect(
    cal.locator('[data-testid=hour]').or(cal.locator('.time p.muted:not(:empty)')),
  ).toBeVisible();
  if (Math.random() < 0.5)
    await cal.getByRole('button', { name: /Następny tydzień|Next week/ }).click();
  const days = cal.locator('button.day:not([disabled])');
  const count = await days.count();
  await days.nth(Math.floor(Math.random() * count)).click();
  const slider = cal.locator('input[type=range]');
  if (await slider.isVisible().catch(() => false)) {
    const max = Number(await slider.getAttribute('max'));
    const steps = Math.floor(Math.random() * (max + 1));
    await slider.focus();
    for (let i = 0; i < steps; i++) await slider.press('ArrowRight');
  } else {
    // No free slot that day: try another.
    return pickRandomSlot(page);
  }
  return {
    hour: (await cal.locator('[data-testid=hour]').textContent())?.trim() ?? '',
    date: (await cal.locator('button.day[aria-pressed=true]').getAttribute('data-date')) ?? '',
  };
}

/**
 * Fills in the form and books; retries with another slot if someone took this one. Returns the
 * day of the booked visit.
 */
export async function bookChosenSlot(page: Page, name = 'Ola', attempts = 3): Promise<string> {
  const date =
    (await calendar(page).locator('button.day[aria-pressed=true]').getAttribute('data-date')) ?? '';
  await calendar(page).locator('bookme-button').click();
  await form(page).locator('#name').fill(name);
  await form(page).locator('#email').fill('ola@example.com');
  await form(page).locator('bookme-button[variant=primary]').click();
  const done = page.getByText(/Zarezerwowane\. Fotel czeka\.|Booked\. Your chair is waiting\./);
  const taken = form(page).getByRole('alert');
  await expect(done.or(taken)).toBeVisible();
  if (await done.isVisible()) return date;
  if (attempts <= 1) throw new Error(`booking failed: ${await taken.textContent()}`);
  await form(page)
    .getByText(/Zmień termin|Change time/)
    .click();
  await pickRandomSlot(page);
  return bookChosenSlot(page, name, attempts - 1);
}

/** Signs in to the panel through the local sign-in screen. */
export async function signIn(page: Page, login = 'anna'): Promise<void> {
  await page.goto('/panel/');
  await page.getByRole('link', { name: /Zaloguj się|Sign in/ }).click();
  await expect(page.getByRole('heading', { name: 'Zaloguj się do bookMe' })).toBeVisible();
  await page.getByLabel('Login').fill(login);
  await page.getByLabel('Hasło').fill('dowolne');
  await page.getByRole('button', { name: 'Zaloguj' }).click();
  // The dashboard, or the screen of an account without a salon.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^(Pulpit|Agenda)$/);
}

/** Opens a section of the panel through the sidebar, as a person would. */
export async function openSection(page: Page, name: string): Promise<void> {
  await page.getByRole('navigation', { name: 'Menu panelu' }).getByRole('link', { name }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}
