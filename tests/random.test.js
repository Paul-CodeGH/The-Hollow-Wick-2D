import assert from 'node:assert/strict';
import test from 'node:test';
import { Random, hashSeed } from '../src/core/random.js';

test('Random produces a stable sequence for a seed', () => {
  const first = new Random(123456);
  const second = new Random(123456);
  assert.deepEqual(
    Array.from({ length: 100 }, () => first.next()),
    Array.from({ length: 100 }, () => second.next()),
  );
});

test('hashSeed separates floors deterministically', () => {
  assert.equal(hashSeed(42, 3), hashSeed(42, 3));
  assert.notEqual(hashSeed(42, 3), hashSeed(42, 4));
});
