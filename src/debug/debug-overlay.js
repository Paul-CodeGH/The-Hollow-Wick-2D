export class DebugOverlay {
  constructor(enabled = new URLSearchParams(globalThis.location?.search ?? '').get('debug') === '1') {
    this.enabled = enabled;
    this.frames = 0;
    this.lastSample = performance.now();
    this.fps = 0;
    this.element = null;
    if (enabled && globalThis.document) this.createElement();
  }

  createElement() {
    this.element = document.createElement('pre');
    this.element.id = 'debug-overlay';
    this.element.setAttribute('aria-hidden', 'true');
    document.getElementById('game-shell')?.appendChild(this.element);
  }

  update(state, roomTitle) {
    if (!this.enabled || !this.element) return;
    this.frames += 1;
    const now = performance.now();
    if (now - this.lastSample >= 500) {
      this.fps = Math.round((this.frames * 1000) / (now - this.lastSample));
      this.frames = 0;
      this.lastSample = now;
    }
    this.element.textContent = [
      `FPS ${this.fps}`,
      `SEED ${state.seed}`,
      `FLOOR ${state.floor + 1}  ROOM ${state.roomId}`,
      roomTitle,
      `ENEMIES ${state.enemies.filter((enemy) => !enemy.dead).length}`,
      `PROJECTILES ${state.playerProjectiles.length + state.enemyProjectiles.length}`,
      `PARTICLES ${state.particles.length}`,
      `RNG ${state.gameplayRandom.state}`,
    ].join('\n');
  }
}
