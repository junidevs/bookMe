/**
 * Which images a release builds: only the parts release-please has just released.
 *
 *   PATHS_RELEASED='["apps/api","modules/calendar"]' node scripts/release-targets.ts
 *
 * Prints one `target version` pair per line, e.g. `api 0.2.0`. Parts without an image (shared
 * packages, the local sign-in server) are left out.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Bake targets of infra/docker/docker-bake.hcl, by folder. */
export const imageTargets: Record<string, string> = {
  'apps/api': 'api',
  'apps/web': 'web',
  'apps/panel': 'panel',
  'modules/calendar': 'calendar',
  'modules/booking-form': 'booking-form',
  'modules/reviews': 'reviews',
  'modules/loader': 'loader',
  'packages/ui': 'ui',
};

export function releaseTargets(paths: string[], versions: Record<string, string>): string[] {
  return paths.flatMap((path) => {
    const target = imageTargets[path];
    const version = versions[path];
    return target && version ? [`${target} ${version}`] : [];
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const paths = JSON.parse(process.env['PATHS_RELEASED'] ?? '[]') as string[];
  const manifest = fileURLToPath(new URL('../.release-please-manifest.json', import.meta.url));
  const versions = JSON.parse(readFileSync(manifest, 'utf8')) as Record<string, string>;
  for (const line of releaseTargets(paths, versions)) console.log(line);
}
