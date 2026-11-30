// World layout: the 4 kingdoms + the player's Sovereign Frontier, villages, landmarks, travel circles, dungeons.
export const REGIONS = {
  aurelia: {
    key: 'aurelia', name: 'Kingdom of Aurelia', short: 'Aurelia', ruler: 'King Aldric IV', race: 'Human', x: 0, z: 0, r: 260, cityR: 125, cityH: 4,
    color: '#ffd36a', danger: [1, 6], desc: 'The Radiant Human Capital: white-stone castle, market square, Guild HQ and the Colosseum.',
    mobs: ['slime', 'slime', 'goblin', 'wolf'],
  },
  sylvanor: {
    key: 'sylvanor', name: 'Sylvanor', short: 'Sylvanor', ruler: 'High Queen Elowyn', race: 'High Elf', x: -580, z: -540, r: 300, cityR: 95, cityH: 6,
    color: '#60ffc8', danger: [6, 13], desc: 'Elven World-Tree Realm of glowing spirit trees, floating shrines and mystical lakes.',
    mobs: ['slime', 'wolf', 'griffin', 'darkmage', 'golem'],
  },
  valkorath: {
    key: 'valkorath', name: 'Valkorath Empire', short: 'Valkorath', ruler: 'Forge-Emperor Brakka', race: 'Dwarf & Beastkin', x: 580, z: -540, r: 300, cityR: 100, cityH: 22,
    color: '#ff8040', danger: [10, 19], desc: 'Dwarven & Beastkin volcanic empire of magma canyons, iron forges and warrior fortresses.',
    mobs: ['golem', 'orc', 'wyvern', 'wolf', 'goblin'],
  },
  netheris: {
    key: 'netheris', name: 'Netheris', short: 'Netheris', ruler: 'Demon Lord Vaelthrax', race: 'Demon', x: 560, z: 560, r: 300, cityR: 100, cityH: 10,
    color: '#c040ff', danger: [16, 28], desc: "The Demon Lord's Dark Dominion: obsidian citadels, corrupted wastelands and army camps.",
    mobs: ['skeleton', 'darkmage', 'orc', 'demon_soldier', 'imp'],
  },
  frontier: {
    key: 'frontier', name: 'Sovereign Frontier', short: 'Frontier', ruler: null, race: 'Unclaimed', x: -560, z: 560, r: 260, cityR: 110, cityH: 5,
    color: '#7affc8', danger: [3, 9], desc: 'Fertile unclaimed lands. Raise your banner here to found your own Sovereign Kingdom.',
    mobs: ['slime', 'goblin', 'wolf', 'orc'], player: true,
  },
};
export const KINGDOM_KEYS = ['aurelia', 'sylvanor', 'valkorath', 'netheris'];

export function regionAt(x, z) {
  let best = 'wilds', bd = Infinity;
  for (const R of Object.values(REGIONS)) {
    const d = Math.hypot(x - R.x, z - R.z) / R.r;
    if (d < 1 && d < bd) { bd = d; best = R.key; }
  }
  return best;
}
export function regionWeight(R, x, z) {
  const d = Math.hypot(x - R.x, z - R.z);
  const t = Math.min(1, Math.max(0, (R.r * 1.25 - d) / (R.r * 0.6)));
  return t * t * (3 - 2 * t);
}

// Fast-travel teleportation circles
export const CIRCLES = [
  { id: 'c_aurelia', name: 'Aurelia Grand Plaza', x: 0, z: 18, region: 'aurelia' },
  { id: 'c_sylvanor', name: 'Sylvanor World-Tree', x: -580, z: -500, region: 'sylvanor' },
  { id: 'c_valkorath', name: 'Valkorath Forge Gate', x: 580, z: -490, region: 'valkorath' },
  { id: 'c_netheris', name: 'Netheris Ashen Gate', x: 520, z: 470, region: 'netheris' },
  { id: 'c_frontier', name: 'Frontier Crossing', x: -540, z: 500, region: 'frontier' },
  { id: 'c_riverwood', name: 'Riverwood Village', x: -280, z: -120, region: 'wilds' },
  { id: 'c_emberfall', name: 'Emberfall Village', x: 300, z: -140, region: 'wilds' },
  { id: 'c_greyhollow', name: 'Greyhollow Village', x: 260, z: 280, region: 'wilds' },
  { id: 'c_meadow', name: 'Sunmeadow Village', x: -260, z: 270, region: 'wilds' },
];
export const VILLAGES = [
  { name: 'Riverwood', x: -280, z: -150 }, { name: 'Emberfall', x: 300, z: -170 },
  { name: 'Greyhollow', x: 260, z: 250 }, { name: 'Sunmeadow', x: -260, z: 240 },
];

// Dungeon entrances (instanced interiors live in the Rift Realm far below the map)
export const DUNGEONS = [
  { id: 'd_slime', name: 'Verdant Slime Grotto', x: -200, z: 60, region: 'aurelia', level: 4, floors: 2, theme: 'cave', boss: 'golem', mobs: ['slime', 'goblin'], traps: ['spike'] },
  { id: 'd_catacomb', name: 'Forgotten Royal Catacombs', x: -470, z: 400, region: 'frontier', level: 8, floors: 2, theme: 'crypt', boss: 'lich_king', mobs: ['skeleton', 'darkmage', 'wolf'], traps: ['spike', 'fire'] },
  { id: 'd_sylvan', name: 'Withered Root Labyrinth', x: -700, z: -380, region: 'sylvanor', level: 12, floors: 3, theme: 'root', boss: 'behemoth', mobs: ['wolf', 'darkmage', 'golem', 'griffin'], traps: ['spike', 'fire'] },
  { id: 'd_frost', name: 'Glacial Mirror Spire', x: 150, z: -330, region: 'wilds', level: 15, floors: 3, theme: 'ice', boss: 'fallen_hero', mobs: ['elf_ranger', 'golem', 'skeleton'], traps: ['spike', 'frost'] },
  { id: 'd_magma', name: 'Molten Core Depths', x: 720, z: -660, region: 'valkorath', level: 18, floors: 3, theme: 'magma', boss: 'storm_titan', mobs: ['golem', 'orc', 'imp', 'wyvern'], traps: ['fire', 'spike'] },
  { id: 'd_abyss', name: 'Abyssal Throne Vault', x: 700, z: 700, region: 'netheris', level: 26, floors: 4, theme: 'abyss', boss: 'demon_general', mobs: ['skeleton', 'demon_soldier', 'darkmage', 'imp'], traps: ['fire', 'spike', 'frost'] },
];

// World-boss lairs (spawned & driven by world/Bosses.js)
export const LAIRS = [
  { type: 'dragon', x: 700, z: -380, name: 'Crimson Peak', region: 'valkorath' },
  { type: 'lich_king', x: 380, z: 720, name: 'Crypt of Morvayne', region: 'netheris' },
  { type: 'behemoth', x: -760, z: -640, name: 'Elder Grove', region: 'sylvanor' },
  { type: 'storm_titan', x: 420, z: -720, name: 'Thunder Spire', region: 'valkorath' },
  { type: 'demon_general', x: 680, z: 520, name: 'Legion Camp', region: 'netheris' },
  { type: 'demon_lord', x: 600, z: 640, name: 'Throne of Netheris', region: 'netheris' },
];

// Resource node fields: [kind, x, z, radius, count]
export const NODE_FIELDS = [
  ['herb', 140, 120, 80, 10], ['herb', -150, -160, 80, 10], ['ore', 220, -90, 60, 6],
  ['herb', -560, -420, 160, 16], ['spirit', -620, -620, 120, 10],
  ['ore', 560, -420, 160, 16], ['mithril', 660, -640, 120, 8], ['fireherb', 480, -600, 120, 8],
  ['ore', 560, 640, 140, 10], ['abyss', 640, 480, 120, 10], ['bloodroot', 460, 600, 120, 8],
  ['herb', -560, 640, 150, 14], ['ore', -680, 520, 100, 8], ['wood', -440, 480, 120, 10],
];

// Main roads (for dirt colouring and caravans)
export const ROADS = [
  [0, 0, -580, -540], [0, 0, 580, -540], [0, 0, 560, 560], [0, 0, -560, 560],
  [-280, -150, -580, -540], [300, -170, 580, -540],
];
