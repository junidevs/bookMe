/**
 * Every GitHub Action is pinned to a full commit SHA, with the tag in a comment.
 *
 *   node scripts/pin-actions.ts --check   fails when a workflow uses an action by tag (CI does this)
 *   node scripts/pin-actions.ts           replaces tags with SHAs, asking GitHub with `git ls-remote`
 *
 * Dependabot keeps the SHAs and their comments up to date afterwards.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const github = join(root, '.github');

/** `uses: owner/repo[/path]@ref`, with an optional comment after it. */
const usesLine =
  /^(?<indent>\s*-?\s*uses:\s*)(?<action>[\w.-]+\/[\w.-]+(?:\/[\w./-]+)?)@(?<ref>[\w.-]+)(?<rest>.*)$/u;
const sha = /^[0-9a-f]{40}$/u;

export interface Use {
  line: number;
  action: string;
  ref: string;
}

/** Actions used by tag or branch instead of a SHA. Local (`./`) and `docker://` uses are skipped. */
export function unpinned(text: string): Use[] {
  const found: Use[] = [];
  for (const [index, line] of text.split('\n').entries()) {
    const match = usesLine.exec(line);
    if (!match?.groups) continue;
    const { action = '', ref = '' } = match.groups;
    if (!sha.test(ref)) found.push({ line: index + 1, action, ref });
  }
  return found;
}

/** Replaces each tag with its SHA, keeping the tag in a comment: `@<sha> # v5`. */
export function pin(text: string, resolve: (repo: string, ref: string) => string): string {
  return text
    .split('\n')
    .map((line) => {
      const match = usesLine.exec(line);
      if (!match?.groups) return line;
      const { indent = '', action = '', ref = '', rest = '' } = match.groups;
      if (sha.test(ref)) return line;
      const repo = action.split('/').slice(0, 2).join('/');
      const comment = rest.replace(/^\s*#.*$/u, '');
      return `${indent}${action}@${resolve(repo, ref)} # ${ref}${comment}`;
    })
    .join('\n');
}

function lsRemote(repo: string, ref: string): string {
  const out = execFileSync(
    'git',
    ['ls-remote', `https://github.com/${repo}`, `refs/tags/${ref}`, `refs/tags/${ref}^{}`],
    { encoding: 'utf8' },
  );
  const lines = out.trim().split('\n').filter(Boolean);
  // An annotated tag points to a tag object; `^{}` gives the commit it stands for.
  const peeled = lines.find((l) => l.endsWith('^{}')) ?? lines[0];
  const commit = peeled?.split('\t')[0] ?? '';
  if (!sha.test(commit)) throw new Error(`No tag ${ref} in ${repo}`);
  return commit;
}

/** Workflows and local composite actions. */
function files(): string[] {
  return readdirSync(github, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.ya?ml$/u.test(f) && /^(workflows|actions)[\\/]/u.test(f))
    .map((f) => join(github, f));
}

function main(argv: string[]): number {
  const check = argv.includes('--check');
  let problems = 0;
  const cache = new Map<string, string>();
  for (const file of files()) {
    const text = readFileSync(file, 'utf8');
    if (check) {
      for (const use of unpinned(text)) {
        console.error(`${file}:${use.line}: ${use.action}@${use.ref} is not pinned to a SHA`);
        problems += 1;
      }
      continue;
    }
    const pinned = pin(text, (repo, ref) => {
      const key = `${repo}@${ref}`;
      if (!cache.has(key)) cache.set(key, lsRemote(repo, ref));
      return cache.get(key) ?? '';
    });
    if (pinned !== text) {
      writeFileSync(file, pinned);
      console.log(`pinned ${file}`);
    }
  }
  if (problems) console.error('Run `node scripts/pin-actions.ts` to pin them.');
  return problems ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = main(process.argv.slice(2));
}
