import { FIXED_STEP_SECONDS, MAX_CATCH_UP_STEPS } from '../config.js';
import { GameSimulation } from './simulation.js';

export class GameController {
  constructor({ renderer, ui, input, audio, storage, settings }) {
    this.renderer = renderer;
    this.ui = ui;
    this.input = input;
    this.audio = audio;
    this.storage = storage;
    this.settings = settings;
    this.simulation = null;
    this.accumulator = 0;
    this.lastFrameTime = performance.now();
    this.frameHandle = null;
  }

  initialize() {
    this.ui.bindActions({
      newGame: () => this.startNewGame(),
      continueGame: () => this.continueGame(),
      resume: () => this.resume(),
      abandon: () => this.abandon(),
      reroll: () => {
        this.simulation?.rerollChoice();
        this.processEvents();
      },
      fullscreen: () => this.toggleFullscreen(),
      title: () => this.returnToTitle(),
      isPaused: () => this.simulation?.state.mode === 'paused',
      settingsChanged: (settings) => this.updateSettings(settings),
    });
    this.input.connect((command) => this.handleCommand(command));
    this.ui.updateContinue(this.storage.hasSave());
    this.ui.showTitle();
    this.frameHandle = requestAnimationFrame((time) => this.frame(time));
  }

  startNewGame() {
    this.storage.clearSave();
    this.simulation = GameSimulation.createNew();
    this.beginGame();
  }

  continueGame() {
    const state = this.storage.load();
    if (!state) {
      this.ui.updateContinue(false);
      this.ui.showToast('THE OLD MEMORY WAS CORRUPTED');
      this.startNewGame();
      return;
    }
    this.simulation = GameSimulation.restore(state);
    this.beginGame();
  }

  beginGame() {
    this.accumulator = 0;
    this.lastFrameTime = performance.now();
    this.ui.showGame();
    this.audio.initialize();
    this.processEvents();
  }

  frame(time) {
    const frameSeconds = Math.min(0.25, Math.max(0, (time - this.lastFrameTime) / 1000));
    this.lastFrameTime = time;
    if (this.simulation?.state.mode === 'playing') {
      this.accumulator += frameSeconds;
      let steps = 0;
      while (this.accumulator >= FIXED_STEP_SECONDS && steps < MAX_CATCH_UP_STEPS) {
        this.simulation.update(FIXED_STEP_SECONDS, this.input.snapshot());
        this.accumulator -= FIXED_STEP_SECONDS;
        steps += 1;
      }
      if (steps === MAX_CATCH_UP_STEPS) this.accumulator = 0;
      this.processEvents();
    } else {
      this.accumulator = 0;
    }

    const state = this.simulation?.state ?? null;
    const roomTitle = this.simulation?.roomTitle() ?? '';
    this.renderer.render(state, this.settings, roomTitle);
    if (state) this.ui.updateHud(state, roomTitle);
    this.frameHandle = requestAnimationFrame((nextTime) => this.frame(nextTime));
  }

  handleCommand(command) {
    if (command === 'PointerPrimary') this.audio.initialize();
    if (!this.simulation) return;
    if (command === 'Escape') {
      if (this.simulation.state.mode === 'playing') this.simulation.pause();
      else if (this.simulation.state.mode === 'paused') this.resume();
    }
    if (command === 'WindowBlur' && this.simulation.state.mode === 'playing') this.simulation.pause();
    if (this.simulation.state.mode !== 'playing') {
      this.processEvents();
      return;
    }
    if (command === 'Space') this.simulation.dodge(this.input.snapshot());
    if (command === 'KeyQ' || command === 'Wheel') this.simulation.switchWeapon();
    if (command === 'KeyE') this.simulation.interact();
    this.processEvents();
  }

  processEvents() {
    if (!this.simulation) return;
    for (const event of this.simulation.drainEvents()) {
      if (event.type === 'sound') this.audio.handle(event);
      if (event.type === 'toast') this.ui.showToast(event.message);
      if (event.type === 'save') this.saveGame();
      if (event.type === 'choice') this.ui.showChoice(event.choice, this.simulation.state.player.rerolls, (upgradeId) => {
        this.simulation.chooseUpgrade(upgradeId);
        this.processEvents();
      });
      if (event.type === 'choiceClosed') this.ui.hideScreens();
      if (event.type === 'screen') event.id ? this.ui.showScreen(event.id) : this.ui.hideScreens();
      if (event.type === 'boss') this.ui.showBoss(event.visible, event.name);
      if (event.type === 'ending') {
        this.storage.clearSave();
        this.ui.updateContinue(false);
        this.ui.showEnding(event.kind, this.simulation.state);
      }
    }
  }

  saveGame() {
    try {
      this.storage.save(this.simulation.state);
      this.ui.updateContinue(true);
    } catch (error) {
      console.error('[save] Autosave failed.', error);
      this.ui.showToast('AUTOSAVE FAILED');
    }
  }

  resume() {
    if (!this.simulation) return;
    this.simulation.resume();
    this.audio.initialize();
    this.processEvents();
  }

  abandon() {
    if (!confirm('Abandon this descent? The autosave will be erased.')) return;
    this.storage.clearSave();
    this.returnToTitle();
  }

  returnToTitle() {
    this.simulation = null;
    this.ui.updateContinue(this.storage.hasSave());
    this.ui.showTitle();
  }

  updateSettings(settings) {
    this.settings = settings;
    this.storage.saveSettings(settings);
    this.audio.updateSettings(settings);
  }

  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.getElementById('game-shell').requestFullscreen();
  }

  destroy() {
    cancelAnimationFrame(this.frameHandle);
    this.input.disconnect();
  }
}
