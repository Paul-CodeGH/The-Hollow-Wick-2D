import assert from 'node:assert/strict';
import test from 'node:test';
import { circleIntersectsRectangle, moveCircle } from '../src/core/collision.js';

test('circle-rectangle collision detects edges and rejects distant points', () => {
  const rectangle = { x: 100, y: 100, width: 50, height: 50 };
  assert.equal(circleIntersectsRectangle(90, 125, 11, rectangle), true);
  assert.equal(circleIntersectsRectangle(80, 125, 10, rectangle), false);
});

test('moveCircle respects bounds and obstacles independently per axis', () => {
  const entity = { x: 30, y: 30, radius: 10 };
  const bounds = { x: 0, y: 0, width: 100, height: 100 };
  const obstacles = [{ x: 50, y: 0, width: 20, height: 100 }];
  moveCircle(entity, 30, 0, bounds, obstacles);
  assert.equal(entity.x, 30);
  moveCircle(entity, -100, 0, bounds, obstacles);
  assert.equal(entity.x, 10);
});
