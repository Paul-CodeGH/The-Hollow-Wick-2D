import { DebugOverlay } from './debug/debug-overlay.js';
import { GameController } from './game/controller.js';
import { Renderer } from './render/renderer.js';
import { AudioEngine } from './services/audio.js';
import { loadAssets } from './services/assets.js';
import { InputController } from './services/input.js';
import { StorageService } from './services/storage.js';
import { UIController } from './ui/ui-controller.js';

async function bootstrap() {
  const storage = new StorageService();
  const settings = storage.loadSettings();
  const assets = await loadAssets();
  const debugOverlay = new DebugOverlay();
  const canvas = document.getElementById('game');
  const minimap = document.getElementById('minimap');
  const renderer = new Renderer(canvas, minimap, assets, debugOverlay);
  const ui = new UIController(settings);
  const input = new InputController(canvas);
  const audio = new AudioEngine(settings);
  const controller = new GameController({ renderer, ui, input, audio, storage, settings });
  controller.initialize();
  window.hollowWick = debugOverlay.enabled ? { controller } : undefined;
}

bootstrap().catch((error) => {
  console.error('[bootstrap] The Hollow Wick failed to start.', error);
  const title = document.querySelector('#title-screen .subtitle');
  if (title) title.textContent = 'The flame could not be lit. Check the console for details.';
});
