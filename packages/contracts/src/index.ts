import { config } from 'zod/mini';

// Widgets run under a CSP without `unsafe-eval`, so schemas must not compile code.
config({ jitless: true });

export * from './schemas.ts';
export * from './events.ts';
export * from './client.ts';
export * from './time.ts';
export * from './demo.ts';
