import { expect, test, type Page } from 'playwright/test';
import { calendar } from './helpers.ts';

const sceneCanvas = (page: Page) => page.locator('.scene-canvas');

/** The scene is live and has come to rest. */
async function live(page: Page): Promise<void> {
  await expect(page.locator('.scene')).toHaveAttribute('data-mode', 'live', { timeout: 30_000 });
  await expect(sceneCanvas(page)).toHaveAttribute('data-scene', 'idle', { timeout: 10_000 });
}

test('the still image follows the chosen service', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.scene-still')).toHaveAttribute('src', /station-1\.webp$/);
  await calendar(page).locator('bookme-tile').nth(1).click();
  await expect(page.locator('.scene-still')).toHaveAttribute('src', /station-2\.webp$/);
  // With reduced motion three.js never starts.
  await page.waitForTimeout(1500);
  await expect(page.locator('.scene')).toHaveAttribute('data-mode', 'still');
  await expect(sceneCanvas(page)).not.toHaveAttribute('data-scene', /.*/);
});

test.describe('3D scene', () => {
  // Software WebGL is set up for Chromium; other engines may fall back to the still image.
  test.skip(({ browserName }) => browserName !== 'chromium', 'WebGL runs in Chromium here');

  test('comes to rest within 5 seconds of every motion', async ({ page }) => {
    await page.goto('/');
    await live(page);
    const tiles = calendar(page).locator('bookme-tile');
    for (const index of [1, 2, 0]) {
      await tiles.nth(index).click();
      await expect(sceneCanvas(page)).toHaveAttribute('data-scene', 'moving');
      const started = Date.now();
      await expect(sceneCanvas(page)).toHaveAttribute('data-scene', 'idle', { timeout: 5_000 });
      expect(Date.now() - started).toBeLessThan(5_000);
    }
    // The wave under the pointer settles too once the pointer leaves.
    const box = await sceneCanvas(page).boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.3);
      await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.35, { steps: 5 });
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height + 40);
      await expect(sceneCanvas(page)).toHaveAttribute('data-scene', 'idle', { timeout: 5_000 });
    }
  });

  test('draws one pixel per CSS pixel and no multisampling on software WebGL', async ({ page }) => {
    await page.goto('/');
    await live(page);
    await expect(sceneCanvas(page)).toHaveAttribute('data-renderer', 'software');
    const { ratio, samples } = await sceneCanvas(page).evaluate((canvas: HTMLCanvasElement) => {
      const gl = canvas.getContext('webgl2');
      return {
        ratio: canvas.width / canvas.getBoundingClientRect().width,
        samples: gl?.getParameter(gl.SAMPLES),
      };
    });
    expect(ratio).toBeCloseTo(1, 1);
    expect(samples).toBe(0);
  });

  test('keeps a frame within 8 ms of CPU at 4× slowdown, or lowers its quality', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'measured on the desktop layout');
    await page.goto('/');
    await live(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await sceneCanvas(page).evaluate((canvas: HTMLCanvasElement) => {
      canvas.dataset['frameMax'] = '0';
    });
    await calendar(page).locator('bookme-tile').nth(2).click();
    const box = await sceneCanvas(page).boundingBox();
    if (box)
      await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.3, { steps: 10 });
    await expect(sceneCanvas(page)).toHaveAttribute('data-scene', 'idle', { timeout: 10_000 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const { average, slowest, quality } = await sceneCanvas(page).evaluate(
      (canvas: HTMLCanvasElement) => ({
        average: Number(canvas.dataset['frameAverage']),
        slowest: Number(canvas.dataset['frameMax']),
        quality: canvas.dataset['quality'],
      }),
    );
    console.log(
      `4× slowdown: ${average} ms per frame on average, slowest ${slowest} ms, quality ${quality ?? 'full'}`,
    );
    expect(average <= 8 || quality === 'reduced').toBe(true);
  });

  test('stays within its drawing budget: draw calls, triangles, GPU objects', async ({ page }) => {
    await page.goto('/');
    await live(page);
    const stats = await sceneCanvas(page).evaluate((canvas: HTMLCanvasElement) => ({
      calls: Number(canvas.dataset['drawCalls']),
      triangles: Number(canvas.dataset['triangles']),
      geometries: Number(canvas.dataset['geometries']),
      textures: Number(canvas.dataset['textures']),
    }));
    console.log(`salon: ${JSON.stringify(stats)}`);
    // Measured 16.12.2026: 58-63 calls, 144-145k triangles (with the shadow pass), 67 geometries,
    // 9 textures. The budget leaves room for small changes and catches an unmerged model.
    expect(stats.calls).toBeLessThanOrEqual(80);
    expect(stats.triangles).toBeLessThanOrEqual(180_000);
    expect(stats.geometries).toBeLessThanOrEqual(90);
    expect(stats.textures).toBeLessThanOrEqual(12);
  });

  test('the model turns with its buttons and a pin selects its service', async ({ page }) => {
    await page.goto('/');
    const model = page.locator('.model');
    await model.scrollIntoViewIfNeeded();
    await expect(model).toHaveAttribute('data-mode', 'live', { timeout: 30_000 });
    const canvas = page.locator('.model-canvas');
    await expect(canvas).toHaveAttribute('data-scene', 'idle', { timeout: 10_000 });
    const pin = page.locator('[data-pin="2"]');
    const before = await pin.boundingBox();
    await page.getByRole('button', { name: /Obróć salon w prawo|Turn the salon right/ }).click();
    await expect(canvas).toHaveAttribute('data-scene', 'idle', { timeout: 5_000 });
    const after = await pin.boundingBox();
    expect(Math.abs((after?.x ?? 0) - (before?.x ?? 0))).toBeGreaterThan(5);
    await pin.click();
    await expect(calendar(page).locator('bookme-tile[selected]').nth(0)).toContainText(
      /Koloryzacja|Colouring/,
    );
  });
});
