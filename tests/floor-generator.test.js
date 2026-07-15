import assert from 'node:assert/strict';
import test from 'node:test';
import { generateFloor } from '../src/core/floor-generator.js';

function reachableRooms(rooms) {
  const map = new Map(rooms.map((room) => [room.id, room]));
  const visited = new Set(['0,0']);
  const queue = ['0,0'];
  while (queue.length) {
    const room = map.get(queue.shift());
    for (const neighborId of Object.values(room.doors)) {
      if (!visited.has(neighborId)) {
        visited.add(neighborId);
        queue.push(neighborId);
      }
    }
  }
  return visited;
}

function shortestDistance(rooms, startId, targetId) {
  const map = new Map(rooms.map((room) => [room.id, room]));
  const queue = [{ id: startId, distance: 0 }];
  const visited = new Set([startId]);
  while (queue.length) {
    const current = queue.shift();
    if (current.id === targetId) return current.distance;
    for (const neighborId of Object.values(map.get(current.id).doors)) {
      if (visited.has(neighborId)) continue;
      visited.add(neighborId);
      queue.push({ id: neighborId, distance: current.distance + 1 });
    }
  }
  return Number.POSITIVE_INFINITY;
}

test('floors satisfy structural invariants across 10,000 generated layouts', () => {
  const requiredTypes = ['start', 'boss', 'treasure', 'shop', 'elite', 'healing', 'secret'];
  for (let seed = 1; seed <= 2_000; seed += 1) {
    for (let floor = 0; floor < 5; floor += 1) {
      const rooms = generateFloor(floor, seed);
      assert.equal(rooms.length, 17, `seed ${seed}, floor ${floor}`);
      assert.equal(new Set(rooms.map((room) => room.id)).size, 17);
      assert.equal(reachableRooms(rooms).size, 17);
      requiredTypes.forEach((type) => assert.ok(rooms.some((room) => room.type === type)));
      assert.equal(rooms.filter((room) => room.path < Number.POSITIVE_INFINITY).length, 12);
      const boss = rooms.find((room) => room.path === 11);
      assert.equal(boss.type, 'boss');
      assert.equal(shortestDistance(rooms, '0,0', boss.id), 11);
    }
  }
});

test('floor generation is deterministic', () => {
  assert.deepEqual(generateFloor(4, 987654), generateFloor(4, 987654));
});
