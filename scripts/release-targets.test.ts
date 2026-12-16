import assert from 'node:assert/strict';
import { test } from 'node:test';
import { releaseTargets } from './release-targets.ts';

test('builds images only for released parts that have one', () => {
  assert.deepEqual(
    releaseTargets(['apps/api', 'packages/contracts', 'modules/calendar', 'apps/dev-idp'], {
      'apps/api': '0.2.0',
      'packages/contracts': '0.3.0',
      'modules/calendar': '1.3.0',
    }),
    ['api 0.2.0', 'calendar 1.3.0'],
  );
});
