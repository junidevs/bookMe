/**
 * Runs several commands at once and stops them all when one exits, e.g. `vite build --watch`
 * next to `node --watch` for the API. Built-in modules only.
 *
 *   node scripts/run-parallel.ts "command one" "command two"
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';

const commands = process.argv.slice(2);
if (commands.length === 0) {
  console.error('Usage: node scripts/run-parallel.ts "<command>" ["<command>" ...]');
  process.exit(2);
}

const children: ChildProcess[] = commands.map((command) =>
  spawn(command, { shell: true, stdio: 'inherit', env: process.env }),
);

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
function stopAll(code: number): void {
  if (stopping) return;
  stopping = true;
  for (const child of children) killTree(child);
  process.exitCode = code;
}

for (const child of children) child.on('exit', (code) => stopAll(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => stopAll(0));
