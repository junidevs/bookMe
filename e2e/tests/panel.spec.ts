import { expect, test } from 'playwright/test';
import { bookChosenSlot, openSection, pickRandomSlot, signIn } from './helpers.ts';

test('the owner signs in and cancels a visit', async ({ page }) => {
  // A visit of our own, so parallel tests never cancel the same one.
  await page.goto('/');
  await pickRandomSlot(page);
  const name = `E2E ${Math.random().toString(36).slice(2, 8)}`;
  const date = await bookChosenSlot(page, name);

  await signIn(page);
  await openSection(page, 'Agenda');
  const visit = page.locator('.visit', { hasText: name });
  // The agenda starts today and shows a week; the visit is at most two weeks ahead.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date());
  const weeks = Math.floor((Date.parse(date) - Date.parse(today)) / (7 * 86_400_000));
  for (let week = 0; week < weeks; week++) {
    const range = await page.locator('.range-label').textContent();
    await page.getByRole('button', { name: 'Później' }).click();
    await expect(page.locator('.range-label')).not.toHaveText(range ?? '');
  }
  await expect(visit).toBeVisible();
  page.once('dialog', (dialog) => void dialog.accept());
  await visit.getByRole('button', { name: /^Odwołaj/ }).click();
  await expect(visit).toHaveAttribute('data-status', 'cancelled');
  await expect(visit.getByText('odwołana')).toBeVisible();

  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);

  await page.getByRole('button', { name: 'Wyloguj' }).click();
  await expect(page.getByRole('link', { name: 'Zaloguj się' })).toBeVisible();
});

test('a failed sign-in comes back with a message', async ({ page }) => {
  await page.goto('/panel/');
  await page.getByRole('link', { name: 'Zaloguj się' }).click();
  await expect(page.getByLabel('Login')).toHaveValue('anna');
  // The callback with a forged state fails like a broken sign-in.
  const callback = new URL('/api/auth/callback?code=forged&state=forged', page.url()).href;
  await page.goto(callback);
  await expect(page).toHaveURL(/\/panel\/\?login=failed$/);
  await expect(page.getByRole('alert')).toHaveText('Nie udało się zalogować.');
});

test('an unknown account cannot see the salon', async ({ page }) => {
  await signIn(page, 'olek');
  await expect(page.getByText('To konto nie ma jeszcze salonu.')).toBeVisible();
});

test('the owner invites staff, who see the agenda but not the team, until removed', async ({
  browser,
  page,
}, testInfo) => {
  // One shared staff account (ola), so one project at a time.
  test.skip(testInfo.project.name !== 'chromium', 'runs in one project');
  const staffEmail = 'ola@studiofala.example';
  page.on('dialog', (dialog) => void dialog.accept());
  await signIn(page);
  await openSection(page, 'Zespół');
  const team = page.locator('section.team');
  const row = team.locator('.person', { hasText: staffEmail });
  // Leftovers of an interrupted run: remove her, or revoke her invitation.
  while ((await row.count()) > 0) {
    await row.first().getByRole('button').click();
    await expect(row).toHaveCount(0);
  }

  await team.getByLabel('Adres e-mail pracownika').fill(staffEmail);
  await team.getByRole('button', { name: 'Zaproś' }).click();
  await expect(team.getByRole('status')).toContainText(staffEmail);
  await expect(row).toHaveAttribute('data-role', 'invited');

  const staffContext = await browser.newContext({ locale: 'pl-PL' });
  const staff = await staffContext.newPage();
  await signIn(staff, 'ola');
  await expect(staff.getByText('Konto pracownika')).toBeVisible();
  await expect(staff.locator('section.team')).toHaveCount(0);
  await expect(staff.getByRole('link', { name: 'Zespół' })).toHaveCount(0);

  await page.reload();
  await expect(row).toHaveAttribute('data-role', 'staff');
  await row.getByRole('button', { name: /^Usuń/ }).click();
  await expect(row).toHaveCount(0);

  await staff.reload();
  await expect(staff.getByText('To konto nie ma jeszcze salonu.')).toBeVisible();
  await staffContext.close();
});

test('the dashboard sums up the salon, leads to the agenda and keeps the chosen theme', async ({
  page,
}) => {
  await signIn(page);
  for (const id of ['stat-today', 'stat-week', 'stat-revenue']) {
    await expect(page.getByTestId(id)).toHaveText(/^\S+/);
  }
  // Seeded bookings fill the coming week, so the week count is a number above zero.
  await expect(page.getByTestId('stat-week')).toHaveText(/^[1-9]\d*$/);
  await expect(page.getByRole('heading', { name: 'Do zrobienia' })).toBeVisible();

  await page.getByRole('link', { name: /^Wszystkie/ }).click();
  await expect(page).toHaveURL(/#agenda$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agenda');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

  // System, then light, then dark; the choice survives a reload.
  const theme = page.locator('.side').getByRole('button', { name: /^Motyw/ });
  await theme.click();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
  await theme.click();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agenda');

  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
});
