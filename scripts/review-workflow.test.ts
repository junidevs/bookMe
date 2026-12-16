// The guarantees of the CI review agent (security P3), checked on the workflow text.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const workflow = readFileSync(new URL('../.github/workflows/review.yml', import.meta.url), 'utf8');
const allowedTools = /--allowedTools "([^"]+)"/.exec(workflow)?.[1]?.split(',') ?? [];

test('the agent can read and comment, nothing more', () => {
  assert.ok(allowedTools.length > 0, 'allowedTools is set');
  for (const tool of allowedTools) {
    assert.match(
      tool,
      /^(Read|Glob|Grep|Bash\(gh pr (view|diff|comment):\*\)|mcp__github_inline_comment__create_inline_comment)$/,
      `unexpected tool ${tool}`,
    );
  }
  assert.doesNotMatch(workflow, /contents:\s*write/);
  assert.doesNotMatch(workflow, /actions:\s*write|id-token:\s*write/);
});

test('pull requests from forks get no run and no secrets', () => {
  assert.match(workflow, /head\.repo\.full_name == github\.repository/);
  assert.doesNotMatch(workflow, /pull_request_target/);
});

test('the instructions come from the base branch, and the PR text is untrusted', () => {
  assert.match(workflow, /ref: \$\{\{ github\.event\.pull_request\.base\.sha \}\}/);
  assert.match(workflow, /untrusted/);
  assert.match(workflow, /persist-credentials: false/);
  assert.doesNotMatch(workflow, /\$\{\{ github\.event\.pull_request\.(title|body)/);
});

test('time and cost are limited', () => {
  assert.match(workflow, /timeout-minutes: \d+/);
  assert.match(workflow, /--max-turns \d+/);
});
