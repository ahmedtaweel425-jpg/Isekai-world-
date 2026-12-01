// ================================================================================================
// Expansion Update 8 · 6-tier class evolutions, Lv 1 → Lv 1000 (data only).
// Tiers 1–3 keep the original names; tiers 4–6 are new. Each tier needs its level AND a trial.
// ================================================================================================
export const TIER_LV = [1, 50, 150, 350, 650, 1000];
export const TIER_LABEL = ['Base Class', 'Awakened', 'Master', 'Grandmaster', 'Mythic Sovereign', 'Transcendent God-Tier'];
export const TIER_MUL = [1, 1.1, 1.25, 1.5, 2, 3];
export const TIER_NAMES = {
  swordsman: ['Swordsman', 'Sword Saint', 'Asura Sovereign', 'Blade Emperor', 'Mythic Sword Sovereign', 'Transcendent Sword God'],
  paladin: ['Guardian', 'Aegis Paladin', 'Bastion Titan', 'Bastion Overlord', 'Mythic Aegis Sovereign', 'Transcendent Shield God'],
  mage: ['Mage', 'Archmage', 'Arcane Sovereign', 'Grand Magus of Ages', 'Mythic Spell Sovereign', 'Transcendent God of Magic'],
  assassin: ['Assassin', 'Shadow Blade', 'Phantom Lord', 'Night Emperor', 'Mythic Shadow Sovereign', 'Transcendent God of Shadows'],
  archer: ['Archer', 'Magic Gunner', 'Starfall Marksman', 'Heavenpiercer', 'Mythic Star Sovereign', 'Transcendent God of the Hunt'],
  cleric: ['Cleric', 'High Priest', 'Saint of Dawn', 'Pontiff of Light', 'Mythic Dawn Sovereign', 'Transcendent God of Mercy'],
  necromancer: ['Summoner', 'Necromancer', 'Lich Emperor', 'Lord of the Endless Host', 'Mythic Soul Sovereign', 'Transcendent God of Death'],
  artificer: ['Artificer', 'Magitech Engineer', 'Grand Alchemist', 'Architect of Wonders', 'Mythic Forge Sovereign', 'Transcendent God of Creation'],
  ronin: ['Ronin', 'Blade Master', 'Kensei of Storms', 'Sword Hermit', 'Mythic Storm Sovereign', 'Transcendent God of the Edge'],
  dragoon: ['Dragoon', 'Dragon Knight', 'Sky Tyrant', 'Wyrm Emperor', 'Mythic Dragon Sovereign', 'Transcendent Dragon God'],
};
// signature ultimate skills granted at tier 5 (Mythic) and tier 6 (Transcendent)
export const SIG = {
  swordsman: ['u_tempest_emperor', 'u_world_end'], paladin: ['u_titan_fist', 'u_sunfall'], mage: ['u_infinite_void', 'u_supernova'],
  assassin: ['u_tsukuyomi', 'u_kamui'], archer: ['u_light_speed', 'u_mjolnir'], cleric: ['u_time_reversal', 'u_heavenly_judgement'],
  necromancer: ['u_malevolent_shrine', 'u_void_devourer'], artificer: ['u_gravity_collapse', 'u_chaos_genesis'],
  ronin: ['u_thousand_cuts', 'u_dimensional_rend'], dragoon: ['u_dragon_dive', 'u_ragnarok'],
};
export const PASSIVE_TEXT = [
  'Starting kit.',
  'Awakened Instinct: +8% critical chance.',
  'Elemental Mastery: +15% damage with your class element and 10% faster cooldowns.',
  'Battle Trance (+8% lifesteal) and Unbroken Will (−15% damage taken); your aura grows stronger.',
  'Sovereign Resonance: every 12th hit releases a free elemental nova (3× ATK).',
  'Godhood: +25% damage, 2% HP regeneration per second, and Transcendence (survive a lethal blow once every 90 s); a permanent divine aura.',
];
// Task 6 · per-class trials. Every 'c…' condition is tracked for THIS class only (hits while holding the
// class's weapon family, bosses defeated and dungeons cleared while playing it), so switching classes never
// carries tiers or trial progress across. Artifacts (unique, shared collection) and the Tier-6 story
// trial stay shared. Boss ranks: Ferocious < Predator < Tyrant < Cataclysm < Sovereign < Eternal.
export function evoReqs(c) {
  const all = (...of) => ({ t: 'all', of });
  return [null,
    all({ t: 'lv', v: 50 }, { t: 'chits', c, n: 1000 }, { t: 'cboss', c, rank: 'predator', n: 3 }, { t: 'cdungeon', c, lv: 15, n: 1 }, { t: 'art', n: 4 }),
    all({ t: 'lv', v: 150 }, { t: 'chits', c, n: 3000 }, { t: 'cboss', c, rank: 'tyrant', n: 3 }, { t: 'cdungeon', c, lv: 60, n: 1 }, { t: 'art', n: 10 }, { t: 'artr', rank: 'S', n: 1 }),
    all({ t: 'lv', v: 350 }, { t: 'chits', c, n: 6000 }, { t: 'cboss', c, rank: 'cataclysm', n: 2 }, { t: 'cdungeon', c, lv: 250, n: 1 }, { t: 'art', n: 18 }, { t: 'artr', rank: 'A', n: 3 }),
    all({ t: 'lv', v: 650 }, { t: 'chits', c, n: 12000 }, { t: 'cbossid', c, id: 'wb_demonlord' }, { t: 'cboss', c, rank: 'sovereign', n: 2 }, { t: 'cdungeon', c, lv: 480, n: 1 }, { t: 'art', n: 26 }, { t: 'artr', rank: 'SS', n: 2 }),
    all({ t: 'lv', v: 1000 }, { t: 'chits', c, n: 25000 }, { t: 'boss', id: 'fate_dragonlord' }, { t: 'cboss', c, rank: 'eternal', n: 1 }, { t: 'cdungeon', c, lv: 999, n: 1 }, { t: 'art', n: 34 }, { t: 'artr', rank: 'SSS', n: 2 }),
  ];
}
