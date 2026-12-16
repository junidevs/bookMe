import assert from 'node:assert/strict';
import { test } from 'node:test';
import { damp, frameStep, longestMotion, tween } from './motion.ts';

test('a tween ends after its duration and lands on 1', () => {
  let value = -1;
  const item = tween(0, 1000, (t) => (value = t));
  assert.equal(item.step(500), true);
  assert.ok(value > 0 && value < 1);
  assert.equal(item.step(1000), false);
  assert.equal(value, 1);
});

test('damping comes to rest well within five seconds', () => {
  // The slowest damping in the scene: half-life 110 ms, from a full push or turn.
  let value = 1;
  let elapsed = 0;
  while (value !== 0) {
    value = damp(value, 0, 110, 16);
    elapsed += 16;
    assert.ok(elapsed < 5000, 'still moving after 5 s');
  }
  assert.ok(elapsed < 2000);
  assert.ok(longestMotion < 5000);
});

test('damping comes to rest in real time, even at one frame per second', () => {
  // Software WebGL in CI draws a frame in about a second; the motion must not need more frames.
  let value = 1;
  let now = 0;
  let last = 0;
  while (value !== 0) {
    now += 1000;
    value = damp(value, 0, 110, frameStep(now, last));
    last = now;
    assert.ok(now < 5000, `still moving after ${now} ms`);
  }
});

test('the first frame after a rest takes one ordinary step', () => {
  assert.equal(frameStep(5000, 0), 16);
  assert.equal(frameStep(5000, 3800), 1200);
});
