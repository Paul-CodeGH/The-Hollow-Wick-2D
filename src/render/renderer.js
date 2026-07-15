import { ROOM_BOUNDS, VIEWPORT } from '../config.js';
import { THEMES } from '../content/themes.js';
import { UPGRADE_BY_ID } from '../content/upgrades.js';
import { TAU, clamp, distance } from '../core/math.js';

export class Renderer {
  constructor(canvas, minimapCanvas, assets, debugOverlay = null) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.minimap = minimapCanvas.getContext('2d');
    this.assets = assets;
    this.debugOverlay = debugOverlay;
    this.context.imageSmoothingEnabled = true;
  }

  drawTitleBackdrop(timeSeconds) {
    const context = this.context;
    context.fillStyle = '#09070c';
    context.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);
    for (let index = 0; index < 40; index += 1) {
      const x = (index * 173) % VIEWPORT.width;
      const y = (index * 97 + timeSeconds * 4 * ((index % 3) + 1)) % VIEWPORT.height;
      context.fillStyle = `rgba(204,145,94,${0.05 + (index % 4) * 0.018})`;
      context.beginPath();
      context.arc(x, y, 1 + (index % 2), 0, TAU);
      context.fill();
    }
  }

  render(state, settings, roomTitle) {
    if (!state) {
      this.drawTitleBackdrop(performance.now() / 1000);
      return;
    }
    const theme = THEMES[state.floor];
    const shake = state.shake * settings.shake;
    const shakeX = Math.sin(state.elapsedTime * 91.7) * shake;
    const shakeY = Math.cos(state.elapsedTime * 77.3) * shake;

    this.context.save();
    this.context.translate(shakeX, shakeY);
    this.drawRoom(state, theme);
    this.drawObstacles(state, theme);
    this.drawDoors(state, theme);
    this.drawPickups(state);
    this.drawProjectiles(state);
    this.drawEnemies(state);
    this.drawPlayer(state);
    this.drawParticles(state);
    if (this.debugOverlay?.enabled) this.drawDebugGeometry(state);
    this.context.restore();
    this.drawMinimap(state);

    if (state.flash > 0) {
      this.context.fillStyle = `rgba(255,225,190,${settings.reducedFlash ? Math.min(0.08, state.flash) : state.flash})`;
      this.context.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);
    }
    this.debugOverlay?.update(state, roomTitle);
  }

  drawRoom(state, theme) {
    const context = this.context;
    context.fillStyle = theme.wall;
    context.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);
    const gradient = context.createRadialGradient(VIEWPORT.width / 2, VIEWPORT.height / 2, 80, VIEWPORT.width / 2, VIEWPORT.height / 2, 650);
    gradient.addColorStop(0, theme.floor2);
    gradient.addColorStop(1, theme.floor);
    context.fillStyle = gradient;
    context.fillRect(ROOM_BOUNDS.x, ROOM_BOUNDS.y, ROOM_BOUNDS.width, ROOM_BOUNDS.height);
    context.strokeStyle = theme.trim;
    context.lineWidth = 4;
    context.strokeRect(ROOM_BOUNDS.x, ROOM_BOUNDS.y, ROOM_BOUNDS.width, ROOM_BOUNDS.height);

    context.globalAlpha = 0.16;
    context.strokeStyle = theme.trim;
    context.lineWidth = 1;
    for (let x = ROOM_BOUNDS.x + 35; x < ROOM_BOUNDS.x + ROOM_BOUNDS.width; x += 70) {
      context.beginPath();
      context.moveTo(x, ROOM_BOUNDS.y);
      context.lineTo(x, ROOM_BOUNDS.y + ROOM_BOUNDS.height);
      context.stroke();
    }
    for (let y = ROOM_BOUNDS.y + 35; y < ROOM_BOUNDS.y + ROOM_BOUNDS.height; y += 70) {
      context.beginPath();
      context.moveTo(ROOM_BOUNDS.x, y);
      context.lineTo(ROOM_BOUNDS.x + ROOM_BOUNDS.width, y);
      context.stroke();
    }
    context.globalAlpha = 1;

    const glow = context.createRadialGradient(state.player.x, state.player.y, 15, state.player.x, state.player.y, 260);
    glow.addColorStop(0, `${theme.glow}28`);
    glow.addColorStop(1, 'transparent');
    context.fillStyle = glow;
    context.fillRect(ROOM_BOUNDS.x, ROOM_BOUNDS.y, ROOM_BOUNDS.width, ROOM_BOUNDS.height);
  }

  drawObstacles(state, theme) {
    const context = this.context;
    for (const obstacle of state.obstacles) {
      context.fillStyle = '#100d13aa';
      context.fillRect(obstacle.x + 7, obstacle.y + 9, obstacle.width, obstacle.height);
      context.fillStyle = theme.wall;
      context.fillRect(obstacle.x, obstacle.y, obstacle.width, obstacle.height);
      context.strokeStyle = theme.trim;
      context.lineWidth = 3;
      context.strokeRect(obstacle.x, obstacle.y, obstacle.width, obstacle.height);
      context.globalAlpha = 0.18;
      context.fillStyle = '#fff';
      context.fillRect(obstacle.x + 7, obstacle.y + 7, obstacle.width - 14, 4);
      context.globalAlpha = 1;
    }
  }

  drawDoors(state, theme) {
    const context = this.context;
    const room = state.rooms.find((candidate) => candidate.id === state.roomId);
    for (const side of Object.keys(room.doors)) {
      let x = VIEWPORT.width / 2 - 45;
      let y = ROOM_BOUNDS.y - 12;
      let width = 90;
      let height = 25;
      if (side === 'south') y = ROOM_BOUNDS.y + ROOM_BOUNDS.height - 12;
      if (side === 'west') {
        x = ROOM_BOUNDS.x - 12;
        y = VIEWPORT.height / 2 - 45;
        width = 25;
        height = 90;
      }
      if (side === 'east') {
        x = ROOM_BOUNDS.x + ROOM_BOUNDS.width - 12;
        y = VIEWPORT.height / 2 - 45;
        width = 25;
        height = 90;
      }
      context.fillStyle = room.cleared ? '#09070c' : theme.trim;
      context.fillRect(x, y, width, height);
      context.strokeStyle = theme.glow;
      context.lineWidth = 2;
      context.strokeRect(x, y, width, height);
      if (!room.cleared) {
        context.fillStyle = theme.glow;
        context.globalAlpha = 0.5;
        context.beginPath();
        context.arc(x + width / 2, y + height / 2, 7, 0, TAU);
        context.fill();
        context.globalAlpha = 1;
      }
    }
  }

  drawSprite(image, row, column, x, y, width, height, options = {}) {
    if (!image) return false;
    const columns = options.columns ?? 4;
    const rows = options.rows ?? 4;
    const cellWidth = image.width / columns;
    const cellHeight = image.height / rows;
    this.context.save();
    this.context.translate(x, y);
    if (options.flip) this.context.scale(-1, 1);
    this.context.drawImage(
      image,
      (column % columns) * cellWidth,
      (row % rows) * cellHeight,
      cellWidth,
      cellHeight,
      -width / 2,
      -height / 2,
      width,
      height,
    );
    this.context.restore();
    return true;
  }

  drawPlayer(state) {
    const context = this.context;
    const player = state.player;
    const frame = Math.floor(player.animationTime) % 4;
    const row = Math.abs(Math.sin(player.angle)) > 0.7
      ? (Math.sin(player.angle) > 0 ? 0 : 3)
      : (Math.cos(player.angle) > 0 ? 1 : 2);
    context.save();
    if (player.invulnerabilityTime > 0 && Math.floor(player.invulnerabilityTime * 16) % 2 === 0) context.globalAlpha = 0.35;
    context.shadowBlur = 25;
    context.shadowColor = '#f0a24f';
    const drawn = this.drawSprite(this.assets.hero, row, frame, player.x, player.y, 64, 64, {
      flip: player.angle > Math.PI / 2 || player.angle < -Math.PI / 2,
    });
    if (!drawn) this.drawFallbackPlayer(player);
    context.shadowBlur = 0;
    context.translate(player.x, player.y);
    context.rotate(player.angle);
    context.fillStyle = '#3d2930';
    context.fillRect(8, -4, 28, 8);
    context.fillStyle = '#d3a260';
    context.fillRect(31, -3, 8, 6);
    context.restore();

    for (let index = 0; index < player.orbitCount; index += 1) {
      const angle = state.elapsedTime * 2.3 + (index / player.orbitCount) * TAU;
      const x = player.x + Math.cos(angle) * 65;
      const y = player.y + Math.sin(angle) * 65;
      context.fillStyle = '#ffd379';
      context.shadowColor = '#ff8f4f';
      context.shadowBlur = 18;
      context.beginPath();
      context.arc(x, y, 8, 0, TAU);
      context.fill();
      context.shadowBlur = 0;
    }
  }

  drawFallbackPlayer(player) {
    const context = this.context;
    context.fillStyle = '#e8d8bb';
    context.beginPath();
    context.arc(player.x, player.y, 18, 0, TAU);
    context.fill();
    context.fillStyle = '#5c3343';
    context.fillRect(player.x - 14, player.y + 3, 28, 22);
    context.fillStyle = '#ffbe66';
    context.beginPath();
    context.ellipse(player.x, player.y - 22, 8, 18, 0, 0, TAU);
    context.fill();
  }

  drawEnemies(state) {
    const context = this.context;
    for (const enemy of state.enemies) {
      if (enemy.dead) context.globalAlpha = clamp(enemy.deathTime / 0.35, 0, 1);
      context.save();
      context.shadowBlur = enemy.elite ? 18 : 8;
      context.shadowColor = enemy.color;
      const frame = Math.floor(enemy.elapsed * 6) % 4;
      const drawn = enemy.boss
        ? this.drawSprite(this.assets.bosses, 0, enemy.definitionIndex, enemy.x, enemy.y, enemy.radius * 2.45, enemy.radius * 2.45, { columns: 5, rows: 4 })
        : this.drawSprite(this.assets.enemies, enemy.definitionIndex % 4, frame, enemy.x, enemy.y, enemy.radius * 2.65, enemy.radius * 2.65);
      if (!drawn) this.drawFallbackEnemy(enemy);
      context.shadowBlur = 0;
      if (enemy.elite) {
        context.strokeStyle = '#e8bd68';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(enemy.x, enemy.y, enemy.radius + 6 + Math.sin(enemy.elapsed * 4) * 2, 0, TAU);
        context.stroke();
      }
      if (enemy.boss || enemy.elite) {
        context.fillStyle = '#140d12';
        context.fillRect(enemy.x - enemy.radius, enemy.y + enemy.radius + 8, enemy.radius * 2, 5);
        context.fillStyle = enemy.color;
        context.fillRect(enemy.x - enemy.radius, enemy.y + enemy.radius + 8, enemy.radius * 2 * clamp(enemy.health / enemy.maxHealth, 0, 1), 5);
      }
      context.restore();
      context.globalAlpha = 1;
    }
  }

  drawFallbackEnemy(enemy) {
    const context = this.context;
    context.fillStyle = enemy.hitFlash ? '#fff0df' : enemy.color;
    context.beginPath();
    context.arc(enemy.x, enemy.y + Math.sin(enemy.elapsed * 7) * 2, enemy.radius, 0, TAU);
    context.fill();
    context.fillStyle = '#171018';
    context.beginPath();
    context.arc(enemy.x - enemy.radius * 0.32, enemy.y - enemy.radius * 0.15, 3, 0, TAU);
    context.arc(enemy.x + enemy.radius * 0.32, enemy.y - enemy.radius * 0.15, 3, 0, TAU);
    context.fill();
  }

  drawProjectiles(state) {
    const context = this.context;
    for (const projectile of state.playerProjectiles) {
      context.fillStyle = projectile.color;
      context.shadowBlur = 12;
      context.shadowColor = projectile.color;
      context.beginPath();
      context.arc(projectile.x, projectile.y, projectile.radius, 0, TAU);
      context.fill();
    }
    context.shadowBlur = 0;
    for (const projectile of state.enemyProjectiles) {
      context.fillStyle = projectile.color;
      context.strokeStyle = '#f3c1b5';
      context.lineWidth = 1;
      context.beginPath();
      context.arc(projectile.x, projectile.y, projectile.radius, 0, TAU);
      context.fill();
      context.stroke();
    }
  }

  drawPickups(state) {
    const context = this.context;
    for (const pickup of state.pickups) {
      const bob = Math.sin(pickup.elapsed * 3) * 5;
      context.save();
      context.translate(pickup.x, pickup.y + bob);
      context.shadowBlur = 16;
      context.shadowColor = pickup.kind === 'heart' ? '#e3485d' : '#dbaf63';
      if (pickup.kind === 'xp') this.drawExperiencePickup();
      else if (pickup.kind === 'coin') this.drawCoinPickup();
      else if (pickup.kind === 'heart') {
        context.fillStyle = '#c9465a';
        context.font = '23px Georgia';
        context.textAlign = 'center';
        context.fillText('♥', 0, 7);
      } else this.drawInteractable(state, pickup);
      context.restore();
    }
  }

  drawExperiencePickup() {
    if (this.drawSprite(this.assets.props, 1, 3, 0, 0, 28, 28)) return;
    const context = this.context;
    context.fillStyle = '#d994c0';
    context.beginPath();
    context.moveTo(0, -8);
    context.lineTo(6, 0);
    context.lineTo(0, 8);
    context.lineTo(-6, 0);
    context.fill();
  }

  drawCoinPickup() {
    if (this.drawSprite(this.assets.props, 1, 2, 0, 0, 30, 30)) return;
    this.context.fillStyle = '#d5a653';
    this.context.beginPath();
    this.context.arc(0, 0, 9, 0, TAU);
    this.context.fill();
  }

  drawInteractable(state, pickup) {
    const context = this.context;
    const cells = { portal: [3, 3], shop: [2, 3], treasure: [1, 0], fountain: [1, 1], secret: [3, 1] };
    const [row, column] = cells[pickup.kind] ?? cells.secret;
    const size = pickup.kind === 'portal' ? 125 : pickup.kind === 'shop' ? 110 : 95;
    const fallbackGlyphs = { portal: '◉', treasure: '▣', fountain: '♨', secret: '✦' };
    if (!this.drawSprite(this.assets.props, row, column, 0, 0, size, size)) {
      context.fillStyle = pickup.kind === 'portal' ? '#b15d92' : '#c6a363';
      context.font = pickup.kind === 'portal' ? '58px Georgia' : '42px Georgia';
      context.textAlign = 'center';
      context.fillText(pickup.kind === 'shop' ? UPGRADE_BY_ID.get(pickup.upgradeId)?.icon : fallbackGlyphs[pickup.kind], 0, 14);
    }
    context.shadowBlur = 0;
    context.fillStyle = '#e7d6bb';
    context.font = '10px Arial';
    context.textAlign = 'center';
    if (distance(pickup, state.player) >= 85) return;
    const action = pickup.kind === 'portal' ? 'DESCEND' : pickup.kind === 'fountain' ? 'DRINK' : 'OPEN';
    const label = pickup.kind === 'shop'
      ? `E · ${UPGRADE_BY_ID.get(pickup.upgradeId)?.name.toUpperCase()} · ${pickup.price} COINS`
      : `E · ${action}`;
    context.fillText(label, 0, size * 0.48);
  }

  drawParticles(state) {
    const context = this.context;
    for (const particle of state.particles) {
      context.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
      context.fillStyle = particle.color;
      context.fillRect(particle.x - particle.radius / 2, particle.y - particle.radius / 2, particle.radius, particle.radius);
    }
    context.globalAlpha = 1;
    context.font = 'bold 13px Arial';
    context.textAlign = 'center';
    for (const text of state.floatingTexts) {
      context.globalAlpha = clamp(text.life / 0.7, 0, 1);
      context.fillStyle = text.color;
      context.fillText(text.text, text.x, text.y);
    }
    context.globalAlpha = 1;
  }

  drawMinimap(state) {
    const context = this.minimap;
    const currentRoom = state.rooms.find((room) => room.id === state.roomId);
    context.clearRect(0, 0, 190, 130);
    const minX = Math.min(...state.rooms.map((room) => room.x));
    const maxX = Math.max(...state.rooms.map((room) => room.x));
    const minY = Math.min(...state.rooms.map((room) => room.y));
    const maxY = Math.max(...state.rooms.map((room) => room.y));
    const size = Math.min(19, 115 / (maxX - minX + 1), 165 / (maxY - minY + 1));
    const offsetX = 95 - ((minX + maxX + 1) * size) / 2;
    const offsetY = 65 - ((minY + maxY + 1) * size) / 2;
    for (const room of state.rooms) {
      if (!room.visited && room.type === 'secret') continue;
      if (!room.visited && !Object.values(currentRoom.doors).includes(room.id)) continue;
      const x = offsetX + room.x * size;
      const y = offsetY + room.y * size;
      context.fillStyle = room.id === currentRoom.id ? '#f0c578' : room.cleared ? '#766369' : '#352b32';
      if (room.type === 'boss') context.fillStyle = room.id === currentRoom.id ? '#f0c578' : '#8c3549';
      if (room.type === 'treasure' && room.visited) context.fillStyle = '#ae8a4f';
      if (room.type === 'shop' && room.visited) context.fillStyle = '#668282';
      context.fillRect(x + 2, y + 2, size - 4, size - 4);
      context.strokeStyle = '#d6b98a';
      context.globalAlpha = 0.45;
      context.strokeRect(x + 2, y + 2, size - 4, size - 4);
      context.globalAlpha = 1;
    }
  }

  drawDebugGeometry(state) {
    const context = this.context;
    context.save();
    context.strokeStyle = '#54e3ff';
    context.lineWidth = 1;
    context.setLineDash([5, 4]);
    context.strokeRect(ROOM_BOUNDS.x, ROOM_BOUNDS.y, ROOM_BOUNDS.width, ROOM_BOUNDS.height);
    for (const obstacle of state.obstacles) context.strokeRect(obstacle.x, obstacle.y, obstacle.width, obstacle.height);
    context.setLineDash([]);
    context.strokeStyle = '#66ff7a';
    for (const entity of [state.player, ...state.enemies]) {
      context.beginPath();
      context.arc(entity.x, entity.y, entity.radius, 0, TAU);
      context.stroke();
    }
    context.restore();
  }
}
