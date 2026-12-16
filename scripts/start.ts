/**
 * `pnpm start`, `pnpm stop`, `pnpm reset`: the whole of bookMe in a local Kubernetes (k3d).
 *
 * Built-in Node modules only, so it runs on a fresh clone before `pnpm install`. Needs Docker.
 * k3d and kubectl are downloaded at pinned versions into .tools/ and checked against SHA-256
 * sums written below; nothing is installed globally and ~/.kube/config is left alone.
 *
 *   BOOKME_PORT=8080 BOOKME_EMBED_PORT=8081 node scripts/start.ts [--stop | --reset]
 */
import { spawnSync, type SpawnSyncOptions } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const tools = join(repo, '.tools');
/** The generated overlay lives outside infra/k8s/local; inside it Kustomize sees a cycle. */
const generated = join(tools, 'k8s');
const imageDir = join(tools, 'images');
const kubeconfig = join(tools, 'kubeconfig');
const statePath = join(tools, 'state.json');

export const cluster = 'bookme';
export const namespace = 'bookme';
export const k3sImage = 'rancher/k3s:v1.37.3-k3s1';
export const postgresImage = 'postgres:18.7';

type Platform = 'linux-amd64' | 'linux-arm64' | 'darwin-amd64' | 'darwin-arm64' | 'windows-amd64';

interface Tool {
  version: string;
  url: (p: Platform) => string;
  sha256: Record<Platform, string>;
}

/** Sums from the release pages (k3d checksums.txt, dl.k8s.io *.sha256), 16 Dec 2026. */
export const toolset: Record<'k3d' | 'kubectl', Tool> = {
  k3d: {
    version: '5.9.0',
    url: (p) =>
      `https://github.com/k3d-io/k3d/releases/download/v5.9.0/k3d-${p}${p.startsWith('windows') ? '.exe' : ''}`,
    sha256: {
      'linux-amd64': '06d8f25bc3a971c4eb29e0ff08429b180402db0f4dec838c9eac427e296800a0',
      'linux-arm64': '03cde5cf23e6e8e67de5a039ecf26e5b85aca82fba3e5d13dadf904cd218a250',
      'darwin-amd64': 'b4aabc37534f95b9c764e7823f2df923f50d57600837aa60a06266cce47db732',
      'darwin-arm64': 'fe106541d5d0a3f18debcd4d432a16f8c0ce3e6ddc06f8fbb6f696a122313e00',
      'windows-amd64': '49d0b9c796f5b8ba6f58a1dd5469e8b7b34bf9b6ce9078633eedb2789680a034',
    },
  },
  kubectl: {
    version: '1.37.3',
    url: (p) => {
      const [os, cpu] = p.split('-');
      return `https://dl.k8s.io/release/v1.37.3/bin/${os}/${cpu}/kubectl${os === 'windows' ? '.exe' : ''}`;
    },
    sha256: {
      'linux-amd64': '9a1b55af2795b25dd288dbef62387db9b5530087ab918d28c6ad067f2e3cb07c',
      'linux-arm64': 'da160b41491cc5c5e575d78bb665810fb900f70fad666d834094b24ec56d304f',
      'darwin-amd64': '82db1bc2b466e9f46ed36d609d8c10523a425664e6e648a666df252b9502fe9e',
      'darwin-arm64': '7ac1234e7731e902e5ab2153e2ed29bbe7abddd7b0be5ffd94afb7df47da8f27',
      'windows-amd64': '98ee2ce86421b2e2ff24b4d3c081883487694371b8ca2e40e125f413677a5337',
    },
  },
};

/** Images built by infra/docker/docker-bake.hcl, one per part. */
export const images = [
  'api',
  'web',
  'panel',
  'dev-idp',
  'embed',
  'ui',
  'loader',
  'calendar',
  'booking-form',
  'reviews',
] as const;

export function currentPlatform(
  os: string = process.platform,
  cpu: string = process.arch,
): Platform | null {
  const name = os === 'win32' ? 'windows' : os;
  const arch = cpu === 'x64' ? 'amd64' : cpu;
  const p = `${name}-${arch}`;
  return p in toolset.k3d.sha256 ? (p as Platform) : null;
}

class Stop extends Error {}

/** Ends with one sentence that says what to do. */
function fail(message: string): never {
  throw new Stop(message);
}

const step = (text: string): void => console.log(`\n▸ ${text}`);

function run(command: string, args: readonly string[], options: SpawnSyncOptions = {}): string {
  const result = spawnSync(command, args, { encoding: 'utf8', cwd: repo, ...options });
  if (result.error) fail(`Could not run ${command}: ${result.error.message}`);
  if (result.status !== 0) {
    if (options.stdio !== 'inherit')
      process.stderr.write(`${result.stdout ?? ''}${result.stderr ?? ''}`);
    fail(`Command failed: ${[command, ...args].join(' ')}`);
  }
  return typeof result.stdout === 'string' ? result.stdout : '';
}

function tryRun(command: string, args: readonly string[]): { ok: boolean; out: string } {
  const result = spawnSync(command, args, { encoding: 'utf8', cwd: repo });
  return { ok: result.status === 0, out: `${result.stdout ?? ''}` };
}

export function portFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once('error', () => resolve(false));
    server.listen({ port, host: '0.0.0.0', exclusive: true }, () =>
      server.close(() => resolve(true)),
    );
  });
}

export const sha256 = (data: Uint8Array): string => createHash('sha256').update(data).digest('hex');

/** Downloads a tool once, keeps it only if its SHA-256 matches, and returns its path. */
async function ensureTool(name: keyof typeof toolset, platform: Platform): Promise<string> {
  const tool = toolset[name];
  const path = join(
    tools,
    `${name}-${tool.version}${platform.startsWith('windows') ? '.exe' : ''}`,
  );
  const expected = tool.sha256[platform];
  if (existsSync(path) && sha256(readFileSync(path)) === expected) return path;
  console.log(`  downloading ${name} ${tool.version}`);
  const response = await fetch(tool.url(platform), { redirect: 'follow' }).catch(() => null);
  if (!response?.ok) fail(`Could not download ${name}: check the internet connection.`);
  const data = new Uint8Array(await response.arrayBuffer());
  const actual = sha256(data);
  if (actual !== expected)
    fail(`The SHA-256 of the downloaded ${name} does not match (${actual}); not running it.`);
  mkdirSync(tools, { recursive: true });
  writeFileSync(`${path}.part`, data);
  chmodSync(`${path}.part`, 0o755);
  renameSync(`${path}.part`, path);
  return path;
}

interface State {
  port: number;
  embedPort: number;
  /** Image IDs already imported into the cluster, so unchanged images are skipped. */
  imported: Record<string, string>;
}

function readState(): State | null {
  try {
    return JSON.parse(readFileSync(statePath, 'utf8')) as State;
  } catch {
    return null;
  }
}

const writeState = (state: State): void =>
  writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);

type ClusterStatus = 'missing' | 'stopped' | 'running';

/** From Docker itself, so it is known before k3d is downloaded. */
function clusterStatus(): ClusterStatus {
  const { ok, out } = tryRun('docker', [
    'inspect',
    '--format',
    '{{.State.Running}}',
    `k3d-${cluster}-server-0`,
  ]);
  if (!ok) return 'missing';
  return out.trim() === 'true' ? 'running' : 'stopped';
}

/** The generated overlay: local plus the ports and the image tags of this build. */
export function overlay(port: number, tags: Record<string, string>): string {
  const origin = `http://localhost:${port}`;
  const lines = [
    '# Written by scripts/start.ts. Do not edit; it is rewritten on every `pnpm start`.',
    'apiVersion: kustomize.config.k8s.io/v1beta1',
    'kind: Kustomization',
    'resources:',
    '  - ../../infra/k8s/local',
    'configMapGenerator:',
    '  - name: bookme-urls',
    '    behavior: merge',
    '    literals:',
    `      - PUBLIC_URL=${origin}`,
    `      - OIDC_ISSUER=${origin}/idp`,
    `      - IDP_ISSUER=${origin}/idp`,
    `      - IDP_REDIRECT_URIS=${origin}/api/auth/callback`,
    '  - name: embed-origin',
    '    behavior: replace',
    '    files:',
    '      - origin.conf',
    'images:',
    ...Object.entries(tags).flatMap(([name, tag]) => [
      `  - name: bookme/${name}`,
      `    newTag: ${tag}`,
    ]),
    '',
  ];
  return lines.join('\n');
}

async function waitFor(url: string, seconds: number): Promise<boolean> {
  const until = Date.now() + seconds * 1000;
  while (Date.now() < until) {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) }).catch(() => null);
    if (response?.ok) return true;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return false;
}

async function main(): Promise<void> {
  const mode = process.argv.includes('--stop')
    ? 'stop'
    : process.argv.includes('--reset')
      ? 'reset'
      : 'start';
  const port = Number(process.env['BOOKME_PORT'] ?? 8080);
  const embedPort = Number(process.env['BOOKME_EMBED_PORT'] ?? 8081);
  for (const p of [port, embedPort]) {
    if (!Number.isInteger(p) || p < 1 || p > 65535) fail(`Invalid port number: ${p}.`);
  }

  if (!tryRun('docker', ['info', '--format', '{{.ServerVersion}}']).ok) {
    fail('Docker is not running: start Docker Desktop (or the docker service) and try again.');
  }
  const platform = currentPlatform();
  if (!platform) fail(`This system (${process.platform} ${process.arch}) is not supported by k3d.`);

  // Ports first, before anything is downloaded. A running cluster holds them itself.
  let status = clusterStatus();
  let state = readState();
  if (
    mode === 'start' &&
    status !== 'missing' &&
    state &&
    (state.port !== port || state.embedPort !== embedPort)
  ) {
    fail(
      `The cluster runs on ports ${state.port} and ${state.embedPort}; to change them, run \`pnpm reset\`.`,
    );
  }
  if (mode !== 'stop' && (status !== 'running' || mode === 'reset')) {
    for (const p of [port, embedPort]) {
      // After a reset the cluster's own ports are freed, so only foreign ones count.
      if (
        mode === 'reset' &&
        status === 'running' &&
        state &&
        (p === state.port || p === state.embedPort)
      )
        continue;
      if (!(await portFree(p))) {
        fail(
          `Port ${p} is in use: close the program that uses it or choose another one, e.g. ` +
            `BOOKME_PORT=9080 BOOKME_EMBED_PORT=9081 pnpm start.`,
        );
      }
    }
  }

  step('Tools in .tools/');
  const k3d = await ensureTool('k3d', platform);
  const kubectl = await ensureTool('kubectl', platform);
  const kube = (...args: string[]): string => run(kubectl, ['--kubeconfig', kubeconfig, ...args]);
  const kubeLive = (...args: string[]): void => {
    run(kubectl, ['--kubeconfig', kubeconfig, ...args], { stdio: 'inherit' });
  };

  if (mode === 'stop') {
    if (status === 'running') run(k3d, ['cluster', 'stop', cluster], { stdio: 'inherit' });
    console.log('\nStopped. The data stays; `pnpm start` resumes the cluster.');
    return;
  }
  if (mode === 'reset' && status !== 'missing') {
    step('Deleting the cluster with its data');
    run(k3d, ['cluster', 'delete', cluster], { stdio: 'inherit' });
    status = 'missing';
    state = null;
  }

  step('Building images (docker buildx bake)');
  run('docker', ['buildx', 'bake', '-f', 'infra/docker/docker-bake.hcl', '--load'], {
    stdio: 'inherit',
    env: { ...process.env, TAG: 'local' },
  });
  if (!tryRun('docker', ['image', 'inspect', postgresImage]).ok) {
    run('docker', ['pull', postgresImage], { stdio: 'inherit' });
  }
  const tags: Record<string, string> = {};
  for (const name of images) {
    const id = run('docker', [
      'image',
      'inspect',
      '--format',
      '{{.Id}}',
      `bookme/${name}:local`,
    ]).trim();
    // A tag per content: a changed image gets a new tag, so Kubernetes rolls it out.
    tags[name] = id.replace(/^sha256:/, '').slice(0, 16);
    run('docker', ['tag', `bookme/${name}:local`, `bookme/${name}:${tags[name]}`]);
  }

  if (status === 'missing') {
    step('Creating the k3d cluster');
    run(
      k3d,
      [
        'cluster',
        'create',
        cluster,
        '--image',
        k3sImage,
        '--servers',
        '1',
        '--agents',
        '0',
        '-p',
        `${port}:80@loadbalancer`,
        '-p',
        `${embedPort}:30081@loadbalancer`,
        '--kubeconfig-update-default=false',
        '--kubeconfig-switch-context=false',
        '--wait',
      ],
      { stdio: 'inherit' },
    );
    state = { port, embedPort, imported: {} };
  } else if (status === 'stopped') {
    step('Resuming the k3d cluster');
    run(k3d, ['cluster', 'start', cluster, '--wait'], { stdio: 'inherit' });
  }
  state ??= { port, embedPort, imported: {} };
  writeState(state);

  // A kubeconfig of our own, so the user's ~/.kube/config stays untouched.
  const config = run(k3d, ['kubeconfig', 'get', cluster]).replace(
    /server: https:\/\/(0\.0\.0\.0|host\.docker\.internal)/,
    'server: https://127.0.0.1',
  );
  writeFileSync(kubeconfig, config, { mode: 0o600 });

  step('Loading images into the cluster');
  const toImport = images
    .filter((name) => state.imported[name] !== tags[name])
    .map((name) => `bookme/${name}:${tags[name]}`);
  if (!state.imported['postgres']) toImport.push(postgresImage);
  if (toImport.length > 0) {
    // One platform per tarball: Docker's containerd store keeps whole multi-platform indexes,
    // whose missing blobs make the import into k3s fail.
    const serverArch = run('docker', ['version', '--format', '{{.Server.Arch}}']).trim();
    mkdirSync(imageDir, { recursive: true });
    // Straight into the node's containerd, one image at a time: `k3d image import` mangles
    // Windows paths.
    const node = `k3d-${cluster}-server-0`;
    for (const image of toImport) {
      console.log(`  ${image}`);
      const file = join(imageDir, 'image.tar');
      run('docker', ['save', '--platform', `linux/${serverArch}`, '-o', file, image]);
      run('docker', ['cp', file, `${node}:/tmp/image.tar`]);
      rmSync(file, { force: true });
      run('docker', [
        'exec',
        node,
        'ctr',
        '-n',
        'k8s.io',
        'images',
        'import',
        '--platform',
        `linux/${serverArch}`,
        '/tmp/image.tar',
      ]);
      run('docker', ['exec', node, 'rm', '-f', '/tmp/image.tar']);
    }
    // Ask the node itself whether every image is there.
    const present = run('docker', ['exec', node, 'crictl', 'images']);
    const missing = toImport.filter((image) => {
      const [name = '', tag = ''] = image.split(':');
      return !new RegExp(`${name.replace(/[.]/g, '\\.')}\\s+${tag.replace(/[.]/g, '\\.')}\\s`).test(
        present,
      );
    });
    if (missing.length > 0)
      fail(`Images did not reach the cluster: ${missing.join(', ')}. Run \`pnpm reset\`.`);
    for (const name of images) state.imported[name] = tags[name] ?? '';
    state.imported['postgres'] = postgresImage;
    writeState(state);
  } else {
    console.log('  no changes');
  }

  step('Deploying infra/k8s/local');
  mkdirSync(generated, { recursive: true });
  writeFileSync(join(generated, 'kustomization.yaml'), overlay(port, tags));
  writeFileSync(
    join(generated, 'origin.conf'),
    `sub_filter 'http://localhost:8080' 'http://localhost:${port}';\n`,
  );
  kubeLive('apply', '-k', generated);

  step('Waiting for Postgres, the API and the rest');
  kubeLive('-n', namespace, 'rollout', 'status', 'statefulset/postgres', '--timeout=300s');
  const deployments = kube('-n', namespace, 'get', 'deployments', '-o', 'name').trim().split(/\s+/);
  for (const d of deployments) kubeLive('-n', namespace, 'rollout', 'status', d, '--timeout=300s');

  // Migrations already ran in the API's init container; the seed only refreshes demo bookings.
  step('Demo data');
  kubeLive('-n', namespace, 'exec', 'deploy/api', '-c', 'api', '--', 'node', 'dist/seed.js');

  step('Checking the addresses');
  const origin = `http://localhost:${port}`;
  const checks = [
    `${origin}/`,
    `${origin}/panel/`,
    `${origin}/api/v1/businesses/fala`,
    `${origin}/mfe/loader/v1/loader.js`,
    `http://localhost:${embedPort}/`,
  ];
  for (const url of checks) {
    if (!(await waitFor(url, 120)))
      fail(
        `${url} does not respond; see \`pnpm exec kubectl --kubeconfig .tools/kubeconfig -n bookme get pods\`.`,
      );
  }

  console.log(`
bookMe is running.

  Booking page        ${origin}
  Owner panel         ${origin}/panel/   (login: anna, any password)
  Third-party site    http://localhost:${embedPort}

  pnpm stop    stops it (the data stays)
  pnpm reset   deletes the cluster with its data and starts again
  kubectl:     ${kubectl} --kubeconfig ${kubeconfig} -n ${namespace} get pods
`);
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    if (error instanceof Stop) {
      console.error(`\n✖ ${error.message}`);
    } else {
      console.error(error);
    }
    process.exitCode = 1;
  });
}
