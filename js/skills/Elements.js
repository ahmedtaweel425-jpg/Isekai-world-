// 16 Elements x 12 Delivery Forms x 8 Modifiers = 1,536 combinatorial skills.

// style drives the procedural shader pattern + particle behaviour:
// flame, crystal, electric, swirl(void), warp(gravity), rift(spatial), clock(time), radiant(holy),
// liquid(blood), smoke(shadow), gust(wind), rock(earth), plasma, spirit(soul), glitch(chaos), leaf(nature)
export const ELEMENTS = {
  fire:      { name: 'Fire',      word: 'Inferno',   color: 0xff5a1a, color2: 0xffd040, style: 0,  status: 'burn',      particle: { shape: 0, gravity: -4, up: 2 }, glyph: '火', desc: 'Sets foes ablaze (burn damage over time).' },
  ice:       { name: 'Ice',       word: 'Glacial',   color: 0x7ad8ff, color2: 0xffffff, style: 1,  status: 'chill',     particle: { shape: 3, gravity: 6, up: 0 },  glyph: '氷', desc: 'Chills and slows; stacks into a full freeze.' },
  lightning: { name: 'Lightning', word: 'Thunder',   color: 0xffe94a, color2: 0x9ad0ff, style: 2,  status: 'shock',     particle: { shape: 1, gravity: 0, up: 0 },  glyph: '雷', desc: 'Shocks targets with bonus damage and brief stuns.' },
  void:      { name: 'Void',      word: 'Abyssal',   color: 0x8a2aff, color2: 0x1a0030, style: 3,  status: 'corrode',   particle: { shape: 2, gravity: -1, up: 0 }, glyph: '虚', desc: 'Corrodes defenses and erases buffs.' },
  gravity:   { name: 'Gravity',   word: 'Graviton',  color: 0x6a5aff, color2: 0xd0c0ff, style: 4,  status: 'crush',     particle: { shape: 2, gravity: 12, up: 0 }, glyph: '重', desc: 'Crushes and roots enemies under immense weight.' },
  spatial:   { name: 'Spatial',   word: 'Dimension', color: 0x40f0ff, color2: 0xff40e0, style: 5,  status: 'displace',  particle: { shape: 3, gravity: 0, up: 0 },  glyph: '空', desc: 'Tears space, displacing and disorienting foes.' },
  time:      { name: 'Time',      word: 'Chrono',    color: 0xffd890, color2: 0x80ffe0, style: 6,  status: 'timeslow',  particle: { shape: 2, gravity: 0, up: 0.5 }, glyph: '時', desc: 'Warps time, drastically slowing targets.' },
  holy:      { name: 'Holy',      word: 'Seraphic',  color: 0xfff2a0, color2: 0xffffff, style: 7,  status: 'smite',     particle: { shape: 1, gravity: -2, up: 1 }, glyph: '聖', desc: 'Smites evil and heals allies nearby.' },
  blood:     { name: 'Blood',     word: 'Sanguine',  color: 0xd0102a, color2: 0xff5070, style: 8,  status: 'bleed',     particle: { shape: 0, gravity: 9, up: 1 },  glyph: '血', desc: 'Causes heavy bleeding and feeds the caster.' },
  shadow:    { name: 'Shadow',    word: 'Umbral',    color: 0x5a2a8a, color2: 0x0a0010, style: 9,  status: 'fear',      particle: { shape: 4, gravity: -1.5, up: 0.5 }, glyph: '影', desc: 'Engulfs foes in darkness, causing fear.' },
  wind:      { name: 'Wind',      word: 'Tempest',   color: 0x9affc8, color2: 0xffffff, style: 10, status: 'knock',     particle: { shape: 0, gravity: 0, up: 0 },  glyph: '風', desc: 'Blows enemies away with violent gusts.' },
  earth:     { name: 'Earth',     word: 'Titan',     color: 0xc08a4a, color2: 0x6a4a2a, style: 11, status: 'stun',      particle: { shape: 3, gravity: 14, up: 4 }, glyph: '地', desc: 'Heavy impacts that stagger and stun.' },
  plasma:    { name: 'Plasma',    word: 'Nova',      color: 0xff40c0, color2: 0x60e0ff, style: 12, status: 'melt',      particle: { shape: 1, gravity: 0, up: 0 },  glyph: '光', desc: 'Superheated plasma melts armor over time.' },
  soul:      { name: 'Soul',      word: 'Spectral',  color: 0x60ffd8, color2: 0xa0a0ff, style: 13, status: 'drain',     particle: { shape: 0, gravity: -3, up: 1 }, glyph: '魂', desc: 'Rips at the soul, draining mana to the caster.' },
  chaos:     { name: 'Chaos',     word: 'Entropy',   color: 0xff2060, color2: 0x30ff60, style: 14, status: 'chaos',     particle: { shape: 3, gravity: 0, up: 0 },  glyph: '混', desc: 'Unpredictable: inflicts a random status each hit.' },
  nature:    { name: 'Nature',    word: 'Verdant',   color: 0x50e050, color2: 0xffa0d0, style: 15, status: 'poison',    particle: { shape: 3, gravity: 2, up: 1 },  glyph: '森', desc: 'Toxic thorns poison foes; regrowth heals allies.' },
};
export const ELEMENT_KEYS = Object.keys(ELEMENTS);

export const FORMS = {
  arc:         { name: 'Arc Slash',              word: 'Crescent',  dmg: 34, mana: 12, cd: 2.2, range: 18, anim: 'slash1', desc: 'A crescent wave of energy that travels forward, cleaving everything in its path.' },
  beam:        { name: 'Laser Beam',             word: 'Ray',       dmg: 12, mana: 20, cd: 5,   range: 32, anim: 'cast',   desc: 'A sustained beam that burns through enemies in a line (damage per tick).' },
  meteor:      { name: 'Meteor Strike',          word: 'Starfall',  dmg: 70, mana: 30, cd: 8,   range: 24, anim: 'castUp', desc: 'Calls a meteor from the heavens onto the target area. Massive impact.' },
  domain:      { name: 'Domain Expansion Field', word: 'Domain',    dmg: 9,  mana: 45, cd: 18,  range: 0,  anim: 'castUp', desc: 'Expands a sovereign domain. Enemies inside take constant damage & status.' },
  summon:      { name: 'Summon Entity',          word: 'Familiar',  dmg: 14, mana: 35, cd: 15,  range: 0,  anim: 'castUp', desc: 'Summons an elemental entity that hunts enemies alongside you.' },
  blink:       { name: 'Blink/Dash Strike',      word: 'Flash',     dmg: 40, mana: 14, cd: 3.5, range: 14, anim: 'dash',   desc: 'Teleport-dash forward, slicing every enemy along the way.' },
  orbit:       { name: 'Orbiting Blades',        word: 'Halo',      dmg: 10, mana: 25, cd: 12,  range: 0,  anim: 'castUp', desc: 'Elemental blades orbit you, shredding anything that comes close.' },
  barrage:     { name: 'Projectile Barrage',     word: 'Volley',    dmg: 14, mana: 18, cd: 4,   range: 30, anim: 'cast',   desc: 'Unleashes a rapid barrage of elemental bolts.' },
  barrier:     { name: 'Barrier/Wall',           word: 'Bulwark',   dmg: 8,  mana: 22, cd: 12,  range: 0,  anim: 'parry',  desc: 'Raises a wall that blocks projectiles, grants a shield and burns attackers.' },
  nova:        { name: 'Shockwave Nova',         word: 'Nova',      dmg: 38, mana: 20, cd: 6,   range: 11, anim: 'castUp', desc: 'An expanding shockwave that blasts enemies away from you.' },
  chain:       { name: 'Chain Arc',              word: 'Chain',     dmg: 26, mana: 16, cd: 3.5, range: 20, anim: 'cast',   desc: 'Energy leaps between up to 5 enemies.' },
  singularity: { name: 'Singularity Black Hole', word: 'Singularity', dmg: 8, mana: 40, cd: 16, range: 18, anim: 'castUp', desc: 'Creates a singularity that pulls enemies in, then implodes.' },
};
export const FORM_KEYS = Object.keys(FORMS);

export const MODIFIERS = {
  homing:    { name: 'Homing',        word: 'Seeking',    dmg: 1.0,  mana: 1.1,  cd: 1.0,  desc: 'Projectiles seek targets; aimed forms auto-target the nearest foe.' },
  multicast: { name: 'Multi-Cast',    word: 'Echoing',    dmg: 0.62, mana: 1.5,  cd: 1.15, desc: 'Casts 3 times in quick succession with a fanned spread.' },
  lifesteal: { name: 'Lifesteal',     word: 'Vampiric',   dmg: 0.95, mana: 1.1,  cd: 1.0,  desc: 'Heals you for 25% of damage dealt.' },
  timeslow:  { name: 'Time-Slow',     word: 'Lingering',  dmg: 0.9,  mana: 1.15, cd: 1.0,  desc: 'Hits slow enemy time flow by 60% for 3s.' },
  shatter:   { name: 'Armor-Shatter', word: 'Sundering',  dmg: 1.0,  mana: 1.1,  cd: 1.05, desc: 'Shatters armor: targets take +40% damage for 5s.' },
  split:     { name: 'Split-on-Hit',  word: 'Fractal',    dmg: 0.85, mana: 1.15, cd: 1.0,  desc: 'On hit, splinters into 3 seeking shards.' },
  piercing:  { name: 'Piercing',      word: 'Piercing',   dmg: 1.1,  mana: 1.05, cd: 1.0,  desc: 'Passes through all enemies and ignores 30% defense.' },
  colossal:  { name: 'Colossal Scale', word: 'Colossal',  dmg: 1.6,  mana: 1.6,  cd: 1.5,  desc: 'Everything is 2.2x larger and hits 60% harder.' },
};
export const MOD_KEYS = Object.keys(MODIFIERS);

export const STATUS = {
  burn:     { name: 'Burn',      color: '#ff7a3a', dot: 0.035, dur: 4 },
  chill:    { name: 'Chill',     color: '#8adfff', slow: 0.35, dur: 3 },
  freeze:   { name: 'Frozen',    color: '#d0f4ff', stun: true, dur: 1.6 },
  shock:    { name: 'Shock',     color: '#ffe94a', dur: 2, amp: 0.15 },
  corrode:  { name: 'Corrode',   color: '#a060ff', vuln: 0.25, dot: 0.015, dur: 5 },
  crush:    { name: 'Crushed',   color: '#8a7aff', slow: 0.6, dur: 2.5 },
  displace: { name: 'Displaced', color: '#40f0ff', slow: 0.3, dur: 2 },
  timeslow: { name: 'Time-Slow', color: '#ffd890', slow: 0.6, timeSlow: true, dur: 3 },
  smite:    { name: 'Smite',     color: '#fff2a0', vuln: 0.15, dur: 3 },
  bleed:    { name: 'Bleed',     color: '#ff3050', dot: 0.045, dur: 4 },
  fear:     { name: 'Fear',      color: '#9a6acd', fear: true, dur: 2 },
  knock:    { name: 'Airborne',  color: '#9affc8', dur: 0.6 },
  stun:     { name: 'Stun',      color: '#e0b070', stun: true, dur: 1.1 },
  melt:     { name: 'Melt',      color: '#ff60d0', vuln: 0.2, dot: 0.025, dur: 4 },
  drain:    { name: 'Soul Drain', color: '#60ffd8', dot: 0.02, dur: 4 },
  chaos:    { name: 'Chaos',     color: '#ff2060', dur: 0 },
  poison:   { name: 'Poison',    color: '#70ff50', dot: 0.03, dur: 6 },
  vulnerable: { name: 'Shattered', color: '#ffb0b0', vuln: 0.4, dur: 5 },
  slowed:   { name: 'Slowed',    color: '#ffd890', slow: 0.6, timeSlow: true, dur: 3 },
};
