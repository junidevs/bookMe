'use client';
import type { SalonScene, SceneOptions } from '../scene/index.ts';
import { captureError } from './sentry.ts';

/**
 * When the page may run the 3D scene. Booking works without it: until three.js arrives, and
 * whenever it is not allowed, the page shows a still image.
 */
export function sceneAllowed(): boolean {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (connection?.saveData) return false;
  // Tests can force the still images.
  if (new URLSearchParams(location.search).has('no3d')) return false;
  return true;
}

export function hasWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const context = probe.getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return context !== null;
  } catch {
    return false;
  }
}

/** Resolves once the page has loaded and the browser has a quiet moment. */
export function afterLoad(): Promise<void> {
  return new Promise((done) => {
    const idle = (): void => {
      if ('requestIdleCallback' in window) requestIdleCallback(() => done(), { timeout: 1500 });
      else setTimeout(done, 200);
    };
    if (document.readyState === 'complete') idle();
    else addEventListener('load', idle, { once: true });
  });
}

/** three.js and the scene come in a separate chunk, fetched only here. */
export async function startScene(
  canvas: HTMLCanvasElement,
  options: SceneOptions,
): Promise<SalonScene> {
  const { createSalonScene } = await import('../scene/index.ts');
  return createSalonScene(canvas, options);
}

/** Logs an error and sends it to Sentry when the page has a DSN. */
export function report(error: unknown, context: string): void {
  console.warn(`bookMe: ${context}`, error);
  void captureError(error, context);
}

/** Minutes since midnight of an instant, in the salon's time zone. */
export function minutesIn(iso: string, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const value = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return value('hour') * 60 + value('minute');
}
