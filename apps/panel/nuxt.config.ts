// The owner's panel: a static single-page app under /panel/. Data comes from the API with the
// session cookie; nothing is rendered on a server.
export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  ssr: false,
  devtools: { enabled: false },
  telemetry: false,
  app: {
    baseURL: '/panel/',
    head: {
      title: 'bookMe · Panel',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'robots', content: 'noindex' },
        { name: 'referrer', content: 'no-referrer' },
      ],
    },
  },
  css: ['@fontsource-variable/hanken-grotesk', '~/assets/panel.css'],
  vue: {
    compilerOptions: {
      isCustomElement: (tag: string) => tag.startsWith('bookme-'),
    },
  },
  build: {
    transpile: ['@bookme/contracts', '@bookme/i18n', '@bookme/ui'],
  },
  typescript: {
    strict: true,
  },
});
