import { WEAPONS } from './weapons.js';

export const UPGRADES = Object.freeze([
  { id: 'damage', name: 'Black Tallow', icon: '◆', tag: 'PASSIVE · DAMAGE', description: '+18% weapon damage.', rarity: 'COMMON', max: 6, apply: (player) => { player.damageMultiplier *= 1.18; } },
  { id: 'fireRate', name: 'Quickened Prayer', icon: '❖', tag: 'PASSIVE · HASTE', description: '+15% firing speed.', rarity: 'COMMON', max: 6, apply: (player) => { player.fireRateMultiplier *= 0.85; } },
  { id: 'health', name: 'Red Communion', icon: '♥', tag: 'PASSIVE · VITALITY', description: '+2 maximum health and heal 2.', rarity: 'COMMON', max: 5, apply: (player) => { player.maxHealth += 2; player.health = Math.min(player.maxHealth, player.health + 2); } },
  { id: 'speed', name: 'Pilgrim Spurs', icon: '➶', tag: 'PASSIVE · MOTION', description: '+9% movement speed.', rarity: 'COMMON', max: 4, apply: (player) => { player.speed *= 1.09; } },
  { id: 'bullets', name: 'Forked Wick', icon: '⋔', tag: 'PASSIVE · PROJECTILE', description: 'Fire one extra projectile with modest spread.', rarity: 'RARE', max: 2, apply: (player) => { player.extraShots += 1; } },
  { id: 'pierce', name: 'Widow Needle', icon: '⇥', tag: 'PASSIVE · PROJECTILE', description: 'Projectiles pierce one additional foe.', rarity: 'RARE', max: 3, apply: (player) => { player.pierce += 1; } },
  { id: 'burn', name: 'Saint Ember', icon: '♨', tag: 'PASSIVE · ELEMENT', description: 'Hits ignite enemies for lingering damage.', rarity: 'RARE', max: 3, apply: (player) => { player.burn += 0.35; } },
  { id: 'crit', name: 'Mercyless Eye', icon: '◉', tag: 'PASSIVE · PRECISION', description: '+10% critical chance.', rarity: 'RARE', max: 4, apply: (player) => { player.criticalChance += 0.1; } },
  { id: 'magnet', name: 'Ashen Magnet', icon: '∪', tag: 'PASSIVE · UTILITY', description: 'Greatly increase pickup reach.', rarity: 'COMMON', max: 3, apply: (player) => { player.magnetRange += 70; } },
  { id: 'armor', name: 'Waxen Skin', icon: '⬟', tag: 'PASSIVE · GUARD', description: 'Reduce incoming damage by 12%.', rarity: 'RARE', max: 4, apply: (player) => { player.armor = 1 - (1 - player.armor) * 0.88; } },
  { id: 'dash', name: 'Wind Votive', icon: '≋', tag: 'PASSIVE · DODGE', description: 'Dodge recovers 20% faster.', rarity: 'COMMON', max: 4, apply: (player) => { player.dashRate *= 0.8; } },
  { id: 'healKill', name: 'Sanguine Psalm', icon: '†', tag: 'PASSIVE · SUSTAIN', description: 'Small chance to heal after a kill.', rarity: 'EPIC', max: 2, apply: (player) => { player.healOnKillChance += 0.035; } },
  { id: 'blast', name: 'Bell of Ruin', icon: '◌', tag: 'PASSIVE · IMPACT', description: 'Every eighth hit creates a damaging pulse.', rarity: 'EPIC', max: 1, apply: (player) => { player.blastEvery = 8; } },
  { id: 'orbit', name: 'Little Vesper', icon: '☽', tag: 'FAMILIAR · GUARD', description: 'A small flame orbits you and harms foes.', rarity: 'EPIC', max: 2, apply: (player) => { player.orbitCount += 1; } },
  { id: 'xp', name: 'Scholar’s Ash', icon: '✧', tag: 'PASSIVE · GROWTH', description: '+25% experience gained.', rarity: 'COMMON', max: 3, apply: (player) => { player.experienceMultiplier *= 1.25; } },
  { id: 'coin', name: 'Gilded Soot', icon: '●', tag: 'PASSIVE · FORTUNE', description: 'Enemies drop more coins.', rarity: 'COMMON', max: 3, apply: (player) => { player.coinLuck += 0.2; } },
  { id: 'projectile', name: 'Long Vigil', icon: '➵', tag: 'PASSIVE · RANGE', description: '+20% projectile speed and range.', rarity: 'COMMON', max: 4, apply: (player) => { player.projectileSpeedMultiplier *= 1.2; player.projectileLifeMultiplier *= 1.12; } },
  { id: 'knockback', name: 'Iron Litany', icon: '»', tag: 'PASSIVE · FORCE', description: 'Shots push enemies farther away.', rarity: 'COMMON', max: 3, apply: (player) => { player.knockback += 45; } },
  { id: 'regen', name: 'Quiet Incense', icon: '♧', tag: 'PASSIVE · SUSTAIN', description: 'Heal 1 after every six cleared rooms.', rarity: 'RARE', max: 2, apply: (player) => { player.regeneration += 1; } },
  { id: 'thorns', name: 'Crown of Pins', icon: '✹', tag: 'PASSIVE · RETORT', description: 'Contact damage harms the attacker.', rarity: 'RARE', max: 2, apply: (player) => { player.thorns += 18; } },
  ...['censer', 'needle', 'lantern', 'mortar', 'halo'].map((weaponId) => ({
    id: weaponId,
    weapon: weaponId,
    name: WEAPONS[weaponId].name,
    icon: WEAPONS[weaponId].icon,
    tag: `WEAPON · ${weaponId === 'censer' ? 'SCATTER' : weaponId === 'needle' ? 'RAPID' : weaponId === 'lantern' ? 'BEAM' : weaponId === 'mortar' ? 'BLAST' : 'ARCANE'}`,
    description: WEAPONS[weaponId].description,
    rarity: ['lantern', 'mortar', 'halo'].includes(weaponId) ? 'EPIC' : 'RARE',
  })),
]);

export const UPGRADE_BY_ID = new Map(UPGRADES.map((upgrade) => [upgrade.id, upgrade]));
