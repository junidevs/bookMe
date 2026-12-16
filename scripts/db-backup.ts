/**
 * Encrypted backups of the local database, and a restore check. Built-in modules only.
 *
 *   node scripts/db-backup.ts backup  [--source docker|cluster] [--out backups]
 *   node scripts/db-backup.ts restore --in <file> --database <name> [--source docker|cluster]
 *   node scripts/db-backup.ts verify  [--source docker|cluster]   backup, restore into a new
 *                                                                 database, compare every table
 *
 * The key is 32 random bytes, base64, in BACKUP_KEY or in the file given by --key-file. Keep it
 * apart from the backups (in production: AWS KMS / Secrets Manager; see docs/aws.md).
 *
 * File format: "BKME1" | 12-byte IV | AES-256-GCM ciphertext of a `pg_dump -Fc` | 16-byte tag.
 * The cipher is Node's (OpenSSL); only the framing is ours. Any change to the file fails the tag.
 */
import { execFileSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const magic = Buffer.from('BKME1');
const ivLength = 12;
const tagLength = 16;

export function encrypt(plain: Buffer, key: Buffer): Buffer {
  if (key.length !== 32) throw new Error('BACKUP_KEY must be 32 bytes (base64)');
  const iv = randomBytes(ivLength);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(magic);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([magic, iv, body, cipher.getAuthTag()]);
}

export function decrypt(file: Buffer, key: Buffer): Buffer {
  if (key.length !== 32) throw new Error('BACKUP_KEY must be 32 bytes (base64)');
  if (file.length < magic.length + ivLength + tagLength || !file.subarray(0, 5).equals(magic)) {
    throw new Error('not a bookMe backup');
  }
  const iv = file.subarray(magic.length, magic.length + ivLength);
  const tag = file.subarray(file.length - tagLength);
  const body = file.subarray(magic.length + ivLength, file.length - tagLength);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(magic);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]);
}

const root = fileURLToPath(new URL('..', import.meta.url));
/** `pnpm dev` and the cluster name their database differently. */
const databases = {
  docker: { user: 'booking', name: 'booking' },
  cluster: { user: 'bookme', name: 'bookme' },
} as const;
let database: { user: string; name: string } = databases.docker;

/** How to run a command next to Postgres: in the `pnpm dev` container or in the cluster's pod. */
function runner(source: string): (args: string[], input?: Buffer) => Buffer {
  const prefix =
    source === 'cluster'
      ? [
          join(
            root,
            '.tools',
            process.platform === 'win32' ? 'kubectl-1.37.3.exe' : 'kubectl-1.37.3',
          ),
          '--kubeconfig',
          join(root, '.tools', 'kubeconfig'),
          '-n',
          'bookme',
          'exec',
          '-i',
          'statefulset/postgres',
          '--',
        ]
      : ['docker', 'exec', '-i', 'bookme-postgres'];
  return (args, input) => {
    const [command = '', ...rest] = [...prefix, ...args];
    return execFileSync(command, rest, {
      input,
      maxBuffer: 2 ** 31 - 1,
      stdio: ['pipe', 'pipe', 'inherit'],
    });
  };
}

function loadKey(keyFile: string | undefined): Buffer {
  const text = keyFile ? readFileSync(keyFile, 'utf8') : process.env['BACKUP_KEY'];
  if (!text) {
    throw new Error(
      "Set BACKUP_KEY (32 random bytes, base64), e.g. node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\"",
    );
  }
  return Buffer.from(text.trim(), 'base64');
}

function psql(run: ReturnType<typeof runner>, db: string, query: string): string {
  return run(['psql', '-U', database.user, '-d', db, '-At', '-c', query]).toString().trim();
}

/** Row counts of every table, to compare a restored database with the original. */
function counts(run: ReturnType<typeof runner>, db: string): Record<string, number> {
  const tables = psql(
    run,
    db,
    "select tablename from pg_tables where schemaname = 'public' order by tablename",
  )
    .split('\n')
    .filter(Boolean);
  return Object.fromEntries(
    tables.map((t) => [
      t,
      Number(psql(run, db, `select count(*) from public."${t.replaceAll('"', '')}"`)),
    ]),
  );
}

function main(): void {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      source: { type: 'string', default: 'docker' },
      out: { type: 'string', default: join(root, 'backups') },
      in: { type: 'string' },
      database: { type: 'string' },
      'key-file': { type: 'string' },
    },
  });
  const command = positionals[0];
  if (values.source !== 'docker' && values.source !== 'cluster') {
    throw new Error('--source is docker or cluster');
  }
  database = databases[values.source];
  const run = runner(values.source);
  const key = loadKey(values['key-file']);

  if (command === 'backup' || command === 'verify') {
    const dump = run(['pg_dump', '-U', database.user, '-d', database.name, '-Fc']);
    const file = encrypt(dump, key);
    mkdirSync(resolve(values.out), { recursive: true });
    const path = join(
      resolve(values.out),
      `${database.name}-${new Date().toISOString().replaceAll(':', '-')}.dump.enc`,
    );
    writeFileSync(path, file, { mode: 0o600 });
    console.log(`backup: ${path} (${file.length} bytes, encrypted)`);
    if (command === 'backup') return;

    // Restore into a fresh database and compare every table.
    const target = `${database.name}_restore_check`;
    run(['dropdb', '-U', database.user, '--if-exists', target]);
    run(['createdb', '-U', database.user, target]);
    run(
      ['pg_restore', '-U', database.user, '-d', target, '--no-owner', '--exit-on-error'],
      decrypt(readFileSync(path), key),
    );
    const original = counts(run, database.name);
    const restored = counts(run, target);
    run(['dropdb', '-U', database.user, target]);
    const same = JSON.stringify(original) === JSON.stringify(restored);
    console.log(`restore check: ${same ? 'every table has the same rows' : 'MISMATCH'}`);
    console.log(JSON.stringify({ original, restored }));
    if (!same) process.exitCode = 1;
    return;
  }

  if (command === 'restore') {
    if (!values.in || !values.database) throw new Error('restore needs --in and --database');
    if (values.database === database.name) {
      throw new Error(`Restore into a new database, not over "${database.name}".`);
    }
    run(['createdb', '-U', database.user, values.database]);
    run(
      ['pg_restore', '-U', database.user, '-d', values.database, '--no-owner', '--exit-on-error'],
      decrypt(readFileSync(values.in), key),
    );
    console.log(`restored into ${values.database}`);
    return;
  }

  console.error(
    'Usage: node scripts/db-backup.ts backup | restore | verify (see the top of the file)',
  );
  process.exitCode = 2;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
