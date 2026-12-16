import '@fontsource-variable/hanken-grotesk';
import './globals.css';
import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import { pageTokensCss } from '@bookme/ui/tokens';
import type { Lang } from '@bookme/i18n';
import { env } from '../env.ts';

/** The root layout of both language versions. */
export async function Document({ lang, children }: { lang: Lang; children: ReactNode }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang={lang} data-sentry-dsn={env.SENTRY_DSN}>
      <head>
        <style nonce={nonce} dangerouslySetInnerHTML={{ __html: pageTokensCss }} />
        <script type="module" async src={`${env.MFE_URL}loader/v1/loader.js`} nonce={nonce} />
      </head>
      <body>{children}</body>
    </html>
  );
}
