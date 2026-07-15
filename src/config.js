export const VIEWPORT = Object.freeze({ width: 1280, height: 720 });
export const ROOM_BOUNDS = Object.freeze({ x: 105, y: 82, width: 1070, height: 568 });
export const FIXED_STEP_SECONDS = 1 / 60;
export const MAX_CATCH_UP_STEPS = 5;
export const SAVE_KEY = 'hollow-wick-save-v1';
export const SETTINGS_KEY = 'hollow-wick-settings-v1';
export const SAVE_VERSION = 1;

export const ASSET_MANIFEST = Object.freeze({
  hero: 'assets/hero-sheet.png',
  enemies: 'assets/enemy-sheet.png',
  bosses: 'assets/boss-sheet.png',
  props: 'assets/prop-sheet.png',
});

export const DEFAULT_SETTINGS = Object.freeze({
  volume: 0.7,
  shake: 0.8,
  reducedFlash: false,
});

export const FLOOR_ROMAN_NUMERALS = Object.freeze(['I', 'II', 'III', 'IV', 'V']);
