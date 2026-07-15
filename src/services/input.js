import { VIEWPORT } from '../config.js';

export class InputController {
  constructor(canvas, windowObject = window) {
    this.canvas = canvas;
    this.window = windowObject;
    this.keys = new Set();
    this.mouse = { x: VIEWPORT.width / 2, y: VIEWPORT.height / 2, down: false };
    this.commandHandler = () => {};
    this.abortController = new AbortController();
  }

  connect(commandHandler) {
    this.commandHandler = commandHandler;
    const options = { signal: this.abortController.signal };
    this.window.addEventListener('keydown', (event) => {
      this.keys.add(event.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
      this.commandHandler(event.code);
    }, options);
    this.window.addEventListener('keyup', (event) => this.keys.delete(event.code), options);
    this.window.addEventListener('mouseup', (event) => { if (event.button === 0) this.mouse.down = false; }, options);
    this.window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.down = false;
      this.commandHandler('WindowBlur');
    }, options);
    this.canvas.addEventListener('mousemove', (event) => this.updatePointer(event), options);
    this.canvas.addEventListener('mousedown', (event) => {
      if (event.button === 0) {
        this.mouse.down = true;
        this.commandHandler('PointerPrimary');
      }
    }, options);
    this.canvas.addEventListener('wheel', (event) => {
      this.commandHandler('Wheel');
      event.preventDefault();
    }, { ...options, passive: false });
  }

  updatePointer(event) {
    const rectangle = this.canvas.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rectangle.left) / rectangle.width) * VIEWPORT.width;
    this.mouse.y = ((event.clientY - rectangle.top) / rectangle.height) * VIEWPORT.height;
  }

  snapshot() {
    return Object.freeze({
      up: this.keys.has('KeyW'),
      down: this.keys.has('KeyS'),
      left: this.keys.has('KeyA'),
      right: this.keys.has('KeyD'),
      firing: this.mouse.down,
      aimX: this.mouse.x,
      aimY: this.mouse.y,
    });
  }

  disconnect() {
    this.abortController.abort();
  }
}
