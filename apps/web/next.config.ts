import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const root = fileURLToPath(new URL('../../', import.meta.url));

const config: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: root,
  turbopack: { root },
  poweredByHeader: false,
  reactStrictMode: true,
  // The site has no <Image>: no /_next/image endpoint, and no sharp (a native module) at run time.
  images: { unoptimized: true },
  // Workspace packages ship TypeScript sources.
  transpilePackages: ['@bookme/contracts', '@bookme/i18n', '@bookme/ui'],
};

export default config;
