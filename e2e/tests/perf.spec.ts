/**
 * What the booking page downloads, and when. Sizes are gzip sizes measured in the page, so they
 * do not depend on whether the server compresses (the local static server does not, nginx does).
 */
import { expect, test, type Page } from 'playwright/test';
import { calendar } from './helpers.ts';

/** JavaScript the page has loaded so far, with what each file is. */
async function scripts(page: Page) {
  return page.evaluate(async () => {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    const entries = (
      performance.getEntriesByType('resource') as PerformanceResourceTiming[]
    ).filter((e) => new URL(e.name).pathname.endsWith('.js'));
    const files = [];
    for (const e of entries) {
      // From the cache: the file was just loaded.
      const source = await fetch(e.name).then((r) => r.text());
      const gzip = new Blob([source]).stream().pipeThrough(new CompressionStream('gzip'));
      const compressed = await new Response(gzip).arrayBuffer();
      files.push({
        url: e.name,
        kib: compressed.byteLength / 1024,
        startedAfterLoad: e.startTime > nav.loadEventStart,
        three: source.includes('WebGLRenderer'),
        sentry: source.includes('__SENTRY__'),
      });
    }
    return files;
  });
}

test.describe('page weight', () => {
  test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'Chromium only');

  test('needs at most 300 KiB of JavaScript to book, and loads three.js only after the page', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(
      calendar(page)
        .locator('[data-testid=hour]')
        .or(calendar(page).locator('.time p.muted:not(:empty)')),
    ).toBeVisible();
    await expect(page.locator('.scene')).toHaveAttribute('data-mode', 'live', { timeout: 30_000 });
    const files = await scripts(page);
    // Everything but the scene: the page, the loader, the design system and the widgets.
    const booking = files.filter((f) => !f.three && !f.sentry).reduce((sum, f) => sum + f.kib, 0);
    const three = files.filter((f) => f.three);
    console.log(
      `JavaScript to book: ${booking.toFixed(1)} KiB; three.js: ${three.map((f) => f.kib.toFixed(1)).join(', ')} KiB`,
    );
    expect(booking).toBeLessThanOrEqual(300);
    expect(three).toHaveLength(1);
    expect(three[0]?.startedAfterLoad).toBe(true);
    // Sentry loads only with a DSN, and the test setup has none.
    expect(files.filter((f) => f.sentry)).toEqual([]);
  });

  test('never downloads three.js with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(calendar(page).locator('bookme-tile').first()).toBeVisible();
    await page.waitForTimeout(2000);
    expect((await scripts(page)).filter((f) => f.three)).toEqual([]);
  });

  test('never downloads three.js without WebGL', async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (type.startsWith('webgl')) return null;
        return (original as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest);
      } as typeof original;
    });
    await page.goto('/');
    await expect(calendar(page).locator('bookme-tile').first()).toBeVisible();
    await page.waitForTimeout(2000);
    await expect(page.locator('.scene')).toHaveAttribute('data-mode', 'still');
    expect((await scripts(page)).filter((f) => f.three)).toEqual([]);
  });
});
