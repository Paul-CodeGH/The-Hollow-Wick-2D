import { FLOOR_ROMAN_NUMERALS, ROOM_BOUNDS, VIEWPORT } from '../config.js';
import { BOSSES, ENEMIES } from '../content/enemies.js';
import { OBSTACLE_LAYOUTS } from '../content/layouts.js';
import { THEMES } from '../content/themes.js';
import { UPGRADE_BY_ID, UPGRADES } from '../content/upgrades.js';
import { WEAPONS } from '../content/weapons.js';
import { circleIntersectsRectangle, moveCircle } from '../core/collision.js';
import { generateFloor } from '../core/floor-generator.js';
import { TAU, clamp, distance } from '../core/math.js';
import { hashSeed, Random } from '../core/random.js';
import { createGameState } from '../state/factories.js';

const ROOM = {
  x: ROOM_BOUNDS.x,
  y: ROOM_BOUNDS.y,
  width: ROOM_BOUNDS.width,
  height: ROOM_BOUNDS.height,
};

const EMPTY_INPUT = Object.freeze({
  up: false,
  down: false,
  left: false,
  right: false,
  firing: false,
  aimX: VIEWPORT.width / 2,
  aimY: VIEWPORT.height / 2,
});
const ENEMY_WALL_CLEARANCE = 4;
const ENEMY_SPAWN_SPACING = 8;

export class GameSimulation {
  constructor(state) {
    this.state = state;
    this.events = [];
    this.nextEntityId = 1;
  }

  static createNew(seed = Date.now() >>> 0) {
    const state = createGameState(seed);
    state.rooms = generateFloor(0, seed);
    const simulation = new GameSimulation(state);
    simulation.enterRoom('0,0', true);
    simulation.emit('toast', { message: 'THE LAST FLAME STIRS' });
    simulation.requestSave();
    return simulation;
  }

  static restore(state) {
    const simulation = new GameSimulation(state);
    simulation.enterRoom(state.roomId, true);
    return simulation;
  }

  emit(type, payload = {}) {
    this.events.push({ type, ...payload });
  }

  drainEvents() {
    return this.events.splice(0);
  }

  requestSave() {
    this.emit('save');
  }

  currentRoom() {
    return this.state.rooms.find((room) => room.id === this.state.roomId);
  }

  update(deltaTime, input = EMPTY_INPUT) {
    const state = this.state;
    if (state.mode !== 'playing') return;

    state.elapsedTime += deltaTime;
    state.roomBannerTime = Math.max(0, state.roomBannerTime - deltaTime);
    state.flash = Math.max(0, state.flash - deltaTime * 3);
    state.shake = Math.max(0, state.shake - deltaTime * 24);

    this.updatePlayer(deltaTime, input);
    this.updateProjectiles(deltaTime);
    this.updateEnemies(deltaTime);
    this.updatePickups(deltaTime);
    this.updateParticles(deltaTime);
    this.updateOrbits();
    this.processScheduledActions();
    this.checkDoors();

    const room = this.currentRoom();
    if (!room.cleared && !state.enemies.some((enemy) => !enemy.dead)) this.clearRoom();
  }

  updatePlayer(deltaTime, input) {
    const player = this.state.player;
    player.fireCooldown -= deltaTime;
    player.dashCooldown -= deltaTime;
    player.invulnerabilityTime -= deltaTime;
    player.animationTime += deltaTime * 8;

    let deltaX = Number(input.right) - Number(input.left);
    let deltaY = Number(input.down) - Number(input.up);
    const magnitude = Math.hypot(deltaX, deltaY) || 1;
    deltaX /= magnitude;
    deltaY /= magnitude;
    player.angle = Math.atan2(input.aimY - player.y, input.aimX - player.x);

    if (player.dashTime > 0) {
      player.dashTime -= deltaTime;
      moveCircle(player, player.dashVelocityX * deltaTime, player.dashVelocityY * deltaTime, ROOM, this.state.obstacles);
      this.emitParticles(player.x, player.y, '#e9b768', 1, 1);
    } else {
      moveCircle(player, deltaX * player.speed * deltaTime, deltaY * player.speed * deltaTime, ROOM, this.state.obstacles);
    }

    if (input.firing) this.firePlayerWeapon();
  }

  dodge(input = EMPTY_INPUT) {
    const player = this.state.player;
    if (this.state.mode !== 'playing' || player.dashCooldown > 0 || player.dashTime > 0) return;

    let deltaX = Number(input.right) - Number(input.left);
    let deltaY = Number(input.down) - Number(input.up);
    if (!deltaX && !deltaY) {
      deltaX = Math.cos(player.angle);
      deltaY = Math.sin(player.angle);
    }
    const magnitude = Math.hypot(deltaX, deltaY) || 1;
    player.dashVelocityX = (deltaX / magnitude) * 610;
    player.dashVelocityY = (deltaY / magnitude) * 610;
    player.dashTime = 0.18;
    player.invulnerabilityTime = 0.3;
    player.dashCooldown = 1.35 * player.dashRate;
    this.emit('sound', { name: 'dodge' });
  }

  firePlayerWeapon() {
    const state = this.state;
    const player = state.player;
    const weaponId = player.weapons[player.activeWeaponIndex];
    const weapon = WEAPONS[weaponId];
    if (player.fireCooldown > 0) return;

    player.fireCooldown = weapon.rate * player.fireRateMultiplier;
    const projectileCount = weapon.count + player.extraShots;
    for (let index = 0; index < projectileCount; index += 1) {
      const spreadOffset = (index - (projectileCount - 1) / 2) * weapon.spread
        + state.gameplayRandom.float(-weapon.spread, weapon.spread) * 0.25;
      const angle = player.angle + spreadOffset;
      const critical = state.gameplayRandom.next() < player.criticalChance;
      state.playerProjectiles.push({
        id: this.nextEntityId++,
        x: player.x + Math.cos(angle) * 25,
        y: player.y + Math.sin(angle) * 25,
        velocityX: Math.cos(angle) * weapon.speed * player.projectileSpeedMultiplier,
        velocityY: Math.sin(angle) * weapon.speed * player.projectileSpeedMultiplier,
        radius: weapon.size,
        life: weapon.life * player.projectileLifeMultiplier,
        damage: weapon.damage * player.damageMultiplier * (critical ? 2 : 1),
        color: critical ? '#fff3c0' : weapon.color,
        pierce: (weapon.pierce ?? 0) + player.pierce,
        blastRadius: weapon.blast ?? 0,
        burn: player.burn,
        knockback: player.knockback,
        spiral: Boolean(weapon.spiral),
        elapsed: 0,
        angle,
        hitEnemyIds: new Set(),
      });
    }
    this.emit('sound', { name: 'shoot', weapon: weaponId });
    state.shake += weapon.blast ? 4 : 1;
  }

  switchWeapon() {
    const player = this.state.player;
    if (this.state.mode !== 'playing' || player.weapons.length < 2) return;
    player.activeWeaponIndex = (player.activeWeaponIndex + 1) % player.weapons.length;
    this.emit('sound', { name: 'switch' });
  }

  updateProjectiles(deltaTime) {
    for (const projectile of this.state.playerProjectiles) {
      projectile.elapsed += deltaTime;
      if (projectile.spiral) {
        const angle = Math.atan2(projectile.velocityY, projectile.velocityX) + Math.sin(projectile.elapsed * 12) * 0.014;
        const speed = Math.hypot(projectile.velocityX, projectile.velocityY);
        projectile.velocityX = Math.cos(angle) * speed;
        projectile.velocityY = Math.sin(angle) * speed;
      }
      projectile.x += projectile.velocityX * deltaTime;
      projectile.y += projectile.velocityY * deltaTime;
      projectile.life -= deltaTime;
      this.emitParticles(projectile.x, projectile.y, projectile.color, 0.15, 0.45);

      const outside = projectile.x < ROOM.x || projectile.x > ROOM.x + ROOM.width
        || projectile.y < ROOM.y || projectile.y > ROOM.y + ROOM.height;
      const obstructed = this.state.obstacles.some((obstacle) => circleIntersectsRectangle(
        projectile.x,
        projectile.y,
        projectile.radius,
        obstacle,
      ));
      if (outside || obstructed) {
        if (projectile.blastRadius) this.explode(projectile.x, projectile.y, projectile.blastRadius, projectile.damage * 0.65);
        projectile.life = 0;
        continue;
      }

      for (const enemy of this.state.enemies) {
        if (enemy.dead || projectile.hitEnemyIds.has(enemy.id)) continue;
        if (Math.hypot(enemy.x - projectile.x, enemy.y - projectile.y) >= enemy.radius + projectile.radius) continue;
        this.damageEnemy(enemy, projectile.damage, projectile);
        projectile.hitEnemyIds.add(enemy.id);
        if (projectile.pierce-- <= 0) {
          if (projectile.blastRadius) this.explode(projectile.x, projectile.y, projectile.blastRadius, projectile.damage * 0.65);
          projectile.life = 0;
          break;
        }
      }
    }
    this.state.playerProjectiles = this.state.playerProjectiles.filter((projectile) => projectile.life > 0);

    for (const projectile of this.state.enemyProjectiles) {
      projectile.x += projectile.velocityX * deltaTime;
      projectile.y += projectile.velocityY * deltaTime;
      projectile.life -= deltaTime;
      if (Math.hypot(this.state.player.x - projectile.x, this.state.player.y - projectile.y) < this.state.player.radius + projectile.radius) {
        this.hurtPlayer(projectile.damage, projectile.x, projectile.y);
        projectile.life = 0;
      }
      const outside = projectile.x < ROOM.x || projectile.x > ROOM.x + ROOM.width
        || projectile.y < ROOM.y || projectile.y > ROOM.y + ROOM.height;
      const obstructed = this.state.obstacles.some((obstacle) => circleIntersectsRectangle(projectile.x, projectile.y, projectile.radius, obstacle));
      if (outside || obstructed) projectile.life = 0;
    }
    this.state.enemyProjectiles = this.state.enemyProjectiles.filter((projectile) => projectile.life > 0);
  }

  explode(x, y, radius, damage) {
    this.state.shake += 8;
    this.state.flash = 0.2;
    this.emit('sound', { name: 'explosion' });
    this.emitParticles(x, y, '#ef7957', 28, 1.5);
    for (const enemy of this.state.enemies) {
      if (!enemy.dead && Math.hypot(enemy.x - x, enemy.y - y) < radius + enemy.radius) {
        this.damageEnemy(enemy, damage, { x, y, knockback: 120, burn: 0.3 });
      }
    }
  }

  updateEnemies(deltaTime) {
    for (const enemy of this.state.enemies) {
      if (enemy.dead) {
        enemy.deathTime -= deltaTime;
        continue;
      }
      enemy.elapsed += deltaTime;
      enemy.cooldown -= deltaTime;
      enemy.hitFlash = Math.max(0, enemy.hitFlash - deltaTime * 5);
      this.updateBurn(enemy, deltaTime);

      const angle = Math.atan2(this.state.player.y - enemy.y, this.state.player.x - enemy.x);
      const range = Math.hypot(this.state.player.x - enemy.x, this.state.player.y - enemy.y);
      if (enemy.boss) this.updateBoss(enemy, deltaTime, angle, range);
      else this.updateEnemyFamily(enemy, deltaTime, angle, range);
    }
    this.state.enemies = this.state.enemies.filter((enemy) => !enemy.dead || enemy.deathTime > 0);
  }

  updateBurn(enemy, deltaTime) {
    if (enemy.burnTime <= 0) return;
    enemy.burnTime -= deltaTime;
    enemy.burnTick -= deltaTime;
    if (enemy.burnTick <= 0) {
      enemy.burnTick = 0.35;
      this.damageEnemy(enemy, 3 * this.state.player.damageMultiplier, null, true);
    }
  }

  updateEnemyFamily(enemy, deltaTime, angle, range) {
    let velocityX = 0;
    let velocityY = 0;
    if (enemy.family === 'chase') {
      velocityX = Math.cos(angle) * enemy.speed;
      velocityY = Math.sin(angle) * enemy.speed;
    } else if (enemy.family === 'shoot') {
      if (range > 310) {
        velocityX = Math.cos(angle) * enemy.speed;
        velocityY = Math.sin(angle) * enemy.speed;
      } else if (range < 220) {
        velocityX = -Math.cos(angle) * enemy.speed;
        velocityY = -Math.sin(angle) * enemy.speed;
      }
      if (enemy.cooldown <= 0) {
        this.shootEnemy(enemy, 1, 240 + this.state.floor * 15);
        enemy.cooldown = 1.45 - this.state.floor * 0.06;
      }
    } else if (enemy.family === 'charge') {
      if (enemy.behavior === 'charge') {
        velocityX = enemy.velocityX;
        velocityY = enemy.velocityY;
        enemy.behaviorTime -= deltaTime;
        if (enemy.behaviorTime <= 0) {
          enemy.behavior = 'idle';
          enemy.cooldown = 1.4;
        }
      } else if (enemy.cooldown <= 0 && range < 520) {
        enemy.behavior = 'charge';
        enemy.behaviorTime = 0.55;
        enemy.velocityX = Math.cos(angle) * enemy.speed * 4.3;
        enemy.velocityY = Math.sin(angle) * enemy.speed * 4.3;
        this.telegraph(enemy);
      } else {
        velocityX = Math.cos(angle) * enemy.speed * 0.6;
        velocityY = Math.sin(angle) * enemy.speed * 0.6;
      }
    } else if (enemy.family === 'orbit') {
      const side = Math.sin(enemy.elapsed * 0.7) > 0 ? 1 : -1;
      velocityX = Math.cos(angle) * enemy.speed * 0.55 + Math.cos(angle + Math.PI / 2) * enemy.speed * side;
      velocityY = Math.sin(angle) * enemy.speed * 0.55 + Math.sin(angle + Math.PI / 2) * enemy.speed * side;
      if (enemy.cooldown <= 0) {
        this.shootEnemy(enemy, 3, 190, 0.25);
        enemy.cooldown = 1.8;
      }
    } else if (enemy.family === 'burst') {
      if (range > 380) {
        velocityX = Math.cos(angle) * enemy.speed;
        velocityY = Math.sin(angle) * enemy.speed;
      }
      if (enemy.cooldown <= 0) {
        this.shootEnemy(enemy, 8, 175);
        enemy.cooldown = 2.25;
      }
    } else if (enemy.family === 'summon') {
      if (range > 360) {
        velocityX = Math.cos(angle) * enemy.speed;
        velocityY = Math.sin(angle) * enemy.speed;
      }
      if (enemy.cooldown <= 0) {
        if (this.state.enemies.filter((candidate) => !candidate.dead).length < 12) {
          this.spawnEnemy(
            Math.max(0, enemy.definitionIndex - 2),
            enemy.x + this.state.gameplayRandom.float(-55, 55),
            enemy.y + this.state.gameplayRandom.float(-55, 55),
          );
        } else {
          this.shootEnemy(enemy, 4, 190);
        }
        enemy.cooldown = 2.8;
      }
    }

    moveCircle(enemy, velocityX * deltaTime, velocityY * deltaTime, ROOM, this.state.obstacles);
    if (range < enemy.radius + this.state.player.radius) this.hurtPlayer(enemy.damage, enemy.x, enemy.y, enemy);
  }

  updateBoss(enemy, deltaTime, angle, range) {
    const healthRatio = enemy.health / enemy.maxHealth;
    enemy.phase = healthRatio < 0.34 ? 3 : healthRatio < 0.68 ? 2 : 1;
    enemy.behaviorTime -= deltaTime;

    if (enemy.behavior === 'charge' && enemy.behaviorTime > 0) {
      moveCircle(enemy, enemy.velocityX * deltaTime, enemy.velocityY * deltaTime, ROOM, this.state.obstacles);
    } else {
      enemy.behavior = 'idle';
      const orbitAngle = angle + Math.PI / 2;
      moveCircle(
        enemy,
        (Math.cos(angle) * enemy.speed * 0.35 + Math.cos(orbitAngle) * enemy.speed * 0.55) * deltaTime,
        (Math.sin(angle) * enemy.speed * 0.35 + Math.sin(orbitAngle) * enemy.speed * 0.55) * deltaTime,
        ROOM,
        this.state.obstacles,
      );
    }

    if (enemy.cooldown <= 0) {
      const floor = this.state.floor;
      if (floor === 0) {
        this.shootEnemy(enemy, 8 + enemy.phase * 2, 185 + enemy.phase * 20);
        if (enemy.phase === 3) this.bossCharge(enemy, angle);
      } else if (floor === 1) {
        this.shootEnemy(enemy, 5 + enemy.phase * 2, 210, 0.18);
        for (let index = 0; index < enemy.phase; index += 1) {
          const position = this.findSpawnPosition(ENEMIES[3].size);
          if (position) this.spawnEnemy(3, position.x, position.y);
        }
      } else if (floor === 2) {
        this.shootEnemy(enemy, 12, 150 + enemy.phase * 25);
        this.state.scheduledActions.push({ at: this.state.elapsedTime + 0.35, type: 'bossVolley', enemyId: enemy.id });
      } else if (floor === 3) {
        this.shootEnemy(enemy, 6 + enemy.phase * 2, 230, 0.23);
        this.explode(enemy.x, enemy.y, 80, 0);
        if (enemy.phase > 1) this.bossCharge(enemy, angle);
      } else if (floor === 4) {
        this.shootEnemy(enemy, 10 + enemy.phase * 3, 195);
        if (enemy.phase >= 2) this.shootEnemy(enemy, 5, 285, 0.12);
        if (enemy.phase === 3) this.bossCharge(enemy, angle);
      }
      enemy.cooldown = Math.max(0.75, 1.85 - enemy.phase * 0.25);
    }
    if (range < enemy.radius + this.state.player.radius) this.hurtPlayer(enemy.damage, enemy.x, enemy.y, enemy);
  }

  processScheduledActions() {
    const due = this.state.scheduledActions.filter((action) => action.at <= this.state.elapsedTime);
    this.state.scheduledActions = this.state.scheduledActions.filter((action) => action.at > this.state.elapsedTime);
    for (const action of due) {
      if (action.type !== 'bossVolley') continue;
      const enemy = this.state.enemies.find((candidate) => candidate.id === action.enemyId && !candidate.dead);
      if (enemy) this.shootEnemy(enemy, 7, 230, 0.16);
    }
  }

  bossCharge(enemy, angle) {
    enemy.behavior = 'charge';
    enemy.behaviorTime = 0.48;
    enemy.velocityX = Math.cos(angle) * 420;
    enemy.velocityY = Math.sin(angle) * 420;
    this.telegraph(enemy);
  }

  telegraph(enemy) {
    this.emitParticles(enemy.x, enemy.y, '#ffd087', 14, 0.8);
    this.emit('sound', { name: 'telegraph' });
  }

  shootEnemy(enemy, count = 1, speed = 210, spread = TAU) {
    const baseAngle = Math.atan2(this.state.player.y - enemy.y, this.state.player.x - enemy.x);
    for (let index = 0; index < count; index += 1) {
      const angle = count === 1 ? baseAngle : spread === TAU ? (index / count) * TAU : baseAngle + (index - (count - 1) / 2) * spread;
      this.state.enemyProjectiles.push({
        id: this.nextEntityId++,
        x: enemy.x,
        y: enemy.y,
        velocityX: Math.cos(angle) * speed,
        velocityY: Math.sin(angle) * speed,
        radius: enemy.boss ? 8 : 6,
        life: 5,
        color: enemy.color,
        damage: enemy.damage,
      });
    }
    this.emit('sound', { name: 'enemyShoot' });
  }

  damageEnemy(enemy, amount, source = null, silent = false) {
    if (enemy.dead) return;
    enemy.health -= amount;
    enemy.hitFlash = 0.22;
    if (source) {
      const angle = Math.atan2(enemy.y - source.y, enemy.x - source.x);
      const knockback = source.knockback ?? 20;
      moveCircle(
        enemy,
        Math.cos(angle) * knockback,
        Math.sin(angle) * knockback,
        ROOM,
        this.state.obstacles,
      );
      if (source.burn) enemy.burnTime = Math.max(enemy.burnTime, source.burn * 3);
      this.state.player.hitCount += 1;
      if (this.state.player.blastEvery && this.state.player.hitCount % this.state.player.blastEvery === 0) {
        this.explode(enemy.x, enemy.y, 70, 12 * this.state.player.damageMultiplier);
      }
    }
    if (!silent) {
      this.emit('sound', { name: 'hit' });
      this.addFloatingText(enemy.x, enemy.y - Math.min(40, enemy.radius), Math.round(amount), amount > 25 ? '#ffe59a' : '#ead7c0');
    }
    this.emitParticles(enemy.x, enemy.y, enemy.color, 3, 0.7);
    if (enemy.health <= 0) this.killEnemy(enemy);
  }

  killEnemy(enemy) {
    enemy.dead = true;
    enemy.deathTime = 0.35;
    this.state.kills += 1;
    const player = this.state.player;
    this.spawnDrop('xp', enemy.x, enemy.y, enemy.experience);
    if (this.state.gameplayRandom.next() < 0.28 + player.coinLuck) this.spawnDrop('coin', enemy.x + 12, enemy.y, 1);
    if (this.state.gameplayRandom.next() < 0.045) this.spawnDrop('heart', enemy.x - 12, enemy.y, 1);
    if (this.state.gameplayRandom.next() < player.healOnKillChance) player.health = Math.min(player.maxHealth, player.health + 1);
    this.emitParticles(enemy.x, enemy.y, enemy.color, 16, 1.2);
    if (enemy.boss) {
      this.emit('boss', { visible: false });
      for (let index = 0; index < 10; index += 1) {
        this.spawnDrop(index < 7 ? 'coin' : 'xp', enemy.x + this.state.gameplayRandom.float(-50, 50), enemy.y + this.state.gameplayRandom.float(-50, 50), index < 7 ? 2 : 25);
      }
      this.spawnInteractable('portal', VIEWPORT.width / 2, VIEWPORT.height / 2 + 30);
    }
  }

  hurtPlayer(amount, sourceX, sourceY, source = null) {
    const player = this.state.player;
    if (player.invulnerabilityTime > 0 || player.dashTime > 0) return;
    const finalDamage = Math.max(0.5, amount * (1 - player.armor));
    player.health -= finalDamage;
    player.invulnerabilityTime = 0.9;
    this.state.shake += 14;
    this.state.flash = 0.35;
    this.emit('sound', { name: 'hurt' });
    this.addFloatingText(player.x, player.y - 34, `-${Math.ceil(finalDamage)}`, '#ff7882');
    const angle = Math.atan2(player.y - sourceY, player.x - sourceX);
    moveCircle(player, Math.cos(angle) * 32, Math.sin(angle) * 32, ROOM, this.state.obstacles);
    if (source && player.thorns) this.damageEnemy(source, player.thorns);
    if (player.health <= 0) this.die();
  }

  spawnEncounter(elite = false) {
    const count = 4 + this.state.floor * 2 + this.state.gameplayRandom.int(0, 3) + (elite ? 2 : 0);
    for (let index = 0; index < count; index += 1) {
      const definitionIndex = this.enemyIndexForFloor();
      const position = this.findSpawnPosition(ENEMIES[definitionIndex].size);
      if (position) this.spawnEnemy(definitionIndex, position.x, position.y, elite && index < 2);
    }
  }

  enemyIndexForFloor() {
    const start = this.state.floor * 3;
    const end = Math.min(ENEMIES.length, start + 5);
    return this.state.gameplayRandom.int(start, end - 1);
  }

  isEnemyPositionClear(x, y, radius, minimumPlayerDistance = 0) {
    const collisionRadius = radius + ENEMY_WALL_CLEARANCE;
    const insideRoom = x - collisionRadius >= ROOM.x
      && x + collisionRadius <= ROOM.x + ROOM.width
      && y - collisionRadius >= ROOM.y
      && y + collisionRadius <= ROOM.y + ROOM.height;
    if (!insideRoom) return false;
    if (distance({ x, y }, this.state.player) < minimumPlayerDistance) return false;
    if (this.state.obstacles.some((obstacle) => circleIntersectsRectangle(x, y, collisionRadius, obstacle))) return false;
    return !this.state.enemies.some((enemy) => (
      !enemy.dead
      && Math.hypot(enemy.x - x, enemy.y - y) < enemy.radius + radius + ENEMY_SPAWN_SPACING
    ));
  }

  findSpawnPosition(radius, preferredCenter = null, minimumPlayerDistance = 260) {
    const random = this.state.gameplayRandom;
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const point = {
        x: preferredCenter
          ? clamp(preferredCenter.x + random.float(-80, 80), ROOM.x + radius, ROOM.x + ROOM.width - radius)
          : random.float(ROOM.x + radius + 24, ROOM.x + ROOM.width - radius - 24),
        y: preferredCenter
          ? clamp(preferredCenter.y + random.float(-80, 80), ROOM.y + radius, ROOM.y + ROOM.height - radius)
          : random.float(ROOM.y + radius + 24, ROOM.y + ROOM.height - radius - 24),
      };
      if (this.isEnemyPositionClear(point.x, point.y, radius, minimumPlayerDistance)) return point;
    }

    const step = Math.max(48, radius * 2 + ENEMY_SPAWN_SPACING);
    for (const playerDistance of [minimumPlayerDistance, 80]) {
      for (let y = ROOM.y + radius + 24; y <= ROOM.y + ROOM.height - radius - 24; y += step) {
        for (let x = ROOM.x + radius + 24; x <= ROOM.x + ROOM.width - radius - 24; x += step) {
          if (this.isEnemyPositionClear(x, y, radius, playerDistance)) return { x, y };
        }
      }
    }
    return null;
  }

  spawnEnemy(definitionIndex, x, y, elite = false) {
    const definition = ENEMIES[definitionIndex];
    let position = { x, y };
    if (!this.isEnemyPositionClear(position.x, position.y, definition.size)) {
      position = this.findSpawnPosition(definition.size, position, 80);
    }
    if (!position) return null;
    const health = definition.hp * (1 + this.state.floor * 0.22) * (elite ? 1.8 : 1);
    const enemy = {
      id: this.nextEntityId++,
      definitionIndex,
      x: position.x,
      y: position.y,
      radius: definition.size,
      health,
      maxHealth: health,
      speed: definition.speed,
      damage: definition.damage + (elite ? 1 : 0),
      family: definition.family,
      color: elite ? '#e6b766' : definition.color,
      experience: definition.xp * (elite ? 2 : 1),
      elite,
      boss: false,
      velocityX: 0,
      velocityY: 0,
      elapsed: this.state.gameplayRandom.float(0, 4),
      cooldown: this.state.gameplayRandom.float(0.3, 1.2),
      behavior: 'idle',
      behaviorTime: 0,
      burnTime: 0,
      burnTick: 0,
      dead: false,
      deathTime: 0,
      hitFlash: 0,
    };
    this.state.enemies.push(enemy);
    return enemy;
  }

  spawnBoss() {
    const definition = BOSSES[this.state.floor];
    this.state.enemies.push({
      id: this.nextEntityId++,
      definitionIndex: this.state.floor,
      x: VIEWPORT.width / 2,
      y: 240,
      radius: definition.size,
      health: definition.hp,
      maxHealth: definition.hp,
      speed: 45 + this.state.floor * 4,
      damage: 2 + (this.state.floor > 2 ? 1 : 0),
      family: 'boss',
      color: definition.color,
      experience: 150 + this.state.floor * 45,
      elite: false,
      boss: true,
      velocityX: 0,
      velocityY: 0,
      elapsed: 0,
      cooldown: 1.4,
      behavior: 'idle',
      behaviorTime: 0,
      burnTime: 0,
      burnTick: 0,
      dead: false,
      deathTime: 0,
      hitFlash: 0,
      phase: 1,
    });
    this.emit('sound', { name: 'boss' });
    this.emit('boss', { visible: true, name: definition.name });
  }

  makeObstacles(room) {
    if (room.type === 'boss' || room.type === 'start') return [];
    const random = new Random(hashSeed(this.state.seed + room.x * 191 + room.y * 313, this.state.floor + 17));
    return random.pick(OBSTACLE_LAYOUTS).map(([x, y, width, height]) => ({ x, y, width, height }));
  }

  enterRoom(roomId, restoring = false) {
    const state = this.state;
    state.roomId = roomId;
    const room = this.currentRoom();
    if (!room) throw new Error(`Cannot enter unknown room: ${roomId}`);
    room.visited = true;
    state.enemies = [];
    state.playerProjectiles = [];
    state.enemyProjectiles = [];
    state.pickups = [];
    state.scheduledActions = [];
    state.obstacles = this.makeObstacles(room);
    state.roomBannerTime = 2.3;
    state.player.x = VIEWPORT.width / 2;
    state.player.y = VIEWPORT.height / 2;

    if (!room.cleared) {
      if (room.type === 'combat' || room.type === 'elite') this.spawnEncounter(room.type === 'elite');
      if (room.type === 'boss') this.spawnBoss();
      if (room.type === 'treasure') {
        room.cleared = true;
        if (!room.claimed) this.spawnInteractable('treasure', VIEWPORT.width / 2, VIEWPORT.height / 2);
      }
      if (room.type === 'shop') {
        room.cleared = true;
        this.spawnShop();
      }
      if (room.type === 'healing') {
        room.cleared = true;
        if (!room.claimed) this.spawnInteractable('fountain', VIEWPORT.width / 2, VIEWPORT.height / 2);
      }
      if (room.type === 'secret') {
        room.cleared = true;
        if (!room.claimed) this.spawnInteractable('secret', VIEWPORT.width / 2, VIEWPORT.height / 2);
      }
    } else if (restoring) {
      if (room.type === 'shop') this.spawnShop();
      if (room.type === 'treasure' && !room.claimed) this.spawnInteractable('treasure', VIEWPORT.width / 2, VIEWPORT.height / 2);
      if (room.type === 'healing' && !room.claimed) this.spawnInteractable('fountain', VIEWPORT.width / 2, VIEWPORT.height / 2);
      if (room.type === 'secret' && !room.claimed) this.spawnInteractable('secret', VIEWPORT.width / 2, VIEWPORT.height / 2);
      if (room.type === 'boss') this.spawnInteractable('portal', VIEWPORT.width / 2, VIEWPORT.height / 2 + 30);
    }
    this.emit('sound', { name: 'door' });
  }

  spawnInteractable(kind, x, y, extra = {}) {
    this.state.pickups.push({ id: this.nextEntityId++, kind, x, y, radius: 24, elapsed: 0, interactable: true, used: false, ...extra });
  }

  spawnShop() {
    const room = this.currentRoom();
    const choices = room.shopOffers
      ? room.shopOffers.map((id) => UPGRADE_BY_ID.get(id)).filter(Boolean)
      : this.drawChoices(3);
    room.shopOffers = choices.map((choice) => choice.id);
    room.shopBought ??= [];
    choices.forEach((upgrade, index) => {
      if (room.shopBought.includes(upgrade.id)) return;
      const rarityCost = upgrade.rarity === 'EPIC' ? 12 : upgrade.rarity === 'RARE' ? 5 : 0;
      this.spawnInteractable('shop', VIEWPORT.width / 2 + (index - 1) * 210, VIEWPORT.height / 2, {
        upgradeId: upgrade.id,
        price: 18 + this.state.floor * 7 + rarityCost,
      });
    });
  }

  updatePickups(deltaTime) {
    const player = this.state.player;
    for (const pickup of this.state.pickups) {
      pickup.elapsed += deltaTime;
      if (pickup.used || pickup.interactable) continue;
      pickup.velocityX *= 0.92;
      pickup.velocityY *= 0.92;
      pickup.x += pickup.velocityX * deltaTime;
      pickup.y += pickup.velocityY * deltaTime;
      const range = distance(pickup, player);
      if (range < player.magnetRange) {
        const angle = Math.atan2(player.y - pickup.y, player.x - pickup.x);
        const speed = clamp((player.magnetRange - range) * 9, 80, 650);
        pickup.x += Math.cos(angle) * speed * deltaTime;
        pickup.y += Math.sin(angle) * speed * deltaTime;
      }
      if (range < player.radius + pickup.radius + 5) this.collectPickup(pickup);
    }
    this.state.pickups = this.state.pickups.filter((pickup) => !pickup.used);
  }

  spawnDrop(kind, x, y, value) {
    this.state.pickups.push({
      id: this.nextEntityId++, kind, x, y, radius: kind === 'xp' ? 6 : 9, value,
      elapsed: 0, velocityX: this.state.gameplayRandom.float(-45, 45),
      velocityY: this.state.gameplayRandom.float(-45, 45), interactable: false, used: false,
    });
  }

  collectPickup(pickup) {
    pickup.used = true;
    const player = this.state.player;
    if (pickup.kind === 'xp') this.gainExperience(pickup.value);
    if (pickup.kind === 'coin') player.coins += pickup.value;
    if (pickup.kind === 'heart') player.health = Math.min(player.maxHealth, player.health + 2);
    this.emit('sound', { name: 'pickup' });
    this.emitParticles(pickup.x, pickup.y, pickup.kind === 'heart' ? '#d95265' : '#e9b96e', 7, 0.8);
  }

  interact() {
    if (this.state.mode !== 'playing') return;
    const pickup = this.state.pickups.find((candidate) => candidate.interactable && !candidate.used && distance(candidate, this.state.player) < 85);
    if (!pickup) return;
    const room = this.currentRoom();

    if (pickup.kind === 'treasure') {
      pickup.used = true;
      this.openChoice('TREASURE RELIQUARY', 'Choose what the old saints left behind.', true);
    } else if (pickup.kind === 'fountain' && this.state.player.health < this.state.player.maxHealth) {
      this.state.player.health = Math.min(this.state.player.maxHealth, this.state.player.health + 5);
      pickup.used = true;
      room.claimed = true;
      this.emit('toast', { message: 'THE WATER REMEMBERS WARMTH' });
      this.emit('sound', { name: 'level' });
      this.requestSave();
    } else if (pickup.kind === 'secret') {
      pickup.used = true;
      room.claimed = true;
      this.state.player.coins += 18;
      this.state.player.rerolls += 1;
      this.emit('toast', { message: '+18 COINS · +1 REROLL' });
      this.emit('sound', { name: 'level' });
      this.requestSave();
    } else if (pickup.kind === 'shop') {
      if (this.state.player.coins < pickup.price) {
        this.emit('toast', { message: 'NOT ENOUGH COIN' });
        return;
      }
      this.state.player.coins -= pickup.price;
      pickup.used = true;
      room.shopBought ??= [];
      room.shopBought.push(pickup.upgradeId);
      this.applyUpgrade(pickup.upgradeId);
      this.emit('toast', { message: `${UPGRADE_BY_ID.get(pickup.upgradeId).name.toUpperCase()} ACQUIRED` });
      this.requestSave();
    } else if (pickup.kind === 'portal') {
      pickup.used = true;
      this.advanceFloor();
    }
  }

  gainExperience(amount) {
    const player = this.state.player;
    player.experience += amount * player.experienceMultiplier;
    let levels = 0;
    while (player.experience >= player.experienceNeeded) {
      player.experience -= player.experienceNeeded;
      player.level += 1;
      levels += 1;
      player.experienceNeeded = Math.round(25 + player.level * 13 + player.level ** 2 * 1.4);
    }
    this.state.pendingChoices += levels;
    if (levels && this.state.mode === 'playing') this.openLevelChoice();
  }

  drawChoices(count) {
    const available = UPGRADES.filter((upgrade) => (
      upgrade.weapon
        ? !this.state.player.weapons.includes(upgrade.weapon)
        : (this.state.player.upgrades[upgrade.id] ?? 0) < (upgrade.max ?? Number.POSITIVE_INFINITY)
    ));
    this.state.gameplayRandom.shuffle(available);
    const weighted = available.flatMap((upgrade) => Array(upgrade.rarity === 'COMMON' ? 4 : upgrade.rarity === 'RARE' ? 2 : 1).fill(upgrade));
    const choices = [];
    while (choices.length < count && weighted.length) {
      const upgrade = this.state.gameplayRandom.pick(weighted);
      if (!choices.includes(upgrade)) choices.push(upgrade);
      else weighted.splice(weighted.indexOf(upgrade), 1);
    }
    return choices;
  }

  openLevelChoice() {
    if (this.state.pendingChoices <= 0) return;
    this.state.pendingChoices -= 1;
    this.openChoice('CHOOSE A BLESSING', 'The flame has learned another shape.', false, true);
  }

  openChoice(title, subtitle, treasure = false, level = false) {
    this.state.mode = 'choice';
    this.state.choice = { title, subtitle, treasure, level, options: this.drawChoices(3).map((upgrade) => upgrade.id) };
    this.emit('choice', { choice: this.state.choice });
    this.emit('sound', { name: 'level' });
  }

  chooseUpgrade(upgradeId) {
    if (this.state.mode !== 'choice' || !this.state.choice?.options.includes(upgradeId)) return;
    const treasure = this.state.choice.treasure;
    this.applyUpgrade(upgradeId);
    if (treasure) this.currentRoom().claimed = true;
    this.state.choice = null;
    if (this.state.pendingChoices > 0) this.openLevelChoice();
    else {
      this.state.mode = 'playing';
      this.emit('choiceClosed');
    }
    this.requestSave();
  }

  applyUpgrade(upgradeId) {
    const upgrade = UPGRADE_BY_ID.get(upgradeId);
    if (!upgrade) throw new Error(`Unknown upgrade: ${upgradeId}`);
    const player = this.state.player;
    if (upgrade.weapon) {
      if (player.weapons.length < 2) player.weapons.push(upgrade.weapon);
      else player.weapons[player.activeWeaponIndex] = upgrade.weapon;
    } else {
      player.upgrades[upgrade.id] = (player.upgrades[upgrade.id] ?? 0) + 1;
      upgrade.apply(player);
    }
    this.emit('sound', { name: 'level' });
  }

  rerollChoice() {
    if (this.state.mode !== 'choice' || this.state.player.rerolls <= 0) return;
    this.state.player.rerolls -= 1;
    this.state.choice.options = this.drawChoices(3).map((upgrade) => upgrade.id);
    this.emit('choice', { choice: this.state.choice });
    this.emit('sound', { name: 'reroll' });
  }

  clearRoom() {
    const room = this.currentRoom();
    if (room.cleared) return;
    room.cleared = true;
    this.state.player.roomsCleared += 1;
    if (this.state.player.regeneration && this.state.player.roomsCleared % 6 === 0) {
      this.state.player.health = Math.min(this.state.player.maxHealth, this.state.player.health + this.state.player.regeneration);
    }
    this.emit('toast', { message: 'CHAMBER PURIFIED' });
    this.emit('sound', { name: 'level' });
    this.requestSave();
  }

  checkDoors() {
    const room = this.currentRoom();
    const player = this.state.player;
    if (!room.cleared) return;
    let target = null;
    let side = null;
    if (player.x < ROOM.x + 25 && room.doors.west) [target, side] = [room.doors.west, 'west'];
    if (player.x > ROOM.x + ROOM.width - 25 && room.doors.east) [target, side] = [room.doors.east, 'east'];
    if (player.y < ROOM.y + 25 && room.doors.north) [target, side] = [room.doors.north, 'north'];
    if (player.y > ROOM.y + ROOM.height - 25 && room.doors.south) [target, side] = [room.doors.south, 'south'];
    if (!target) return;

    this.enterRoom(target);
    if (side === 'west') player.x = ROOM.x + ROOM.width - 55;
    if (side === 'east') player.x = ROOM.x + 55;
    if (side === 'north') player.y = ROOM.y + ROOM.height - 55;
    if (side === 'south') player.y = ROOM.y + 55;
    this.requestSave();
  }

  advanceFloor() {
    if (this.state.floor >= 4) {
      this.victory();
      return;
    }
    this.state.floor += 1;
    this.state.rooms = generateFloor(this.state.floor, this.state.seed);
    this.state.roomId = '0,0';
    this.state.player.health = Math.min(this.state.player.maxHealth, this.state.player.health + 3);
    this.state.player.rerolls += 1;
    this.enterRoom('0,0');
    this.emit('toast', { message: `${FLOOR_ROMAN_NUMERALS[this.state.floor]} · ${THEMES[this.state.floor].name}` });
    this.requestSave();
  }

  updateOrbits() {
    const player = this.state.player;
    for (let index = 0; index < player.orbitCount; index += 1) {
      const angle = this.state.elapsedTime * 2.3 + (index / player.orbitCount) * TAU;
      const x = player.x + Math.cos(angle) * 65;
      const y = player.y + Math.sin(angle) * 65;
      for (const enemy of this.state.enemies) {
        if (enemy.dead || Math.hypot(enemy.x - x, enemy.y - y) >= enemy.radius + 9) continue;
        if (enemy.lastOrbitHit && this.state.elapsedTime - enemy.lastOrbitHit <= 0.45) continue;
        enemy.lastOrbitHit = this.state.elapsedTime;
        this.damageEnemy(enemy, 9 * player.damageMultiplier, { x, y, knockback: 25 });
      }
    }
  }

  emitParticles(x, y, color, amount = 1, speed = 1) {
    if (this.state.particles.length > 500) return;
    const count = Math.max(1, Math.floor(amount));
    for (let index = 0; index < count; index += 1) {
      this.state.particles.push({
        x, y, color,
        velocityX: this.state.effectsRandom.float(-70, 70) * speed,
        velocityY: this.state.effectsRandom.float(-70, 70) * speed,
        life: this.state.effectsRandom.float(0.18, 0.5),
        maxLife: 0.5,
        radius: this.state.effectsRandom.float(1, 4),
      });
    }
  }

  addFloatingText(x, y, text, color) {
    this.state.floatingTexts.push({ x, y, text, color, life: 0.7 });
  }

  updateParticles(deltaTime) {
    for (const particle of this.state.particles) {
      particle.x += particle.velocityX * deltaTime;
      particle.y += particle.velocityY * deltaTime;
      particle.velocityX *= 0.96;
      particle.velocityY *= 0.96;
      particle.life -= deltaTime;
    }
    this.state.particles = this.state.particles.filter((particle) => particle.life > 0);
    for (const text of this.state.floatingTexts) {
      text.y -= 30 * deltaTime;
      text.life -= deltaTime;
    }
    this.state.floatingTexts = this.state.floatingTexts.filter((text) => text.life > 0);
  }

  pause() {
    if (this.state.mode !== 'playing') return;
    this.state.mode = 'paused';
    this.emit('screen', { id: 'pause-screen' });
    this.requestSave();
  }

  resume() {
    if (this.state.mode !== 'paused') return;
    this.state.mode = 'playing';
    this.emit('screen', { id: null });
  }

  die() {
    this.state.mode = 'dead';
    this.emit('ending', { kind: 'death' });
    this.emit('boss', { visible: false });
  }

  victory() {
    this.state.mode = 'victory';
    this.emit('ending', { kind: 'victory' });
    this.emit('boss', { visible: false });
    this.emit('sound', { name: 'level' });
  }

  roomTitle() {
    const room = this.currentRoom();
    if (room.type === 'boss') return BOSSES[this.state.floor].name;
    const titles = {
      elite: 'THE GILDED TRIAL', treasure: 'FORGOTTEN RELIQUARY', shop: 'THE ASHEN APOTHECARY',
      healing: 'FONT OF QUIET MERCY', secret: 'A WALL THAT DREAMED', start: THEMES[this.state.floor].name,
    };
    return titles[room.type] ?? 'SEALED CHAMBER';
  }
}
