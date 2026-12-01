// Item database: materials, herbs, consumables, equipment templates, loot tables.
export const ITEMS = {
  // ---- materials
  wood: { name: 'Timber', type: 'mat', icon: '🪵', value: 4, desc: 'Sturdy lumber for construction.' },
  stone: { name: 'Stone Block', type: 'mat', icon: '🪨', value: 4, desc: 'Cut stone for walls and keeps.' },
  iron_ore: { name: 'Iron Ore', type: 'mat', icon: '⛓', value: 9, desc: 'Common ore for forging.' },
  mithril_ore: { name: 'Mithril Ore', type: 'mat', icon: '💠', value: 35, desc: 'Silvery elven ore, light and strong.' },
  adamantite: { name: 'Adamantite', type: 'mat', icon: '🔷', value: 90, desc: 'Nearly indestructible metal from Valkorath.' },
  dragon_scale: { name: 'Dragon Scale', type: 'mat', icon: '🐉', value: 260, desc: 'Scale of an Ancient Dragon. Legendary forging material.' },
  slime_core: { name: 'Slime Core', type: 'mat', icon: '🟢', value: 6, desc: 'Gelatinous core. Useful in alchemy & taming.' },
  wolf_pelt: { name: 'Wolf Pelt', type: 'mat', icon: '🐺', value: 12, desc: 'Thick pelt for leather armour.' },
  goblin_ear: { name: 'Goblin Ear', type: 'mat', icon: '👂', value: 8, desc: 'Proof of extermination.' },
  bone: { name: 'Cursed Bone', type: 'mat', icon: '🦴', value: 14, desc: 'From the undead.' },
  orc_tusk: { name: 'Orc Tusk', type: 'mat', icon: '🦷', value: 22, desc: 'Prized by dwarven smiths.' },
  golem_heart: { name: 'Golem Heart', type: 'mat', icon: '💎', value: 70, desc: 'Rune-etched core of a golem.' },
  spirit_essence: { name: 'Spirit Essence', type: 'mat', icon: '✨', value: 45, desc: 'Condensed mana from Sylvanor.' },
  abyss_shard: { name: 'Abyss Shard', type: 'mat', icon: '🔮', value: 100, desc: 'Crystallised darkness from Netheris.' },
  demon_horn: { name: 'Demon Horn', type: 'mat', icon: '😈', value: 85, desc: 'Horn of a demon soldier.' },
  griffin_feather: { name: 'Griffin Feather', type: 'mat', icon: '🪶', value: 55, desc: 'Light as wind.' },
  wyvern_fang: { name: 'Wyvern Fang', type: 'mat', icon: '🗡', value: 75, desc: 'Venomous fang.' },
  magma_core: { name: 'Magma Core', type: 'mat', icon: '🔥', value: 65, desc: 'Still burning.' },
  // ---- herbs
  moonleaf: { name: 'Moonleaf', type: 'herb', icon: '🌿', value: 10, desc: 'Common healing herb.' },
  fireblossom: { name: 'Fireblossom', type: 'herb', icon: '🌺', value: 20, desc: 'Grows near magma.' },
  frostcap: { name: 'Frostcap', type: 'herb', icon: '🍄', value: 18, desc: 'Cool mana-rich mushroom.' },
  spirit_moss: { name: 'Spirit Moss', type: 'herb', icon: '🍀', value: 28, desc: 'Glows softly in Sylvanor.' },
  bloodroot: { name: 'Bloodroot', type: 'herb', icon: '🥀', value: 32, desc: 'Thrives in corrupted soil.' },
  // ---- consumables
  potion_hp: { name: 'Health Potion', type: 'use', icon: '🧪', value: 25, use: { heal: 0.4 }, desc: 'Restores 40% HP.' },
  hi_potion: { name: 'Hi-Potion', type: 'use', icon: '❤️', value: 70, use: { heal: 0.75 }, desc: 'Restores 75% HP.' },
  elixir: { name: 'Grand Elixir', type: 'use', icon: '🌟', value: 300, use: { heal: 1, mana: 1 }, desc: 'Fully restores HP & MP.' },
  potion_mp: { name: 'Mana Potion', type: 'use', icon: '🔵', value: 30, use: { mana: 0.5 }, desc: 'Restores 50% MP.' },
  elixir_might: { name: 'Elixir of Might', type: 'use', icon: '💪', value: 90, use: { buff: 'might', dur: 90 }, desc: '+30% damage for 90s.' },
  iron_skin: { name: 'Iron Skin Draught', type: 'use', icon: '🛡', value: 80, use: { buff: 'iron', dur: 90 }, desc: '-30% damage taken for 90s.' },
  swiftness: { name: 'Swiftness Tonic', type: 'use', icon: '💨', value: 70, use: { buff: 'swift', dur: 90 }, desc: '+30% move speed for 90s.' },
  phoenix: { name: 'Phoenix Feather', type: 'use', icon: '🔥', value: 400, use: { passive: 'revive' }, desc: 'Automatically revives you once on death.' },
  taming_charm: { name: 'Taming Charm', type: 'use', icon: '🎀', value: 60, desc: 'Consumed when taming a weakened beast. Greatly raises success.' },
  return_scroll: { name: 'Return Scroll', type: 'use', icon: '📜', value: 50, use: { recall: true }, desc: 'Teleports you to the nearest discovered circle.' },
};

// ---- Equipment templates
export const TIERS = [
  { name: 'Iron', mul: 1, color: '#c8c8d0' }, { name: 'Steel', mul: 1.7, color: '#a8d0ff' }, { name: 'Mithril', mul: 2.8, color: '#80ffe0' },
  { name: 'Adamantite', mul: 4.4, color: '#b080ff' }, { name: 'Dragonbone', mul: 6.8, color: '#ffb040' }, { name: 'Mythic', mul: 10, color: '#ff5a8a' },
];
export const WEAPON_TYPES = {
  sword: { name: 'Sword', atk: 10, crit: 0.03 }, greatsword: { name: 'Greatsword', atk: 14, crit: 0 }, katana: { name: 'Katana', atk: 11, crit: 0.06 },
  daggers: { name: 'Twin Daggers', atk: 8, crit: 0.1, spd: 0.05 }, staff: { name: 'Staff', atk: 7, mp: 40 }, spear: { name: 'Spear', atk: 12, crit: 0.02 }, scythe: { name: 'Scythe', atk: 12, crit: 0.04 },
  // Task 6: the Archer's Bow and the Artificer's Hammer are real gear (forge, shops, loot, refine, evolve)
  bow: { name: 'Bow', atk: 10, crit: 0.05 }, hammer: { name: 'Hammer', atk: 13, def: 3 },
};
export const EVOLUTIONS = {
  sword: ['Radiant Blade', 'Astral Excelsior', 'Genesis Sword of the Hero'],
  greatsword: ['Titan Cleaver', 'Worldbreaker', 'Ragnarok Greatblade'],
  katana: ['Moonlit Edge', 'Kusanagi of Storms', 'Void-Cutter Amenohabakiri'],
  daggers: ['Fang & Claw', 'Twin Eclipses', 'Shadow Monarch Daggers'],
  staff: ['Archon Staff', 'Staff of the Starsea', 'Grand Grimoire Scepter'],
  spear: ['Dragoon Lance', 'Skypiercer Gungnir', 'Longinus Ascendant'],
  scythe: ['Soul Reaper', 'Harvester of Stars', "Death's Final Verdict"],
  bow: ['Moonstring Longbow', 'Skyrend Recurve', 'Astral Heavenpiercer'],
  hammer: ['Runeforge Maul', 'Thunderforge Hammer', 'Anvil of Genesis'],
};
export const EVO_COST = [
  { mithril_ore: 6, spirit_essence: 3, gold: 2000 },
  { adamantite: 6, dragon_scale: 2, golem_heart: 2, gold: 8000 },
  { dragon_scale: 5, abyss_shard: 5, demon_horn: 5, gold: 25000 },
];
export const ARMOR_SLOTS = {
  head: { name: 'Helm', def: 4, hp: 15 }, chest: { name: 'Cuirass', def: 9, hp: 35 }, hands: { name: 'Gauntlets', def: 3, atk: 2 }, feet: { name: 'Greaves', def: 3, spd: 0.03 },
  acc: { name: 'Ring', crit: 0.03, mp: 20, atk: 2 },
};
export const ARMOR_STYLES = ['knight', 'samurai', 'leather', 'darklord', 'holy', 'robe', 'ninja'];
export const SLOTS = ['weapon', 'head', 'chest', 'hands', 'feet', 'acc1', 'acc2'];

let UID = Date.now() % 100000;
export function makeGear(kind, sub, tier, opts = {}) {
  const T = TIERS[Math.min(tier, TIERS.length - 1)];
  const g = { uid: 'g' + (UID++) + Math.floor(Math.random() * 1000), kind, sub, tier, plus: 0, evo: 0, element: opts.element || null, style: opts.style || null };
  g.name = gearName(g);
  g.stats = gearStats(g);
  void T;
  return g;
}
export function gearName(g) {
  const T = TIERS[g.tier];
  if (g.kind === 'weapon') {
    const base = g.evo > 0 ? EVOLUTIONS[g.sub][g.evo - 1] : `${T.name} ${WEAPON_TYPES[g.sub].name}`;
    return base + (g.plus ? ` +${g.plus}` : '');
  }
  const S = ARMOR_SLOTS[g.sub];
  const nm = g.sub === 'acc' ? ['Ring', 'Amulet', 'Talisman'][g.tier % 3] : S.name;
  return `${T.name} ${nm}${g.style && g.sub === 'chest' ? ` (${g.style})` : ''}${g.plus ? ` +${g.plus}` : ''}`;
}
export function gearStats(g) {
  const m = TIERS[g.tier].mul * (1 + g.plus * 0.08) * Math.pow(1.6, g.evo);
  const base = g.kind === 'weapon' ? WEAPON_TYPES[g.sub] : ARMOR_SLOTS[g.sub];
  const s = {};
  for (const k of ['atk', 'def', 'hp', 'mp']) if (base[k]) s[k] = Math.round(base[k] * m);
  if (base.crit) s.crit = +(base.crit * (1 + g.tier * 0.2 + g.evo * 0.3)).toFixed(3);
  if (base.spd) s.spd = +(base.spd * (1 + g.tier * 0.15)).toFixed(3);
  if (g.evo > 0) s.elemBonus = 0.1 * g.evo;
  return s;
}
export function gearValue(g) { return Math.round((g.kind === 'weapon' ? 60 : 40) * TIERS[g.tier].mul * (1 + g.plus * 0.15) * Math.pow(3, g.evo)); }
export function randomGear(tier, opts = {}) {
  const weapon = Math.random() < 0.5;
  const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
  return weapon ? makeGear('weapon', pickOne(Object.keys(WEAPON_TYPES)), tier, opts) : makeGear('armor', pickOne(['head', 'chest', 'hands', 'feet', 'acc']), tier, { style: pickOne(ARMOR_STYLES), ...opts });
}
export function refreshGear(g) { g.name = gearName(g); g.stats = gearStats(g); return g; }
export function statLine(s) {
  const out = [];
  if (s.atk) out.push(`ATK +${s.atk}`); if (s.def) out.push(`DEF +${s.def}`); if (s.hp) out.push(`HP +${s.hp}`); if (s.mp) out.push(`MP +${s.mp}`);
  if (s.crit) out.push(`CRIT +${Math.round(s.crit * 100)}%`); if (s.spd) out.push(`SPD +${Math.round(s.spd * 100)}%`); if (s.elemBonus) out.push(`Skill DMG +${Math.round(s.elemBonus * 100)}%`);
  return out.join(' · ');
}

// ---- Loot tables: [itemId, chance, min, max]
export const LOOT = {
  slime: [['slime_core', 0.8, 1, 2], ['moonleaf', 0.2, 1, 1]],
  wolf: [['wolf_pelt', 0.7, 1, 2], ['potion_hp', 0.05, 1, 1]],
  goblin: [['goblin_ear', 0.8, 1, 1], ['iron_ore', 0.3, 1, 2], ['wood', 0.3, 1, 2]],
  skeleton: [['bone', 0.8, 1, 2], ['iron_ore', 0.3, 1, 2]],
  orc: [['orc_tusk', 0.6, 1, 1], ['iron_ore', 0.5, 2, 3], ['potion_hp', 0.1, 1, 1]],
  darkmage: [['spirit_essence', 0.25, 1, 1], ['potion_mp', 0.25, 1, 1], ['bloodroot', 0.2, 1, 1]],
  golem: [['golem_heart', 0.3, 1, 1], ['stone', 0.9, 2, 4], ['mithril_ore', 0.3, 1, 2]],
  griffin: [['griffin_feather', 0.8, 1, 2]],
  wyvern: [['wyvern_fang', 0.7, 1, 1], ['magma_core', 0.3, 1, 1]],
  imp: [['abyss_shard', 0.15, 1, 1], ['fireblossom', 0.3, 1, 1]],
  demon_soldier: [['demon_horn', 0.5, 1, 1], ['abyss_shard', 0.2, 1, 1], ['adamantite', 0.1, 1, 1]],
  dragon: [['dragon_scale', 1, 3, 5], ['magma_core', 1, 2, 3], ['elixir', 1, 1, 1]],
  lich_king: [['abyss_shard', 1, 3, 4], ['spirit_essence', 1, 3, 4], ['phoenix', 0.5, 1, 1]],
  demon_general: [['demon_horn', 1, 3, 5], ['abyss_shard', 1, 2, 3], ['adamantite', 1, 2, 3]],
  behemoth: [['wolf_pelt', 1, 5, 8], ['golem_heart', 1, 1, 2], ['spirit_essence', 1, 2, 3]],
  storm_titan: [['golem_heart', 1, 2, 3], ['adamantite', 1, 2, 4], ['mithril_ore', 1, 3, 5]],
  fallen_hero: [['spirit_essence', 1, 3, 4], ['phoenix', 1, 1, 1], ['mithril_ore', 1, 3, 4]],
};

// ---- Recipes
export const ALCHEMY = [
  { out: 'potion_hp', n: 2, cost: { moonleaf: 2 } },
  { out: 'potion_mp', n: 2, cost: { frostcap: 2 } },
  { out: 'hi_potion', n: 1, cost: { moonleaf: 2, spirit_moss: 1 } },
  { out: 'elixir', n: 1, cost: { spirit_moss: 2, bloodroot: 1, fireblossom: 1 } },
  { out: 'elixir_might', n: 1, cost: { fireblossom: 2, orc_tusk: 1 } },
  { out: 'iron_skin', n: 1, cost: { frostcap: 1, stone: 2, bone: 1 } },
  { out: 'swiftness', n: 1, cost: { griffin_feather: 1, moonleaf: 2 } },
  { out: 'phoenix', n: 1, cost: { fireblossom: 3, spirit_essence: 2, magma_core: 1 } },
  { out: 'taming_charm', n: 2, cost: { slime_core: 2, moonleaf: 1, spirit_moss: 1 } },
  { out: 'return_scroll', n: 2, cost: { spirit_essence: 1, wood: 1 } },
];
export const FORGE_TIER_COST = [
  { iron_ore: 4, wood: 2, gold: 60 },
  { iron_ore: 8, orc_tusk: 1, gold: 200 },
  { mithril_ore: 5, iron_ore: 4, spirit_essence: 1, gold: 600 },
  { adamantite: 5, mithril_ore: 3, golem_heart: 1, gold: 1500 },
  { dragon_scale: 3, adamantite: 4, magma_core: 2, gold: 4000 },
];
export const ARMOR_EXTRA = { head: { wolf_pelt: 1 }, chest: { wolf_pelt: 2 }, hands: { wolf_pelt: 1 }, feet: { wolf_pelt: 1 }, acc: { spirit_essence: 1 } };
export function refineCost(g) { const p = g.plus; return { gold: Math.round(80 * (p + 1) * (g.tier + 1) * Math.pow(1.6, g.evo)), [g.tier >= 2 ? 'mithril_ore' : 'iron_ore']: 2 + p }; }
export function refineChance(g, bonus = 0) { return Math.min(1, Math.max(0.35, 1 - Math.max(0, g.plus - 3) * 0.09 + bonus)); }

// Regional merchant stock
export const SHOPS = {
  aurelia: { name: 'Aurelia Grand Market', markup: 1, stock: ['potion_hp', 'potion_mp', 'hi_potion', 'taming_charm', 'return_scroll', 'wood', 'stone', 'iron_ore', 'moonleaf'], gearTier: 1 },
  sylvanor: { name: 'Elven Spirit Emporium', markup: 1.1, stock: ['moonleaf', 'spirit_moss', 'frostcap', 'spirit_essence', 'mithril_ore', 'hi_potion', 'swiftness', 'potion_mp'], gearTier: 2 },
  valkorath: { name: 'Valkorath Iron Bazaar', markup: 0.95, stock: ['iron_ore', 'mithril_ore', 'adamantite', 'stone', 'fireblossom', 'magma_core', 'elixir_might', 'iron_skin'], gearTier: 3 },
  netheris: { name: 'Black Market of Netheris', markup: 1.35, stock: ['abyss_shard', 'demon_horn', 'bloodroot', 'elixir', 'phoenix', 'dragon_scale'], gearTier: 4 },
  frontier: { name: 'Royal Trading Post', markup: 0.9, stock: ['potion_hp', 'potion_mp', 'wood', 'stone', 'iron_ore', 'taming_charm', 'moonleaf', 'frostcap'], gearTier: 1 },
  village: { name: 'Village Peddler', markup: 1.05, stock: ['potion_hp', 'potion_mp', 'moonleaf', 'frostcap', 'wood', 'taming_charm', 'return_scroll'], gearTier: 0 },
};
