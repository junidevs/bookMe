/**
 * `pnpm scene:images`: opens the 3D scene in Playwright and saves the still images shown before
 * (or instead of) the scene: three stations at 1600 × 724 and the model at 1000 × 760, as WebP in
 * apps/web/public/salon/.
 *
 * The scene's TypeScript is served with its types stripped and three.js through an import map, so
 * no bundler is needed.
 *
 *   node scripts/scene-images.ts                     writes the images into public/salon/
 *   node scripts/scene-images.ts --out <dir> --png   writes PNG previews elsewhere
 *   node scripts/scene-images.ts --serve 4400        serves the harness for manual testing
 */
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { stripTypeScriptTypes } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright';

const web = fileURLToPath(new URL('..', import.meta.url));
const sceneDir = join(web, 'src', 'scene');
const threeDir = join(web, 'node_modules', 'three');

const page = `<!doctype html>
<html><head><meta charset="utf-8"><title>scene</title>
<style>html,body{margin:0;height:100%;background:transparent;overflow:hidden}canvas{display:block;width:100vw;height:100vh}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/examples/jsm/":"/three/examples/jsm/"}}</script>
</head><body><canvas></canvas>
<script type="module">
import { createSalonScene } from '/scene/index.ts';
const params = new URLSearchParams(location.search);
const inset = Number(params.get('inset') ?? 0);
const canvas = document.querySelector('canvas');
window.scene = createSalonScene(canvas, {
  view: params.get('view') ?? 'salon',
  inset: () => inset,
  onFrame: (stations) => { window.stations = stations.map((s) => ({ x: Math.round(s.x), y: Math.round(s.y) })); },
});
if (params.has('time')) window.scene.setTime(Number(params.get('time')));
if (params.has('station')) window.scene.focus(Number(params.get('station')));
</script></body></html>`;

/** Serves the harness: the page, the scene with types stripped, and three.js. */
export function serve(port = 0): Promise<Server> {
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    const send = (status: number, type: string, body: string | Buffer): void => {
      res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
      res.end(body);
    };
    try {
      if (path === '/') return send(200, 'text/html; charset=utf-8', page);
      const scene = /^\/scene\/([a-z]+\.ts)$/.exec(path);
      if (scene?.[1]) {
        const source = readFileSync(join(sceneDir, scene[1]), 'utf8');
        return send(200, 'text/javascript; charset=utf-8', stripTypeScriptTypes(source));
      }
      const three = /^\/three\/((?:build|examples\/jsm)\/[\w/.-]+\.js)$/.exec(path);
      if (three?.[1] && !three[1].includes('..')) {
        return send(200, 'text/javascript; charset=utf-8', readFileSync(join(threeDir, three[1])));
      }
      send(404, 'text/plain', 'not found');
    } catch {
      send(404, 'text/plain', 'not found');
    }
  });
  return new Promise((done) => server.listen(port, '127.0.0.1', () => done(server)));
}

/** Chromium flags that give headless runs a software WebGL when there is no GPU. */
export const webglArgs = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
];

/** Where the pins stand over the still model, so the page can place them before 3D loads. */
async function writePins(tab: Page, size: { width: number; height: number }): Promise<void> {
  const stations = await tab.evaluate(() => (window as unknown as { stations: unknown }).stations);
  const body = `// Written by \`pnpm scene:images\`: where the stations are in /salon/model.webp, in px.
export const modelPins = ${JSON.stringify({ ...size, stations })} as const;
`;
  await writeFile(join(web, 'src', 'site', 'model-pins.ts'), body);
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      out: { type: 'string', default: join(web, 'public', 'salon') },
      png: { type: 'boolean', default: false },
      time: { type: 'string', default: '660' },
      serve: { type: 'string' },
    },
  });
  if (values.serve) {
    await serve(Number(values.serve));
    console.log(`scene harness: http://127.0.0.1:${values.serve}/?view=salon&station=0&inset=512`);
    return;
  }
  const server = await serve();
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const out = resolve(values.out);
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch({ args: webglArgs });
  const shots = [
    ...[0, 1, 2].map((station) => ({
      name: `station-${station + 1}`,
      size: { width: 1600, height: 724 },
      query: `view=salon&station=${station}&inset=512&time=${values.time}`,
    })),
    { name: 'model', size: { width: 1000, height: 760 }, query: `view=model&time=${values.time}` },
  ];
  try {
    for (const shot of shots) {
      const tab = await browser.newPage({ viewport: shot.size, deviceScaleFactor: 1 });
      const errors: string[] = [];
      tab.on('pageerror', (error) => errors.push(error.message));
      tab.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await tab.goto(`${origin}/?${shot.query}`);
      await tab.waitForFunction(
        () => document.querySelector('canvas')?.dataset['scene'] === 'idle',
        null,
        {
          timeout: 20_000,
        },
      );
      if (errors.length) throw new Error(`${shot.name}: ${errors.join('\n')}`);
      const png = await tab.screenshot({ omitBackground: true, type: 'png' });
      if (values.png) {
        await writeFile(join(out, `${shot.name}.png`), png);
      } else {
        const webp = await tab.evaluate(async (base64: string) => {
          const bitmap = await createImageBitmap(
            await (await fetch(`data:image/png;base64,${base64}`)).blob(),
          );
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
          canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
          const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
          const bytes = new Uint8Array(await blob.arrayBuffer());
          let binary = '';
          for (const byte of bytes) binary += String.fromCharCode(byte);
          return btoa(binary);
        }, png.toString('base64'));
        await writeFile(join(out, `${shot.name}.webp`), Buffer.from(webp, 'base64'));
      }
      if (shot.name === 'model' && !values.png) await writePins(tab, shot.size);
      console.log(`saved ${shot.name}`);
      await tab.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
