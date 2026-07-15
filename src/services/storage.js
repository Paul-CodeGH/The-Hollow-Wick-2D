import { DEFAULT_SETTINGS, SAVE_KEY, SAVE_VERSION, SETTINGS_KEY } from '../config.js';
import { createGameState, createPlayer } from '../state/factories.js';
import { generateFloor, generateLegacyFloor } from '../core/floor-generator.js';

const PLAYER_V1_TO_CURRENT = Object.freeze({
  r: 'radius', hp: 'health', maxHp: 'maxHealth', damageMul: 'damageMultiplier',
  rateMul: 'fireRateMultiplier', projectileSpeed: 'projectileSpeedMultiplier',
  projectileLife: 'projectileLifeMultiplier', crit: 'criticalChance', magnet: 'magnetRange',
  dashRate: 'dashRate', healKill: 'healOnKillChance', orbits: 'orbitCount', xpMul: 'experienceMultiplier',
  regen: 'regeneration', xp: 'experience', xpNeed: 'experienceNeeded', activeWeapon: 'activeWeaponIndex',
  fireCd: 'fireCooldown', dashCd: 'dashCooldown', dashTime: 'dashTime', invuln: 'invulnerabilityTime',
  angle: 'angle', anim: 'animationTime', hitCount: 'hitCount', roomsCleared: 'roomsCleared',
});

const PLAYER_CURRENT_TO_V1 = Object.fromEntries(
  Object.entries(PLAYER_V1_TO_CURRENT).map(([legacy, current]) => [current, legacy]),
);

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function migratePlayerV1(savedPlayer) {
  const player = createPlayer();
  if (!isRecord(savedPlayer)) return player;
  for (const [key, value] of Object.entries(savedPlayer)) {
    player[PLAYER_V1_TO_CURRENT[key] ?? key] = value;
  }
  return player;
}

function serializePlayerV1(player) {
  const savedPlayer = {};
  for (const [key, value] of Object.entries(player)) {
    savedPlayer[PLAYER_CURRENT_TO_V1[key] ?? key] = value;
  }
  return savedPlayer;
}

function validateSave(candidate) {
  if (!isRecord(candidate) || candidate.v !== SAVE_VERSION) return false;
  return Number.isInteger(candidate.seed)
    && Number.isInteger(candidate.floor)
    && candidate.floor >= 0
    && candidate.floor < 5
    && typeof candidate.roomId === 'string'
    && Array.isArray(candidate.rooms)
    && isRecord(candidate.player)
    && Number.isFinite(candidate.rng);
}

export class StorageService {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
  }

  hasSave() {
    return Boolean(this.storage?.getItem(SAVE_KEY));
  }

  clearSave() {
    this.storage?.removeItem(SAVE_KEY);
  }

  loadSettings() {
    try {
      const parsed = JSON.parse(this.storage?.getItem(SETTINGS_KEY) ?? '{}');
      return {
        volume: Number.isFinite(parsed.volume) ? Math.max(0, Math.min(1, parsed.volume)) : DEFAULT_SETTINGS.volume,
        shake: Number.isFinite(parsed.shake) ? Math.max(0, Math.min(1, parsed.shake)) : DEFAULT_SETTINGS.shake,
        reducedFlash: typeof parsed.reducedFlash === 'boolean' ? parsed.reducedFlash : DEFAULT_SETTINGS.reducedFlash,
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  saveSettings(settings) {
    this.storage?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  save(state) {
    const data = {
      v: SAVE_VERSION,
      generatorVersion: 2,
      seed: state.seed,
      floor: state.floor,
      roomId: state.roomId,
      time: state.elapsedTime,
      kills: state.kills,
      rng: state.gameplayRandom.state,
      player: serializePlayerV1(state.player),
      rooms: state.rooms.map((room) => ({
        id: room.id,
        cleared: room.cleared,
        visited: room.visited,
        claimed: Boolean(room.claimed),
        shopOffers: room.shopOffers ?? null,
        shopBought: room.shopBought ?? null,
      })),
    };
    this.storage?.setItem(SAVE_KEY, JSON.stringify(data));
    return data;
  }

  load() {
    try {
      const data = JSON.parse(this.storage?.getItem(SAVE_KEY) ?? 'null');
      if (!validateSave(data)) throw new Error('Save data failed validation.');

      const state = createGameState(data.seed);
      state.floor = data.floor;
      state.rooms = data.generatorVersion === 2
        ? generateFloor(data.floor, data.seed)
        : generateLegacyFloor(data.floor, data.seed);
      const savedRooms = new Map(data.rooms.map((room) => [room.id, room]));
      for (const room of state.rooms) Object.assign(room, savedRooms.get(room.id) ?? {});
      if (!state.rooms.some((room) => room.id === data.roomId)) throw new Error('Saved room does not exist.');

      state.roomId = data.roomId;
      state.elapsedTime = Number.isFinite(data.time) ? data.time : 0;
      state.kills = Number.isFinite(data.kills) ? data.kills : 0;
      state.gameplayRandom.state = data.rng >>> 0;
      state.player = migratePlayerV1(data.player);
      return state;
    } catch (error) {
      this.clearSave();
      return null;
    }
  }
}

export const legacyPlayerFromSave = migratePlayerV1;
