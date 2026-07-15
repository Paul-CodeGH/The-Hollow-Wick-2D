import assert from 'node:assert/strict';
import test from 'node:test';
import { GameSimulation } from '../src/game/simulation.js';
import { WEAPONS } from '../src/content/weapons.js';

const input = Object.freeze({ up: false, down: false, left: false, right: false, firing: false, aimX: 1000, aimY: 360 });

test('new games initialize the complete floor and playable state', () => {
  const simulation = GameSimulation.createNew(42);
  assert.equal(simulation.state.rooms.length, 17);
  assert.equal(simulation.state.roomId, '0,0');
  assert.equal(simulation.state.mode, 'playing');
  assert.equal(simulation.currentRoom().cleared, true);
});

test('same seed and input sequence produces the same gameplay state', () => {
  const first = GameSimulation.createNew(888);
  const second = GameSimulation.createNew(888);
  for (let frame = 0; frame < 600; frame += 1) {
    const frameInput = { ...input, right: frame < 200, firing: frame % 2 === 0 };
    first.update(1 / 60, frameInput);
    second.update(1 / 60, frameInput);
  }
  const summarize = (state) => ({
    random: state.gameplayRandom.state,
    player: state.player,
    projectiles: state.playerProjectiles.map(({ hitEnemyIds, ...projectile }) => projectile),
    time: state.elapsedTime,
  });
  assert.deepEqual(summarize(first.state), summarize(second.state));
});

test('visual particle generation does not consume gameplay RNG', () => {
  const simulation = GameSimulation.createNew(111);
  const before = simulation.state.gameplayRandom.state;
  simulation.emitParticles(100, 100, '#fff', 100, 2);
  assert.equal(simulation.state.gameplayRandom.state, before);
});

test('cleared doors enter the connected room and start its encounter', () => {
  const simulation = GameSimulation.createNew(712);
  const [side, target] = Object.entries(simulation.currentRoom().doors)[0];
  const player = simulation.state.player;
  if (side === 'east') player.x = 1160;
  if (side === 'west') player.x = 120;
  if (side === 'north') player.y = 95;
  if (side === 'south') player.y = 635;
  simulation.update(1 / 60, input);
  assert.equal(simulation.state.roomId, target);
  assert.ok(simulation.state.enemies.length > 0);
  assert.equal(simulation.currentRoom().cleared, false);
});

test('all weapons produce their configured projectile patterns', () => {
  const simulation = GameSimulation.createNew(713);
  for (const [weaponId, weapon] of Object.entries(WEAPONS)) {
    simulation.state.player.weapons = [weaponId];
    simulation.state.player.activeWeaponIndex = 0;
    simulation.state.player.fireCooldown = 0;
    simulation.state.playerProjectiles = [];
    simulation.firePlayerWeapon();
    assert.equal(simulation.state.playerProjectiles.length, weapon.count, weaponId);
    assert.ok(simulation.state.playerProjectiles.every((projectile) => projectile.damage > 0 && projectile.life > 0));
  }
});

test('multiple simultaneous levels queue one choice per level', () => {
  const simulation = GameSimulation.createNew(222);
  simulation.gainExperience(500);
  assert.equal(simulation.state.mode, 'choice');
  const firstLevel = simulation.state.player.level;
  while (simulation.state.mode === 'choice') {
    simulation.chooseUpgrade(simulation.state.choice.options[0]);
  }
  assert.ok(firstLevel > 2);
  assert.equal(simulation.state.pendingChoices, 0);
});

test('boss delayed volleys use simulation time and do not run while paused', () => {
  const simulation = GameSimulation.createNew(333);
  simulation.state.floor = 2;
  simulation.state.enemies = [];
  simulation.spawnBoss();
  const boss = simulation.state.enemies[0];
  boss.cooldown = 0;
  simulation.updateBoss(boss, 1 / 60, 0, 300);
  const before = simulation.state.enemyProjectiles.length;
  simulation.pause();
  for (let index = 0; index < 60; index += 1) simulation.update(1 / 60, input);
  assert.equal(simulation.state.enemyProjectiles.length, before);
  simulation.resume();
  for (let index = 0; index < 30; index += 1) simulation.update(1 / 60, input);
  assert.ok(simulation.state.enemyProjectiles.length > before);
});
