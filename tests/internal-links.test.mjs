import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

function runChecker(fixture) {
  const result = spawnSync(process.execPath, [
    'scripts/check-internal-links.mjs', `tests/fixtures/internal-links/${fixture}`,
  ], { cwd: new URL('../', import.meta.url), encoding: 'utf8' });
  if (result.error) throw result.error;
  return result;
}

test('registered Hub documents need no exported board page; local anchors are still checked', () => {
  const { status, stdout, stderr } = runChecker('valid');
  assert.equal(status, 0, stderr);
  assert.match(stdout, /Internal link check passed: 1 routes, 6 links/);
});

test('the independent entry does not exempt its prefix, unknown queries, fragments or other broken URLs', () => {
  const { status, stderr } = runChecker('invalid');
  assert.equal(status, 1);
  assert.match(stderr, /Found 13 broken internal link\(s\)/);
  for (const href of ['/plan/', '/plan/unknown', '/board/api/board/plan', '/plan-extra/',
    '/plan?unknown=1', '/plan?project=unknown', '/plan?project=continew-app&amp;version=1.0.0',
    '/plan?project=continew-admin#missing', '/plan#missing', '/board/?embed=1', '/missing']) {
    assert.ok(stderr.includes(JSON.stringify(href)), `expected an error for ${href}`);
  }
  assert.match(stderr, /missing fragment #missing on \//);
  assert.match(stderr, /backslash is invalid in URL/);
});
