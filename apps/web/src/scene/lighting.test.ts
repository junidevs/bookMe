import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lightAt, sunKeys } from './lighting.ts';

test('the sun matches its keyframes at 9:00, 12:45 and 16:30', () => {
  for (const key of sunKeys) {
    const light = lightAt(key.minutes);
    assert.equal(light.intensity, key.intensity);
    assert.deepEqual(light.position, [...key.position]);
    light.colour.forEach((c, i) => assert.ok(Math.abs(c - (key.colour[i] ?? 0)) < 1e-9));
  }
});

test('between keyframes the light changes smoothly, outside them it holds', () => {
  let previous = lightAt(9 * 60).intensity;
  for (let m = 9 * 60 + 5; m <= 16 * 60 + 30; m += 5) {
    const now = lightAt(m).intensity;
    assert.ok(Math.abs(now - previous) < 0.05, `jump at ${m}`);
    previous = now;
  }
  assert.deepEqual(lightAt(6 * 60), lightAt(9 * 60));
  assert.deepEqual(lightAt(20 * 60), lightAt(16 * 60 + 30));
});

test('the lamps are off in the morning and brighten in the afternoon', () => {
  assert.equal(lightAt(9 * 60).lamps, 0);
  assert.ok(lightAt(14 * 60).lamps > 0.2);
  assert.equal(lightAt(16 * 60 + 30).lamps, 1);
});
