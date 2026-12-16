import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allowedScopes, checkBranch, checkTitle } from './check-names.ts';

const scopes = new Set(['calendar', 'web', 'docs', 'deps']);

test('accepts a conventional commit with a folder scope', () => {
  assert.equal(checkTitle('feat(calendar): widok tygodnia', scopes), null);
  assert.equal(checkTitle('fix(web)!: zmiana\n\nbody', scopes), null);
});

test('rejects commits without a scope or with an unknown one', () => {
  assert.match(checkTitle('feat: widok tygodnia', scopes) ?? '', /should look like/);
  assert.match(checkTitle('feat(kalendarz): widok', scopes) ?? '', /not a folder/);
  assert.match(checkTitle('feature(web): x', scopes) ?? '', /not one of/);
  assert.match(checkTitle('fix(web): koniec.', scopes) ?? '', /full stop/);
});

test('branches use type/kebab-case', () => {
  assert.equal(checkBranch('feat/calendar-week-view'), null);
  assert.equal(checkBranch('main'), null);
  assert.equal(checkBranch('dependabot/npm_and_yarn/x'), null);
  assert.notEqual(checkBranch('calendar-week-view'), null);
  assert.notEqual(checkBranch('feat/Calendar_Week'), null);
  assert.notEqual(checkBranch('wip/x'), null);
});

test('scopes come from the folders of the repository', () => {
  const real = allowedScopes();
  for (const name of ['tsconfig', 'scripts', 'docs', 'deps']) assert.ok(real.has(name), name);
});
