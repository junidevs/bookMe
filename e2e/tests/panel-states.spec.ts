import { expect, test, type Page, type Route } from 'playwright/test';

/**
 * Panel states that a healthy backend rarely shows: errors, a cut list, a staff account, the
 * team's refusals. The API is answered in the browser (`page.route`), so nothing reaches the
 * real server and the tests need no data.
 */

const salon = { slug: 'fala', name: 'Studio Fala', timeZone: 'Europe/Warsaw' };
const owner = {
  user: { name: 'Anna Kowalska', email: 'anna@example.com' },
  business: { ...salon, role: 'owner' },
};

const visit = (id: number, startsAt: string) => ({
  id: `00000000-0000-4000-8000-${String(id).padStart(12, '0')}`,
  startsAt,
  endsAt: new Date(Date.parse(startsAt) + 45 * 60_000).toISOString(),
  status: 'confirmed',
  service: {
    id: '00000000-0000-4000-8000-000000000100',
    name: { pl: 'Strzyżenie', en: 'Haircut' },
  },
  customer: { name: `Klient ${id}`, email: `k${id}@example.com` },
});

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

type Handler = (route: Route) => Promise<void> | void;

/** Answers `/api/...` paths from a table; anything else is a test error. */
async function fakeApi(page: Page, handlers: Record<string, Handler>): Promise<string[]> {
  const asked: string[] = [];
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const key = `${route.request().method()} ${url.pathname}`;
    asked.push(key);
    const handler = handlers[key];
    if (handler) await handler(route);
    else await json(route, { error: 'not_found' }, 404);
  });
  return asked;
}

const later = new Date(Date.now() + 2 * 86_400_000);
later.setUTCHours(9, 0, 0, 0);

test('an API that fails shows a message, and "Spróbuj ponownie" loads again', async ({ page }) => {
  let calls = 0;
  await fakeApi(page, {
    'GET /api/auth/me': (route) => json(route, owner),
    'GET /api/v1/panel/bookings': (route) =>
      ++calls <= 3
        ? json(route, { error: 'internal' }, 500)
        : json(route, { timeZone: salon.timeZone, bookings: [], truncated: false }),
  });
  await page.goto('/panel/#agenda');
  await expect(page.getByRole('alert')).toHaveText('Coś poszło nie tak. Spróbuj ponownie.');
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click();
  await expect(page.getByText('Brak wizyt w tych dniach.')).toBeVisible();
  // The client tried the safe request three times (two retries) before showing the error.
  expect(calls).toBe(4);
});

test('a cut list says so, and a staff account sees the agenda without the team', async ({
  page,
}) => {
  const asked = await fakeApi(page, {
    'GET /api/auth/me': (route) => json(route, { ...owner, business: { ...salon, role: 'staff' } }),
    'GET /api/v1/panel/bookings': (route) =>
      json(route, {
        timeZone: salon.timeZone,
        bookings: [visit(1, later.toISOString())],
        truncated: true,
      }),
  });
  await page.goto('/panel/#agenda');
  await expect(page.locator('.visit')).toHaveCount(1);
  await expect(page.getByText('Pokazuję pierwsze wizyty. Zawęź zakres dni.')).toBeVisible();
  await expect(
    page.getByText('Konto pracownika: widzisz agendę i możesz odwoływać wizyty.'),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Zespół' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Zespół' })).toHaveCount(0);
  // A link typed by hand does not open the team either.
  await page.goto('/panel/#team');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pulpit');
  expect(asked).not.toContain('GET /api/v1/panel/team');
});

test('a session that ends while cancelling goes back to the sign-in', async ({ page }) => {
  await fakeApi(page, {
    'GET /api/auth/me': (route) => json(route, owner),
    'GET /api/v1/panel/bookings': (route) =>
      json(route, {
        timeZone: salon.timeZone,
        bookings: [visit(2, later.toISOString())],
        truncated: false,
      }),
    'GET /api/v1/panel/team': (route) => json(route, { members: [], invitations: [] }),
    [`POST /api/v1/panel/bookings/${visit(2, later.toISOString()).id}/cancel`]: (route) =>
      json(route, { error: 'unauthorized' }, 401),
  });
  await page.goto('/panel/#agenda');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: /^Odwołaj/ }).click();
  await expect(page.getByRole('link', { name: 'Zaloguj się' })).toBeVisible();
});

test('the team form explains each refusal of the API', async ({ page }) => {
  const answers = [
    { error: 'already_member', status: 409, text: 'Ta osoba jest już w zespole.' },
    {
      error: 'limit_reached',
      status: 409,
      text: 'Za dużo otwartych zaproszeń. Cofnij któreś, zanim dodasz kolejne.',
    },
    { error: 'validation_failed', status: 400, text: 'Wpisz poprawny adres e-mail.' },
  ];
  let next = 0;
  await fakeApi(page, {
    'GET /api/auth/me': (route) => json(route, owner),
    'GET /api/v1/panel/bookings': (route) =>
      json(route, { timeZone: salon.timeZone, bookings: [], truncated: false }),
    'GET /api/v1/panel/team': (route) => json(route, { members: [], invitations: [] }),
    'POST /api/v1/panel/team/invitations': (route) => {
      const answer = answers[next++]!;
      return json(route, { error: answer.error }, answer.status);
    },
  });
  await page.goto('/panel/#team');
  const email = page.getByLabel('Adres e-mail pracownika');
  for (const answer of answers) {
    await email.fill('ola@example.com');
    await page.getByRole('button', { name: 'Zaproś' }).click();
    await expect(page.getByText(answer.text)).toBeVisible();
  }
});
