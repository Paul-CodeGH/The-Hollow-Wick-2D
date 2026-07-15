import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOM_BOUNDS } from '../src/config.js';
import { ENEMIES } from '../src/content/enemies.js';
import { OBSTACLE_LAYOUTS } from '../src/content/layouts.js';
import { circleIntersectsRectangle } from '../src/core/collision.js';
import { generateFloor } from '../src/core/floor-generator.js';
import { GameSimulation } from '../src/game/simulation.js';

const CLEARANCE = 4;

function assertClearOfGeometry(simulation, enemy, clearance = CLEARANCE) {
  const radius = enemy.radius + clearance;
  assert.ok(enemy.x - radius >= ROOM_BOUNDS.x);
  assert.ok(enemy.x + radius <= ROOM_BOUNDS.x + ROOM_BOUNDS.width);
  assert.ok(enemy.y - radius >= ROOM_BOUNDS.y);
  assert.ok(enemy.y + radius <= ROOM_BOUNDS.y + ROOM_BOUNDS.height);
  for (const obstacle of simulation.state.obstacles) {
    assert.equal(
      circleIntersectsRectangle(enemy.x, enemy.y, radius, obstacle),
      false,
      `enemy ${enemy.definitionIndex} intersects obstacle ${JSON.stringify(obstacle)}`,
    );
  }
}

test('room encounters never place enemies inside walls across layouts, floors, and sizes', () => {
  for (let seed = 1; seed <= 25; seed += 1) {
    const simulation = GameSimulation.createNew(seed);
    for (let floor = 0; floor < 5; floor += 1) {
      simulation.state.floor = floor;
      simulation.state.rooms = generateFloor(floor, seed);
      for (const room of simulation.state.rooms.filter((candidate) => ['combat', 'elite'].includes(candidate.type))) {
        simulation.enterRoom(room.id);
        simulation.state.enemies.forEach((enemy) => assertClearOfGeometry(simulation, enemy));
      }
    }
  }
});

test('every enemy size is relocated safely when requested inside every obstacle layout', () => {
  for (const [layoutIndex, layout] of OBSTACLE_LAYOUTS.entries()) {
    for (let enemyIndex = 0; enemyIndex < ENEMIES.length; enemyIndex += 1) {
      const simulation = GameSimulation.createNew(layoutIndex * 100 + enemyIndex + 1);
      simulation.state.enemies = [];
      simulation.state.obstacles = layout.map(([x, y, width, height]) => ({ x, y, width, height }));
      const obstacle = simulation.state.obstacles[0];
      const enemy = simulation.spawnEnemy(
        enemyIndex,
        obstacle.x + obstacle.width / 2,
        obstacle.y + obstacle.height / 2,
      );
      assert.ok(enemy, `no safe position found for enemy ${enemyIndex} in layout ${layoutIndex}`);
      assertClearOfGeometry(simulation, enemy);
    }
  }
});

test('knockback cannot push an enemy into an obstacle', () => {
  const simulation = GameSimulation.createNew(90210);
  simulation.state.enemies = [];
  simulation.state.obstacles = [{ x: 480, y: 250, width: 120, height: 220 }];
  const enemy = simulation.spawnEnemy(0, 450, 360);
  simulation.damageEnemy(enemy, 1, { x: 200, y: 360, knockback: 100 });
  assertClearOfGeometry(simulation, enemy);
});

test('enemy movement, charges, and summons remain outside walls over time', () => {
  const familyExamples = [0, 1, 2, 3, 4, 6];
  for (const [layoutIndex, layout] of OBSTACLE_LAYOUTS.entries()) {
    const simulation = GameSimulation.createNew(50000 + layoutIndex);
    simulation.state.enemies = [];
    simulation.state.obstacles = layout.map(([x, y, width, height]) => ({ x, y, width, height }));
    simulation.state.player.health = 1_000_000;
    simulation.state.player.maxHealth = 1_000_000;
    simulation.state.player.armor = 0.99;
    familyExamples.forEach((enemyIndex) => {
      const position = simulation.findSpawnPosition(ENEMIES[enemyIndex].size, null, 80);
      if (position) simulation.spawnEnemy(enemyIndex, position.x, position.y);
    });
    for (let frame = 0; frame < 300; frame += 1) {
      simulation.updateEnemies(1 / 60);
      simulation.state.enemies
        .filter((enemy) => !enemy.dead)
        .forEach((enemy) => assertClearOfGeometry(simulation, enemy, 0));
    }
  }
});
