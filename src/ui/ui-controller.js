import { FLOOR_ROMAN_NUMERALS } from '../config.js';
import { THEMES } from '../content/themes.js';
import { UPGRADE_BY_ID } from '../content/upgrades.js';
import { WEAPONS } from '../content/weapons.js';
import { clamp, formatTime } from '../core/math.js';

const byId = (id) => document.getElementById(id);

export class UIController {
  constructor(settings) {
    this.settings = settings;
    this.screens = [...document.querySelectorAll('.screen')];
    this.toastTimer = null;
    this.chooseHandler = () => {};
    this.bindSettingsInputs();
  }

  bindActions(actions) {
    byId('new-btn').addEventListener('click', actions.newGame);
    byId('continue-btn').addEventListener('click', actions.continueGame);
    byId('how-btn').addEventListener('click', () => this.showScreen('how-screen'));
    byId('settings-btn').addEventListener('click', () => this.showScreen('settings-screen'));
    byId('resume-btn').addEventListener('click', actions.resume);
    byId('pause-settings-btn').addEventListener('click', () => this.showScreen('settings-screen'));
    byId('abandon-btn').addEventListener('click', actions.abandon);
    byId('retry-btn').addEventListener('click', actions.newGame);
    byId('victory-retry-btn').addEventListener('click', actions.newGame);
    byId('reroll-btn').addEventListener('click', actions.reroll);
    byId('fullscreen-btn').addEventListener('click', actions.fullscreen);
    document.querySelectorAll('.title-btn').forEach((button) => button.addEventListener('click', actions.title));
    document.querySelectorAll('[data-back]').forEach((button) => button.addEventListener('click', () => {
      if (actions.isPaused()) this.showScreen('pause-screen');
      else this.showScreen('title-screen');
    }));
    this.settingsChanged = actions.settingsChanged;
  }

  bindSettingsInputs() {
    byId('volume').value = this.settings.volume;
    byId('shake').value = this.settings.shake;
    byId('reduced-flash').checked = this.settings.reducedFlash;
    const update = () => {
      this.settings.volume = Number(byId('volume').value);
      this.settings.shake = Number(byId('shake').value);
      this.settings.reducedFlash = byId('reduced-flash').checked;
      this.settingsChanged?.(this.settings);
    };
    byId('volume').addEventListener('input', update);
    byId('shake').addEventListener('input', update);
    byId('reduced-flash').addEventListener('change', update);
  }

  updateContinue(available) {
    byId('continue-btn').classList.toggle('hidden', !available);
  }

  showScreen(id) {
    this.screens.forEach((screen) => screen.classList.toggle('active', screen.id === id));
  }

  hideScreens() {
    this.screens.forEach((screen) => screen.classList.remove('active'));
  }

  showGame() {
    byId('hud').classList.remove('hidden');
    this.hideScreens();
  }

  showTitle() {
    byId('hud').classList.add('hidden');
    this.showScreen('title-screen');
  }

  showChoice(choice, rerolls, chooseHandler) {
    this.chooseHandler = chooseHandler;
    byId('choice-title').textContent = choice.title;
    byId('choice-subtitle').textContent = choice.subtitle;
    const cards = byId('choice-cards');
    cards.replaceChildren();
    choice.options.forEach((upgradeId) => {
      const upgrade = UPGRADE_BY_ID.get(upgradeId);
      const button = document.createElement('button');
      button.className = 'choice-card';
      button.innerHTML = `<div class="art">${upgrade.icon}</div><span class="rarity">${upgrade.rarity}</span><h3>${upgrade.name}</h3><p>${upgrade.description}</p><span class="tag">${upgrade.tag}</span>`;
      button.addEventListener('click', () => this.chooseHandler(upgradeId));
      cards.appendChild(button);
    });
    byId('reroll-count').textContent = rerolls;
    byId('reroll-btn').disabled = rerolls <= 0;
    this.showScreen('choice-screen');
  }

  updateHud(state, roomTitle) {
    const player = state.player;
    byId('floor-label').textContent = `${FLOOR_ROMAN_NUMERALS[state.floor]} · ${THEMES[state.floor].name}`;
    byId('timer').textContent = formatTime(state.elapsedTime);
    byId('coins').textContent = Math.floor(player.coins);
    byId('level').textContent = `Lv. ${player.level}`;
    byId('xp-fill').style.width = `${clamp((player.experience / player.experienceNeeded) * 100, 0, 100)}%`;
    byId('xp-label').textContent = `${Math.floor(player.experience)} / ${player.experienceNeeded}`;
    this.renderHearts(player);

    const activeWeapon = player.weapons[player.activeWeaponIndex];
    const otherWeapon = player.weapons[(player.activeWeaponIndex + 1) % player.weapons.length];
    byId('weapon-primary').textContent = WEAPONS[activeWeapon].name;
    byId('weapon-secondary').textContent = player.weapons.length > 1 ? WEAPONS[otherWeapon].name : 'Empty reliquary';
    byId('weapon-secondary').classList.toggle('locked', player.weapons.length < 2);

    const boss = state.enemies.find((enemy) => enemy.boss && !enemy.dead);
    if (boss) byId('boss-fill').style.width = `${clamp((boss.health / boss.maxHealth) * 100, 0, 100)}%`;
    byId('room-banner').style.opacity = state.roomBannerTime > 0 ? Math.min(1, state.roomBannerTime) : 0;
    byId('room-banner').textContent = roomTitle;
  }

  renderHearts(player) {
    const hearts = byId('hearts');
    hearts.replaceChildren();
    for (let index = 0; index < Math.ceil(player.maxHealth / 2); index += 1) {
      const heart = document.createElement('span');
      heart.className = `heart${player.health <= index * 2 ? ' empty' : ''}`;
      heart.textContent = player.health > index * 2 ? (player.health < index * 2 + 2 ? '♡' : '♥') : '♡';
      hearts.appendChild(heart);
    }
  }

  showBoss(visible, name = '') {
    byId('boss-wrap').classList.toggle('hidden', !visible);
    if (visible) {
      byId('boss-name').textContent = name;
      byId('boss-fill').style.width = '100%';
    }
  }

  showToast(message) {
    const toast = byId('toast');
    toast.textContent = message;
    toast.style.opacity = 1;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { toast.style.opacity = 0; }, 1700);
  }

  showEnding(kind, state) {
    const stats = `<div><strong>${formatTime(state.elapsedTime)}</strong>TIME</div><div><strong>${state.kills}</strong>FOES</div><div><strong>${state.player.level}</strong>LEVEL</div><div><strong>${state.player.roomsCleared}</strong>ROOMS</div>`;
    byId(kind === 'death' ? 'death-stats' : 'victory-stats').innerHTML = stats;
    this.showScreen(kind === 'death' ? 'death-screen' : 'victory-screen');
    this.showBoss(false);
  }
}
