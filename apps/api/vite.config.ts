import { defineConfig } from 'vite';

/** Node does not understand decorators, so Vite builds the API (SSR mode) for Node 26. */
export default defineConfig(({ mode }) => ({
  oxc: { decorator: { legacy: true } },
  build: {
    ssr: true,
    target: 'node24',
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    minify: false,
    rolldownOptions: {
      input: { main: 'src/main.ts', migrate: 'src/migrate.ts', seed: 'src/seed.ts' },
      output: { format: 'es', entryFileNames: '[name].js' },
    },
  },
  ssr: {
    // Workspace packages ship TypeScript, so they are bundled; npm packages stay external.
    noExternal: [/^@bookme\//],
    target: 'node',
  },
  logLevel: mode === 'development' ? 'warn' : 'info',
}));
