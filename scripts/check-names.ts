/**
 * Checks commit messages, branch names and pull request titles.
 *
 *   node scripts/check-names.ts commit .git/COMMIT_EDITMSG
 *   node scripts/check-names.ts branch [name]      (current branch when omitted)
 *   node scripts/check-names.ts pr "feat(calendar): widok tygodnia"
 *
 * Commit and PR: `type(scope): subject`. The scope is required and must be the name of a folder:
 * a workspace package (apps/web -> web) or a top-level folder (docs, infra, scripts, ...).
 * Branch: `type/kebab-case`, e.g. feat/calendar-week-view.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const types = [
  'feat',
  'fix',
  'docs',
  'style',
  'refactor',
  'perf',
  'test',
  'build',
  'ci',
  'chore',
  'revert',
] as const;

/** Scopes that are not a folder: dependency bumps, releases and the repository root. */
const extraScopes = ['deps', 'release', 'repo'];

const root = fileURLToPath(new URL('..', import.meta.url));

function dirs(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path).filter((name) => statSync(join(path, name)).isDirectory());
}

export function allowedScopes(repoRoot = root): Set<string> {
  const scopes = new Set(extraScopes);
  for (const group of ['apps', 'modules', 'packages']) {
    for (const name of dirs(join(repoRoot, group))) scopes.add(name);
  }
  for (const name of dirs(repoRoot)) {
    if (name.startsWith('.') && name !== '.github') continue;
    if (name === 'node_modules') continue;
    scopes.add(name.replace(/^\./, ''));
  }
  return scopes;
}

const header = /^(?<type>[a-z]+)\((?<scope>[a-z0-9-]+)\)(?<breaking>!)?: (?<subject>\S.*)$/u;

export function checkTitle(title: string, scopes: Set<string>): string | null {
  const line = title.split('\n')[0]?.trim() ?? '';
  if (line.startsWith('Merge ') || line.startsWith('Revert "')) return null;
  const match = header.exec(line);
  if (!match?.groups) {
    return `"${line}" should look like "feat(calendar): widok tygodnia": type, scope in brackets, colon, subject.`;
  }
  const { type = '', scope = '', subject = '' } = match.groups;
  if (!(types as readonly string[]).includes(type)) {
    return `Type "${type}" is not one of: ${types.join(', ')}.`;
  }
  if (!scopes.has(scope)) {
    return `Scope "${scope}" is not a folder of this repository. Use one of: ${[...scopes].toSorted().join(', ')}.`;
  }
  if (subject.endsWith('.')) return 'The subject should not end with a full stop.';
  if (line.length > 100) return `The first line has ${line.length} characters; keep it under 100.`;
  return null;
}

const branchPattern = /^(?<type>[a-z]+)\/[a-z0-9]+(?:-[a-z0-9]+)*$/u;

export function checkBranch(branch: string): string | null {
  if (['main', 'HEAD'].includes(branch)) return null;
  if (branch.startsWith('release-please--') || branch.startsWith('dependabot/')) return null;
  const match = branchPattern.exec(branch);
  if (!match?.groups) {
    return `Branch "${branch}" should look like "feat/calendar-week-view": type, slash, words joined by hyphens.`;
  }
  const type = match.groups['type'] ?? '';
  if (!(types as readonly string[]).includes(type)) {
    return `Branch type "${type}" is not one of: ${types.join(', ')}.`;
  }
  return null;
}

function currentBranch(): string {
  return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim();
}

function main(argv: string[]): number {
  const [kind, value] = argv;
  let problem: string | null;
  switch (kind) {
    case 'commit': {
      const text = readFileSync(value ?? join(root, '.git/COMMIT_EDITMSG'), 'utf8');
      const message = text
        .split('\n')
        .filter((l) => !l.startsWith('#'))
        .join('\n');
      problem = checkTitle(message, allowedScopes());
      break;
    }
    case 'pr':
      problem = checkTitle(value ?? '', allowedScopes());
      break;
    case 'branch':
      problem = checkBranch(value ?? currentBranch());
      break;
    default:
      console.error(
        'Usage: node scripts/check-names.ts commit <file> | branch [name] | pr <title>',
      );
      return 2;
  }
  if (problem) {
    console.error(`check-names: ${problem}`);
    return 1;
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = main(process.argv.slice(2));
}
