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
export function evoReqs(arch) {
  return [null,
    { t: 'all', of: [{ t: 'lv', v: 50 }, { t: 'combo', arch, n: 600 }, { t: 'dcount', n: 2 }] },
    { t: 'all', of: [{ t: 'lv', v: 150 }, { t: 'wboss', n: 1 }, { t: 'art', n: 5 }, { t: 'combo', arch, n: 2000 }] },
    { t: 'all', of: [{ t: 'lv', v: 350 }, { t: 'wboss', n: 3 }, { t: 'dcount', n: 10 }, { t: 'art', n: 15 }] },
    { t: 'all', of: [{ t: 'lv', v: 650 }, { t: 'boss', id: 'wb_demonlord' }, { t: 'art', n: 25 }, { t: 'combo', arch, n: 20000 }] },
    { t: 'all', of: [{ t: 'lv', v: 1000 }, { t: 'boss', id: 'fate_dragonlord' }, { t: 'art', n: 30 }, { t: 'combo', arch, n: 100000 }] }];
}
