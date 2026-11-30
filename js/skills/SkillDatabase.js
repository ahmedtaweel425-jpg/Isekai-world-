import { ELEMENTS, ELEMENT_KEYS, FORMS, FORM_KEYS, MODIFIERS, MOD_KEYS } from './Elements.js';
import { hashString } from '../core/utils.js';

export const RARITY = {
  common: { name: 'Common', color: '#c8c8d8', level: 1 },
  rare: { name: 'Rare', color: '#4db8ff', level: 4 },
  epic: { name: 'Epic', color: '#c070ff', level: 9 },
  legendary: { name: 'Legendary', color: '#ffb340', level: 16 },
  unique: { name: 'Unique', color: '#ff5a8a', level: 1 },
};

export const SKILLS = [];
export const SKILL_MAP = new Map();

// ---------------------------------------------------------------- 1,536 combinatorial skills
const FORM_TIER = { arc: 0, beam: 1, meteor: 2, domain: 3, summon: 2, blink: 0, orbit: 1, barrage: 0, barrier: 1, nova: 1, chain: 0, singularity: 3 };
const MOD_TIER = { homing: 0, multicast: 1, lifesteal: 1, timeslow: 1, shatter: 0, split: 1, piercing: 0, colossal: 2 };
const ELEM_TIER = { fire: 0, ice: 0, lightning: 0, wind: 0, earth: 0, nature: 0, holy: 1, shadow: 1, blood: 1, plasma: 1, soul: 1, gravity: 2, spatial: 2, time: 2, void: 2, chaos: 2 };

for (const e of ELEMENT_KEYS) {
  for (const f of FORM_KEYS) {
    for (const m of MOD_KEYS) {
      const E = ELEMENTS[e], F = FORMS[f], M = MODIFIERS[m];
      const id = `${e}:${f}:${m}`;
      const h = hashString(id);
      const tierScore = FORM_TIER[f] + MOD_TIER[m] + ELEM_TIER[e] + (h % 3 === 0 ? 1 : 0);
      const rarity = tierScore >= 6 ? 'legendary' : tierScore >= 4 ? 'epic' : tierScore >= 2 ? 'rare' : 'common';
      const rmul = { common: 1, rare: 1.08, epic: 1.18, legendary: 1.3 }[rarity];
      const variance = 0.92 + (h % 17) / 100;
      const skill = {
        id, name: `${M.word} ${E.word} ${F.word}`, element: e, form: f, mods: [m],
        dmg: Math.round(F.dmg * M.dmg * rmul * variance),
        mana: Math.round(F.mana * M.mana),
        cd: Math.round(F.cd * M.cd * 10) / 10,
        range: F.range ? Math.round(F.range * (m === 'colossal' ? 1.4 : 1)) : 0,
        rarity, level: RARITY[rarity].level + (h % 3), unique: false, anim: F.anim,
        desc: `${F.desc} ${E.desc} ${M.desc}`,
        stages: [{ form: f, element: e, mods: [m] }],
      };
      SKILLS.push(skill); SKILL_MAP.set(id, skill);
    }
  }
}

// ---------------------------------------------------------------- 50+ Unique Isekai Skills
// [id, name, element, title, description, stages[[form, element, mods[], delay, extra]]]
const U = [
  ['u_absolute_zero', 'Absolute Zero', 'ice', 'Frozen Sovereign', 'Drops the world to absolute zero: a colossal frost domain that slows time, then detonates into a freezing nova.',
    [['domain', 'ice', ['colossal', 'timeslow'], 0], ['nova', 'ice', ['colossal'], 0.7, { status: 'freeze', dmg: 2 }]]],
  ['u_void_devourer', 'Void Devourer', 'void', 'Eater of Worlds', 'Opens a colossal maw of nothingness that devours all nearby, feeding its master.',
    [['singularity', 'void', ['colossal', 'lifesteal'], 0, { dmg: 1.6 }], ['chain', 'void', ['shatter'], 1.5, { count: 2 }]]],
  ['u_shadow_monarch', "Shadow Monarch's Legion", 'shadow', 'Arise', '"Arise." Summons a legion of eight shadow soldiers that fight in your name.',
    [['summon', 'shadow', ['colossal'], 0, { count: 8, scale: 0.55 }], ['nova', 'shadow', ['shatter'], 0.2]]],
  ['u_heavenly_judgement', 'Heavenly Judgement', 'holy', 'Divine Verdict', 'Heaven passes judgement: a holy domain heals allies while ten pillars of light rain upon the guilty.',
    [['domain', 'holy', ['lifesteal'], 0], ['meteor', 'holy', ['homing'], 0.3, { count: 10, scale: 0.7, spread: 9 }]]],
  ['u_chrono_stasis', 'Chrono Stasis', 'time', 'The World Stops', 'Stops the flow of time itself. All enemies in a vast radius are frozen in stasis.',
    [['domain', 'time', ['colossal', 'timeslow'], 0, { status: 'freeze' }], ['nova', 'time', ['colossal'], 0.1, { status: 'freeze', dmg: 0.6 }]]],
  ['u_dimensional_rend', 'Dimensional Rend', 'spatial', 'Space Severed', 'Cuts through the fabric of space, blinking through foes while dimensional crescents tear reality.',
    [['blink', 'spatial', ['colossal', 'piercing'], 0], ['arc', 'spatial', ['multicast', 'piercing'], 0.15, { count: 5 }]]],
  ['u_sunfall', 'Sunfall', 'fire', 'Fallen Star', 'Pulls a miniature sun from orbit and slams it into the earth.',
    [['meteor', 'fire', ['colossal'], 0, { dmg: 2.2, scale: 1.3 }], ['nova', 'fire', ['colossal'], 1.05]]],
  ['u_thousand_cuts', 'Thousand Cuts', 'wind', 'Iaido: Senjin', 'An instant draw that leaves a storm of ten crescent cuts in its wake.',
    [['blink', 'lightning', ['piercing'], 0], ['arc', 'wind', ['piercing'], 0.1, { count: 10, interval: 0.05 }]]],
  ['u_dragon_dive', 'Dragon Dive', 'plasma', 'Skyfall Lance', 'Leaps to the heavens and dives as a plasma comet.',
    [['blink', 'plasma', ['colossal', 'homing'], 0], ['meteor', 'plasma', ['colossal', 'homing'], 0.1, { scale: 0.8 }], ['nova', 'plasma', [], 0.95]]],
  ['u_crimson_requiem', 'Crimson Moon Requiem', 'blood', 'Blood Moon', 'Summons a ring of blood moons that orbit and drain all who approach.',
    [['orbit', 'blood', ['colossal', 'lifesteal'], 0, { count: 8 }], ['barrage', 'blood', ['homing', 'lifesteal'], 0.3]]],
  ['u_ragnarok', 'Ragnarok Thunder', 'lightning', 'Twilight of Gods', 'Calls the end-times storm: six thunderbolts crash down and chain between enemies.',
    [['meteor', 'lightning', ['homing'], 0, { count: 6, scale: 0.6, spread: 10 }], ['chain', 'lightning', ['multicast'], 0.9]]],
  ['u_gaia_wrath', "Gaia's Wrath", 'earth', 'Tectonic Fury', 'The earth rises in fury, shattering the ground in a colossal quake.',
    [['nova', 'earth', ['colossal', 'shatter'], 0, { dmg: 1.5 }], ['meteor', 'earth', ['shatter'], 0.4, { count: 5, spread: 8, scale: 0.7 }]]],
  ['u_starlight_cascade', 'Starlight Cascade', 'plasma', 'Celestial Rain', 'A cascading rain of plasma stars over a wide area.',
    [['barrage', 'plasma', ['homing', 'multicast'], 0, { count: 5 }], ['meteor', 'plasma', [], 0.5, { count: 4, spread: 7, scale: 0.6 }]]],
  ['u_soul_harvest', 'Soul Harvest', 'soul', 'Reaper\'s Due', 'Rips the souls from all nearby enemies, restoring your mana and health.',
    [['nova', 'soul', ['colossal', 'lifesteal'], 0], ['chain', 'soul', ['lifesteal', 'multicast'], 0.3]]],
  ['u_world_tree', 'Yggdrasil Bloom', 'nature', 'World Tree', 'The World Tree blooms: a vast healing domain that poisons enemies with thorns.',
    [['domain', 'nature', ['colossal', 'lifesteal'], 0], ['summon', 'nature', [], 0.2, { count: 3 }]]],
  ['u_chaos_genesis', 'Chaos Genesis', 'chaos', 'Primordial Chaos', 'Unleashes primordial chaos: random elemental devastation in every direction.',
    [['nova', 'chaos', ['colossal'], 0], ['barrage', 'chaos', ['split', 'multicast'], 0.2], ['singularity', 'chaos', [], 0.6]]],
  ['u_gravity_collapse', 'Event Horizon', 'gravity', 'Collapse', 'Collapses gravity into a hyper-dense point, crushing everything into oblivion.',
    [['singularity', 'gravity', ['colossal', 'shatter'], 0, { dmg: 1.4 }]]],
  ['u_tempest_emperor', 'Tempest Emperor', 'wind', 'Storm Crown', 'Crowns you in a hurricane of orbiting wind blades that blasts enemies away.',
    [['orbit', 'wind', ['colossal', 'multicast'], 0], ['nova', 'wind', ['colossal'], 0.1]]],
  ['u_hellfire_legion', 'Hellfire Legion', 'fire', 'Inferno Gate', 'Opens the gate of hell, summoning infernal spirits under a burning domain.',
    [['summon', 'fire', [], 0, { count: 4 }], ['domain', 'fire', [], 0.2]]],
  ['u_eternal_blizzard', 'Eternal Blizzard', 'ice', 'Winter\'s Embrace', 'An endless blizzard of homing ice shards.',
    [['barrage', 'ice', ['homing', 'timeslow'], 0, { count: 4 }], ['domain', 'ice', ['timeslow'], 0.2]]],
  ['u_aegis', 'Aegis of the Saint', 'holy', 'Unbreakable', 'Four holy walls surround you as a fortress; you become nearly invincible.',
    [['barrier', 'holy', ['colossal', 'lifesteal'], 0, { count: 4, ring: true }]]],
  ['u_blood_sacrament', 'Blood Sacrament', 'blood', 'Hemomancy', 'Turns spilled blood into a vortex of crimson blades.',
    [['singularity', 'blood', ['lifesteal'], 0], ['arc', 'blood', ['multicast', 'lifesteal'], 0.3, { count: 5 }]]],
  ['u_phantom_parade', 'Phantom Parade', 'soul', 'Night of the Dead', 'A parade of spectral warriors marches out to fight.',
    [['summon', 'soul', ['homing'], 0, { count: 5, scale: 0.7 }]]],
  ['u_spatial_prison', 'Spatial Prison', 'spatial', 'Cube Lock', 'Locks enemies in folded space while dimensional rifts slice them.',
    [['domain', 'spatial', ['timeslow'], 0], ['chain', 'spatial', ['multicast', 'shatter'], 0.3]]],
  ['u_time_reversal', 'Time Reversal', 'time', 'Rewind', 'Rewinds your wounds while blades of frozen time orbit you.',
    [['orbit', 'time', ['lifesteal', 'timeslow'], 0, { count: 6 }], ['nova', 'time', ['timeslow'], 0.1, { heal: 0.35 }]]],
  ['u_omega_cannon', 'Omega Cannon', 'plasma', 'Annihilation Ray', 'Fires a colossal annihilation beam that pierces the horizon.',
    [['beam', 'plasma', ['colossal', 'piercing'], 0, { dmg: 1.8 }]]],
  ['u_abyssal_gate', 'Abyssal Gate', 'void', 'Gate of the Abyss', 'Opens three void rifts that pull and devour.',
    [['singularity', 'void', ['multicast'], 0, { count: 3, spread: 7 }]]],
  ['u_mjolnir', 'Mjolnir Verdict', 'lightning', 'Thunder God', 'A colossal hammer of lightning crashes down, chaining to everything nearby.',
    [['meteor', 'lightning', ['colossal'], 0, { dmg: 1.6 }], ['chain', 'lightning', ['multicast', 'shatter'], 0.85]]],
  ['u_titan_fist', 'Titan Fist', 'earth', 'Mountain Breaker', 'A colossal stone fist falls from the sky.',
    [['meteor', 'earth', ['colossal', 'shatter'], 0, { dmg: 2 }]]],
  ['u_eclipse', 'Total Eclipse', 'shadow', 'Moonless Night', 'Blots out the sun; a shadow domain terrifies all foes as shadow blades strike.',
    [['domain', 'shadow', ['colossal'], 0], ['barrage', 'shadow', ['homing', 'piercing'], 0.4, { count: 3 }]]],
  ['u_seraph_wings', 'Seraph Ascension', 'holy', 'Six Wings', 'Ascend as a seraph: holy blades orbit and lances of light strike enemies.',
    [['orbit', 'holy', ['multicast'], 0, { count: 6 }], ['beam', 'holy', ['multicast', 'homing'], 0.25]]],
  ['u_phoenix_rebirth', 'Phoenix Rebirth', 'fire', 'Undying Flame', 'Burst into phoenix flames, healing yourself as a firestorm expands.',
    [['nova', 'fire', ['colossal', 'lifesteal'], 0, { heal: 0.4 }], ['summon', 'fire', ['colossal'], 0.2]]],
  ['u_frost_dragon', 'Frost Wyrm Summon', 'ice', 'Wyrm of the North', 'Summons colossal frost wyrm spirits.',
    [['summon', 'ice', ['colossal'], 0, { count: 2 }], ['beam', 'ice', ['timeslow'], 0.3]]],
  ['u_storm_lord', 'Storm Lord', 'lightning', 'Living Tempest', 'Become the storm: lightning orbits you and chains to anything near.',
    [['orbit', 'lightning', ['split'], 0, { count: 6 }], ['chain', 'lightning', ['multicast'], 0.2]]],
  ['u_world_end', 'World\'s End', 'chaos', 'Finale', 'The forbidden finale: meteors of chaos rain everywhere.',
    [['meteor', 'chaos', ['colossal'], 0, { count: 8, spread: 14, scale: 0.6 }], ['nova', 'chaos', ['colossal'], 1.2]]],
  ['u_nine_tails', 'Nine-Tailed Foxfire', 'spirit', 'Kitsune', 'Nine homing foxfires dance toward enemies.',
    [['barrage', 'soul', ['homing', 'split'], 0, { count: 2 }], ['orbit', 'fire', [], 0, { count: 9 }]]],
  ['u_reaper_scythe', 'Grim Crescent', 'soul', 'Death\'s Edge', 'A colossal spectral scythe sweeps the battlefield.',
    [['arc', 'soul', ['colossal', 'piercing', 'lifesteal'], 0, { dmg: 2 }]]],
  ['u_verdant_prison', 'Verdant Prison', 'nature', 'Thorn Cage', 'Vines erupt and imprison foes in poisonous thorns.',
    [['nova', 'nature', ['timeslow'], 0], ['barrier', 'nature', ['multicast'], 0.1, { ring: true, count: 6 }]]],
  ['u_gravity_well', 'Gravity Throne', 'gravity', 'Sovereign Weight', 'A domain of crushing gravity roots every enemy in place.',
    [['domain', 'gravity', ['colossal', 'shatter'], 0], ['meteor', 'gravity', [], 0.5, { count: 3, spread: 6 }]]],
  ['u_light_speed', 'Light-Speed Strike', 'holy', 'Flash Step', 'Strikes five times at light speed between enemies.',
    [['blink', 'holy', ['homing', 'multicast'], 0, { count: 5 }]]],
  ['u_blood_moon_hunt', 'Blood Moon Hunt', 'blood', 'Night Hunter', 'Blinks through enemies leaving bleeding wounds.',
    [['blink', 'blood', ['homing', 'multicast', 'lifesteal'], 0, { count: 4 }]]],
  ['u_spirit_bomb', 'Genesis Orb', 'holy', 'Gathered Hope', 'Gathers energy into a colossal orb and hurls it.',
    [['meteor', 'plasma', ['colossal', 'homing'], 0, { dmg: 2.4, scale: 1.4 }]]],
  ['u_tsukuyomi', 'Moonlit Illusion', 'shadow', 'Eternal Night', 'Traps enemies in an illusion of endless moonlight blades.',
    [['domain', 'shadow', ['timeslow'], 0], ['orbit', 'shadow', ['multicast'], 0.1], ['arc', 'shadow', ['homing'], 0.4, { count: 6 }]]],
  ['u_meteor_swarm', 'Meteor Swarm', 'fire', 'Apocalypse', 'A swarm of twelve meteors carpet-bombs the area.',
    [['meteor', 'fire', ['split'], 0, { count: 12, spread: 13, scale: 0.65 }]]],
  ['u_glacier_cage', 'Glacier Cage', 'ice', 'Permafrost', 'Ice walls rise around you and freeze attackers solid.',
    [['barrier', 'ice', ['timeslow'], 0, { ring: true, count: 5 }], ['nova', 'ice', [], 0.2, { status: 'freeze' }]]],
  ['u_kamui', 'Dimension Swap', 'spatial', 'Kamui', 'Swaps your position across space and leaves a singularity behind.',
    [['singularity', 'spatial', [], 0], ['blink', 'spatial', ['colossal'], 0.1]]],
  ['u_infinite_void', 'Unlimited Void', 'void', 'Domain Expansion', 'Domain Expansion: an infinite void where enemies are overwhelmed and paralysed.',
    [['domain', 'void', ['colossal', 'timeslow'], 0, { status: 'stun', dmg: 1.4 }]]],
  ['u_malevolent_shrine', 'Malevolent Shrine', 'blood', 'Domain Expansion', 'Domain Expansion: a shrine of endless slashing cuts everything within.',
    [['domain', 'blood', ['colossal'], 0, { dmg: 1.3 }], ['arc', 'blood', ['piercing'], 0.2, { count: 12, interval: 0.12, random: true }]]],
  ['u_supernova', 'Supernova', 'plasma', 'Stellar Death', 'Explodes like a dying star.',
    [['nova', 'plasma', ['colossal'], 0, { dmg: 2.4 }], ['nova', 'fire', ['colossal'], 0.25]]],
  ['u_wild_hunt', 'Wild Hunt', 'nature', 'Beast King', 'Summons spirit beasts while poison thorns barrage enemies.',
    [['summon', 'nature', ['multicast'], 0, { count: 3 }], ['barrage', 'nature', ['homing'], 0.2]]],
  ['u_chrono_blades', 'Chrono Blade Storm', 'time', 'Clockwork Edge', 'Clockwork blades fire from every direction of time.',
    [['barrage', 'time', ['multicast', 'piercing'], 0, { count: 4 }], ['arc', 'time', ['timeslow'], 0.3]]],
  ['u_earthshatter', 'Earthshatter', 'earth', 'Fault Line', 'Smashes a chain of quakes in a line ahead.',
    [['nova', 'earth', ['shatter'], 0], ['meteor', 'earth', [], 0.2, { count: 4, line: true, spread: 5 }]]],
  ['u_chaos_dragon', 'Chaos Dragon Roar', 'chaos', 'Dragon of Ruin', 'Breathes a chaotic beam that shifts elements as it burns.',
    [['beam', 'chaos', ['colossal', 'split'], 0, { dmg: 1.5 }]]],
  ['u_soul_link', 'Soul Link', 'soul', 'Bond Eternal', 'Links the souls of all enemies, chaining pain between them.',
    [['chain', 'soul', ['multicast', 'shatter'], 0, { count: 3, jumps: 10 }]]],
  ['u_ascended_slash', 'Heaven-Splitting Slash', 'wind', 'Sky Cleaver', 'One colossal slash that splits the heavens.',
    [['arc', 'wind', ['colossal', 'piercing', 'shatter'], 0, { dmg: 2.6, scale: 1.4 }]]],
  ['u_demon_lord', 'Demon Lord\'s Decree', 'chaos', 'Overlord', 'The Demon Lord\'s authority: a chaos domain with orbiting doom blades.',
    [['domain', 'chaos', ['colossal'], 0], ['orbit', 'void', ['multicast'], 0.1], ['summon', 'shadow', [], 0.3, { count: 3 }]]],
];

for (const [id, name, element, title, desc, stages] of U) {
  const el = ELEMENTS[element] ? element : stages[0][1];
  const st = stages.map(([form, e, mods, delay, extra]) => ({ form, element: e, mods, delay: delay || 0, ...(extra || {}) }));
  const baseF = FORMS[st[0].form];
  const skill = {
    id, name, element: el, form: st[0].form, mods: [...new Set(st.flatMap((s) => s.mods))], title,
    dmg: Math.round(baseF.dmg * 1.9), mana: 60, cd: 30, range: baseF.range || 0,
    rarity: 'unique', level: 1, unique: true, anim: 'castUp', desc, stages: st,
  };
  SKILLS.push(skill); SKILL_MAP.set(id, skill);
}

export const UNIQUE_SKILLS = SKILLS.filter((s) => s.unique);
export const COMBO_COUNT = ELEMENT_KEYS.length * FORM_KEYS.length * MOD_KEYS.length;

// ---------------------------------------------------------------- Passives
export const PASSIVES = [];
export const PASSIVE_MAP = new Map();
const PW = { fire: "Pyromancer's Heart", ice: 'Frostborn Soul', lightning: 'Stormcaller', void: 'Abyss Walker', gravity: 'Graviton Core', spatial: 'Dimensional Sense',
  time: 'Chronomancer', holy: 'Blessing of Light', blood: 'Hemomancer', shadow: 'Child of Night', wind: 'Windrunner', earth: 'Earthen Will', plasma: 'Star Core',
  soul: 'Soul Eater', chaos: 'Chaos Heart', nature: 'Druidic Bond' };
for (const e of ELEMENT_KEYS) {
  const p = { id: 'p_' + e, name: PW[e], element: e, desc: `+30% ${ELEMENTS[e].name} damage and +25% ${ELEMENTS[e].name} status power.`, mods: { elem: { [e]: 0.3 }, statusPower: { [e]: 0.25 } } };
  PASSIVES.push(p);
}
const GEN = [
  ['p_iron', 'Iron Body', 'Max HP +35%.', { hpMul: 0.35 }],
  ['p_mana', 'Mana Spring', 'Max Mana +30%, mana regen +60%.', { mpMul: 0.3, regenMul: 0.6 }],
  ['p_swift', 'Swift Feet', 'Move speed +18%, dash cost -30%.', { spdMul: 0.18, dashCost: -0.3 }],
  ['p_vamp', 'Vampiric Instinct', 'All damage heals you for 6%.', { lifesteal: 0.06 }],
  ['p_crit', 'Critical Eye', 'Critical chance +18%.', { crit: 0.18 }],
  ['p_cdr', 'Arcane Acceleration', 'Skill cooldowns -20%.', { cdr: 0.2 }],
  ['p_berserk', 'Berserker Blood', 'Up to +60% damage as HP drops.', { berserk: 0.6 }],
  ['p_guard', 'Guardian Stance', 'Damage taken -20%.', { defMul: 0.2 }],
  ['p_stamina', 'Endless Stamina', 'Max Stamina +50%, regen +40%.', { stMul: 0.5, stRegen: 0.4 }],
  ['p_ult', 'Limit Breaker', 'Ultimate charges 50% faster.', { ultGain: 0.5 }],
  ['p_thrift', 'Mana Thrift', 'Skills cost 25% less mana.', { manaCost: -0.25 }],
  ['p_thorns', 'Thorned Aura', 'Reflect 30% of melee damage taken.', { thorns: 0.3 }],
  ['p_blade', 'Blade Master', 'Basic attacks deal +40% damage.', { melee: 0.4 }],
  ['p_parry', 'Perfect Guard', 'Parry window +60%, parries restore 15 mana.', { parryWin: 0.6, parryMana: 15 }],
  ['p_greed', 'Golden Touch', 'Gold drops +60%.', { gold: 0.6 }],
  ['p_scholar', 'Sage\'s Insight', 'XP gain +40%.', { xp: 0.4 }],
  ['p_regen', 'Troll Regeneration', 'Regenerate 1.5% HP per second.', { hpRegen: 0.015 }],
  ['p_echo', 'Spell Echo', '15% chance to cast a skill twice.', { echo: 0.15 }],
  ['p_status', 'Affliction Master', 'All status effects +40% stronger.', { statusAll: 0.4 }],
  ['p_giant', 'Giant Slayer', '+35% damage vs bosses.', { boss: 0.35 }],
  ['p_flow', 'Battle Flow', 'Hits restore 1 mana each.', { manaOnHit: 1 }],
  ['p_ghost', 'Ghost Step', 'Dash i-frames +80% and leaves a damaging trail.', { dashIframe: 0.8, dashTrail: true }],
  ['p_legion', 'Commander', 'Summons last 60% longer and deal +50% damage.', { summon: 0.5 }],
  ['p_overlord', 'Overlord Aura', 'Nearby enemies take +15% damage.', { aura: 0.15 }],
];
for (const [id, name, desc, mods] of GEN) PASSIVES.push({ id, name, desc, mods, element: null });
for (const p of PASSIVES) PASSIVE_MAP.set(p.id, p);

export function searchSkills({ text = '', element = null, form = null, mod = null, rarity = null, uniqueOnly = false, unlocked = null } = {}) {
  const q = text.trim().toLowerCase();
  return SKILLS.filter((s) => {
    if (uniqueOnly && !s.unique) return false;
    if (element && s.element !== element) return false;
    if (form && !s.stages.some((st) => st.form === form)) return false;
    if (mod && !s.mods.includes(mod)) return false;
    if (rarity && s.rarity !== rarity) return false;
    if (unlocked && !unlocked(s)) return false;
    if (q && !(s.name.toLowerCase().includes(q) || s.id.includes(q) || (s.title || '').toLowerCase().includes(q) || ELEMENTS[s.element].name.toLowerCase().includes(q) || FORMS[s.form].name.toLowerCase().includes(q))) return false;
    return true;
  });
}
