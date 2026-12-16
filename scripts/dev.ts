/**
 * `pnpm dev`: bookMe for work on the code, with live reload, on http://localhost:8080.
 * `node scripts/dev.ts --built`: the same from production builds (`pnpm build` first), for e2e.
 *
 * Writes the .env files it needs (keeping an existing client secret), starts Postgres in Docker,
 * runs migrations and the seed, then every part behind one gateway with the cluster's paths.
 * Built-in modules only.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env['BOOKME_PORT'] ?? 8080);
const embedPort = Number(process.env['BOOKME_EMBED_PORT'] ?? port + 1);
const built = process.argv.includes('--built');
const origin = `http://localhost:${port}`;

export const container = 'bookme-postgres';
export const databaseUrl = 'postgres://booking:booking@localhost:5432/booking';

/** Development ports behind the gateway; the gateway itself takes BOOKME_PORT. */
export const ports = { api: 3100, panel: 3101, web: 3102, mfe: 3103, idp: 3104 } as const;

export function parseEnv(text: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (match?.[1]) values[match[1]] = (match[2] ?? '').trim();
  }
  return values;
}

function readEnv(path: string): Record<string, string> {
  return existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {};
}

function writeEnv(path: string, values: Record<string, string>): void {
  const lines = ['# Written by scripts/dev.ts for local development only.'];
  for (const [key, value] of Object.entries(values)) lines.push(`${key}=${value}`);
  writeFileSync(path, `${lines.join('\n')}\n`, { mode: 0o600 });
}

/** The .env files of the API, dev-idp and the page. The client secret is made once and kept. */
export function envFiles(secret: string): Record<string, Record<string, string>> {
  return {
    'apps/api/.env': {
      PORT: String(ports.api),
      HOST: '127.0.0.1',
      DATABASE_URL: databaseUrl,
      PUBLIC_URL: origin,
      OIDC_ISSUER: `${origin}/idp`,
      OIDC_INTERNAL_URL: `http://127.0.0.1:${ports.idp}/idp`,
      OIDC_CLIENT_ID: 'bookme-panel',
      OIDC_CLIENT_SECRET: secret,
      TRUST_PROXY: '127.0.0.1',
      // Every browser on this machine is 127.0.0.1 to the API: one budget for all of them.
      RATE_LIMIT_PER_MINUTE: '1200',
      RATE_LIMIT_STRICT_PER_MINUTE: '120',
    },
    'apps/dev-idp/.env': {
      PORT: String(ports.idp),
      HOST: '127.0.0.1',
      IDP_ISSUER: `${origin}/idp`,
      IDP_CLIENT_ID: 'bookme-panel',
      IDP_CLIENT_SECRET: secret,
      IDP_REDIRECT_URIS: `${origin}/api/auth/callback`,
    },
    'apps/web/.env': {
      API_INTERNAL_URL: `http://127.0.0.1:${ports.api}`,
    },
  };
}

/** pnpm is a .cmd script on Windows and needs a shell; docker and node must not get one. */
const needsShell = (command: string): boolean => process.platform === 'win32' && command === 'pnpm';

function sh(command: string, args: readonly string[]): { ok: boolean; out: string } {
  const result = spawnSync(command, args, {
    cwd: repo,
    encoding: 'utf8',
    shell: needsShell(command),
  });
  return { ok: result.status === 0, out: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

function must(command: string, args: readonly string[]): void {
  const result = spawnSync(command, args, {
    cwd: repo,
    stdio: 'inherit',
    shell: needsShell(command),
  });
  if (result.status !== 0) {
    console.error(`\n✖ Polecenie się nie udało: ${[command, ...args].join(' ')}`);
    process.exit(1);
  }
}

async function postgres(): Promise<void> {
  if (!sh('docker', ['info']).ok) {
    console.error('✖ Docker nie działa: uruchom Docker Desktop i spróbuj ponownie.');
    process.exit(1);
  }
  const state = sh('docker', ['inspect', '--format', '{{.State.Running}}', container]);
  if (!state.ok) {
    must('docker', [
      'run',
      '--detach',
      '--name',
      container,
      '--env',
      'POSTGRES_USER=booking',
      '--env',
      'POSTGRES_PASSWORD=booking',
      '--env',
      'POSTGRES_DB=booking',
      '--publish',
      '127.0.0.1:5432:5432',
      '--volume',
      'bookme-pgdata:/var/lib/postgresql',
      'postgres:18.7',
    ]);
  } else if (state.out.trim() !== 'true') {
    must('docker', ['start', container]);
  }
  for (let i = 0; i < 60; i++) {
    if (sh('docker', ['exec', container, 'pg_isready', '-U', 'booking', '-d', 'booking']).ok) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  // A second database for `pnpm test:integration`.
  const exists = sh('docker', [
    'exec',
    container,
    'psql',
    '-U',
    'booking',
    '-tAc',
    "select 1 from pg_database where datname = 'booking_test'",
  ]);
  if (exists.out.trim() !== '1')
    must('docker', ['exec', container, 'createdb', '-U', 'booking', 'booking_test']);
}

const children: ChildProcess[] = [];

function start(name: string, command: string, cwd = repo, env: Record<string, string> = {}): void {
  const child = spawn(command, { cwd, shell: true, env: { ...process.env, ...env } });
  const prefix = `[${name}] `;
  const forward = (stream: NodeJS.WriteStream) => (chunk: Buffer) => {
    for (const line of chunk.toString().split(/\r?\n/))
      if (line) stream.write(`${prefix}${line}\n`);
  };
  child.stdout?.on('data', forward(process.stdout));
  child.stderr?.on('data', forward(process.stderr));
  child.on('exit', (code) => {
    if (!stopping) {
      console.error(`${prefix}zakończył się (kod ${code}); zatrzymuję resztę.`);
      stop(1);
    }
  });
  children.push(child);
}

/** Stops a child with everything it started. On Windows a signal reaches only the shell. */
function killTree(child: ChildProcess): void {
  if (child.exitCode !== null || child.pid === undefined) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

let stopping = false;
function stop(code: number): void {
  if (stopping) return;
  stopping = true;
  for (const child of children) killTree(child);
  process.exitCode = code;
}

async function main(): Promise<void> {
  const secret =
    readEnv(join(repo, 'apps/api/.env'))['OIDC_CLIENT_SECRET'] ??
    randomBytes(24).toString('base64url');
  for (const [file, values] of Object.entries(envFiles(secret))) writeEnv(join(repo, file), values);

  await postgres();

  if (!built) must('pnpm', ['--filter', '@bookme/api', 'build']);
  const api = join(repo, 'apps/api');
  must('node', ['--env-file=apps/api/.env', 'apps/api/dist/migrate.js']);
  must('node', ['--env-file=apps/api/.env', 'apps/api/dist/seed.js']);

  const node = process.execPath;
  const staticServer = `"${node}" scripts/static-server.ts`;
  if (built) {
    start('api', `"${node}" --env-file=.env dist/main.js`, api);
    start('web', `pnpm exec next start --port ${ports.web}`, join(repo, 'apps/web'), {
      API_INTERNAL_URL: `http://127.0.0.1:${ports.api}`,
    });
    start(
      'panel',
      `${staticServer} --port ${ports.panel} --root apps/panel/.output/public --prefix /panel/`,
    );
    start('mfe', `${staticServer} --port ${ports.mfe} --mfe`);
  } else {
    start('api', 'pnpm --filter @bookme/api dev');
    start('web', 'pnpm --filter @bookme/web dev');
    start('panel', 'pnpm --filter @bookme/panel dev');
    // Modules rebuild on change; the Angular form and the loader are built once.
    must('pnpm', [
      'exec',
      'turbo',
      'run',
      'build',
      '--filter=@bookme/ui',
      '--filter=./modules/*',
      '--output-logs=errors-only',
    ]);
    start(
      'modules',
      'pnpm --parallel --filter @bookme/ui --filter @bookme/calendar --filter @bookme/reviews run dev',
    );
    start('mfe', `${staticServer} --port ${ports.mfe} --mfe --no-cache`);
  }
  start('idp', `"${node}" --env-file=.env src/main.ts`, join(repo, 'apps/dev-idp'));
  start('gateway', `"${node}" scripts/dev-gateway.ts`, repo, { BOOKME_PORT: String(port) });
  start('embed', `${staticServer} --port ${embedPort} --root examples/embed --origin ${origin}`);

  console.log(`
bookMe (${built ? 'build' : 'dev'}):
  Strona rezerwacji   ${origin}
  Panel właściciela   ${origin}/panel/   (login: anna, dowolne hasło)
  Cudza strona        http://localhost:${embedPort}
`);
}

if (import.meta.main) {
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => stop(0));
  void main();
}
