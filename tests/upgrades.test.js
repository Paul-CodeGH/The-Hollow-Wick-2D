import assert from 'node:assert/strict';
import test from 'node:test';
import { UPGRADES } from '../src/content/upgrades.js';
import { GameSimulation } from '../src/game/simulation.js';
import { createPlayer } from '../src/state/factories.js';

test('every passive upgrade changes player state', () => {
  for (const upgrade of UPGRADES.filter((candidate) => !candidate.weapon)) {
    const player = createPlayer();
    const before = JSON.stringify(player);
    upgrade.apply(player);
    assert.notEqual(JSON.stringify(player), before, upgrade.id);
  }
});

test('weapon upgrades fill two slots and then replace the active slot', () => {
  const simulation = GameSimulation.createNew(100);
  simulation.applyUpgrade('censer');
  assert.deepEqual(simulation.state.player.weapons, ['cinder', 'censer']);
  simulation.applyUpgrade('needle');
  assert.deepEqual(simulation.state.player.weapons, ['needle', 'censer']);
  simulation.switchWeapon();
  simulation.applyUpgrade('mortar');
  assert.deepEqual(simulation.state.player.weapons, ['needle', 'mortar']);
});

test('upgrade choice pool excludes capped passives and owned weapons', () => {
  const simulation = GameSimulation.createNew(200);
  simulation.state.player.upgrades.blast = 1;
  simulation.state.player.weapons.push('censer');
  for (let index = 0; index < 100; index += 1) {
    const choices = simulation.drawChoices(3);
    assert.ok(!choices.some((choice) => choice.id === 'blast' || choice.id === 'censer'));
  }
});
