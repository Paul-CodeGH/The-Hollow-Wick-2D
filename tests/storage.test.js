import assert from 'node:assert/strict';
import test from 'node:test';
import { SAVE_KEY, SETTINGS_KEY } from '../src/config.js';
import { GameSimulation } from '../src/game/simulation.js';
import { StorageService } from '../src/services/storage.js';

class MemoryStorage {
  constructor(entries = {}) { this.values = new Map(Object.entries(entries)); }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, value); }
  removeItem(key) { this.values.delete(key); }
}

test('current state round-trips without changing player progress', () => {
  const memory = new MemoryStorage();
  const storage = new StorageService(memory);
  const simulation = GameSimulation.createNew(1234);
  simulation.state.player.coins = 37;
  simulation.applyUpgrade('damage');
  storage.save(simulation.state);
  const restored = storage.load();
  assert.equal(restored.seed, 1234);
  assert.equal(restored.rooms.length, 17);
  assert.equal(restored.player.coins, 37);
  assert.equal(restored.player.upgrades.damage, 1);
  assert.equal(restored.player.damageMultiplier, simulation.state.player.damageMultiplier);
});

test('original monolithic v1 saves migrate player field names', () => {
  const legacy = {
    v: 1,
    seed: 9001,
    floor: 0,
    roomId: '0,0',
    time: 45,
    kills: 12,
    rng: 778899,
    player: { x: 640, y: 360, r: 18, hp: 6, maxHp: 10, damageMul: 1.18, rateMul: 0.85, xp: 9, xpNeed: 51, weapons: ['cinder'], upgrades: { damage: 1 } },
    rooms: [{ id: '0,0', cleared: true, visited: true }],
  };
  const memory = new MemoryStorage({ [SAVE_KEY]: JSON.stringify(legacy) });
  const restored = new StorageService(memory).load();
  assert.ok(restored);
  assert.equal(restored.player.radius, 18);
  assert.equal(restored.player.health, 6);
  assert.equal(restored.player.maxHealth, 10);
  assert.equal(restored.player.damageMultiplier, 1.18);
  assert.equal(restored.elapsedTime, 45);
});

test('corrupt saves are cleared and corrupt settings use defaults', () => {
  const memory = new MemoryStorage({ [SAVE_KEY]: '{bad', [SETTINGS_KEY]: '{bad' });
  const storage = new StorageService(memory);
  assert.equal(storage.load(), null);
  assert.equal(storage.hasSave(), false);
  assert.deepEqual(storage.loadSettings(), { volume: 0.7, shake: 0.8, reducedFlash: false });
});

test('purchased shop inventory remains claimed after save and restore', () => {
  const memory = new MemoryStorage();
  const storage = new StorageService(memory);
  const simulation = GameSimulation.createNew(4321);
  const shop = simulation.state.rooms.find((room) => room.type === 'shop');
  simulation.enterRoom(shop.id);
  const offer = simulation.state.pickups.find((pickup) => pickup.kind === 'shop');
  simulation.state.player.coins = 999;
  simulation.state.player.x = offer.x;
  simulation.state.player.y = offer.y;
  simulation.interact();
  storage.save(simulation.state);

  const restored = GameSimulation.restore(storage.load());
  assert.ok(restored.currentRoom().shopBought.includes(offer.upgradeId));
  assert.ok(!restored.state.pickups.some((pickup) => pickup.upgradeId === offer.upgradeId));
});
