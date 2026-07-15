import assert from 'node:assert/strict';
import test from 'node:test';
import { GameSimulation } from '../src/game/simulation.js';
import { Renderer } from '../src/render/renderer.js';

function createContext() {
  const gradient = { addColorStop() {} };
  const base = {
    createRadialGradient: () => gradient,
    setLineDash() {},
  };
  return new Proxy(base, {
    get(target, property) {
      if (property in target) return target[property];
      return () => {};
    },
    set(target, property, value) {
      target[property] = value;
      return true;
    },
  });
}

test('rendering does not mutate simulation state or gameplay RNG', () => {
  const simulation = GameSimulation.createNew(4567);
  const canvas = { getContext: () => createContext() };
  const renderer = new Renderer(canvas, canvas, {});
  const before = structuredClone(simulation.state);
  renderer.render(simulation.state, { shake: 1, reducedFlash: false }, simulation.roomTitle());
  assert.deepEqual(structuredClone(simulation.state), before);
});
