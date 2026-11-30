// Static definitions for races, classes and cosmetic options used by the creator and the rig builder.

export const RACES = {
  human: {
    name: 'Human', desc: 'Adaptable otherworlders. Balanced stats and faster skill mastery (+15% XP).',
    skins: ['#f6dcc6', '#f2d2b6', '#e0b18f', '#c58c66', '#8d5a3e', '#5c3a28'],
    ears: 'human', tail: null, defaults: {}, stats: { hp: 0, mp: 0, atk: 0, spd: 0, xp: 0.15 }, affinity: null,
  },
  highelf: {
    name: 'High Elf', desc: 'Ancient forest nobility. Huge mana pool, Nature & Wind affinity.',
    skins: ['#fbeee4', '#f4e0d2', '#e8d6c8', '#d8e6d0', '#cfc6e6'],
    ears: 'elf', tail: null, defaults: { hairColor: '#f0e6b8' }, stats: { hp: -10, mp: 40, atk: 0, spd: 0.05 }, affinity: ['nature', 'wind'],
  },
  demonkin: {
    name: 'Demonkin', desc: 'Children of the Abyss. Brutal strength, Chaos & Blood affinity.',
    skins: ['#d8c8d8', '#b89cb8', '#a85a6a', '#7a3048', '#5a4a6a', '#3a2e44'],
    ears: 'pointed', tail: 'demon', defaults: { horns: 'demon' }, stats: { hp: 10, mp: 10, atk: 0.15, spd: 0 }, affinity: ['chaos', 'blood'],
  },
  dragonborn: {
    name: 'Dragonborn', desc: 'Scaled descendants of dragons. Massive HP, Fire & Earth affinity.',
    skins: ['#e8d0b0', '#c8a878', '#8aa070', '#6a8ab0', '#b0504a', '#3a5048'],
    ears: 'fin', tail: 'dragon', defaults: { horns: 'dragon' }, stats: { hp: 40, mp: -10, atk: 0.08, spd: -0.03 }, affinity: ['fire', 'earth'],
  },
  beastkin: {
    name: 'Beastkin', desc: 'Wild hunters with keen senses. Fastest movement, Lightning affinity.',
    skins: ['#f6dcc6', '#e8c8a8', '#d8a880', '#b08060', '#8a6048'],
    ears: 'beast', tail: 'beast', defaults: {}, stats: { hp: 10, mp: -5, atk: 0.05, spd: 0.15 }, affinity: ['lightning', 'wind'],
  },
  dwarf: {
    name: 'Dwarf', desc: 'Stout mountain-folk of Valkorath. Iron constitution, Earth & Fire affinity, master smiths.',
    skins: ['#f0c8a8', '#e0b090', '#c89070', '#a87050', '#8a5a40'],
    ears: 'human', tail: null, defaults: { hairColor: '#a8642a' }, stats: { hp: 35, mp: -5, atk: 0.1, spd: -0.06 }, affinity: ['earth', 'fire'], scale: 0.84, bulk: 1.35, beard: true,
  },
  fallenangel: {
    name: 'Fallen Angel', desc: 'Exiled from heaven. Holy & Shadow dual affinity, innate flight wings.',
    skins: ['#fdf4ee', '#f0e4e0', '#d8d0e0', '#b8b0c8', '#8a8098'],
    ears: 'human', tail: null, defaults: { wings: 'fallen', halo: true }, stats: { hp: 0, mp: 25, atk: 0.06, spd: 0.03 }, affinity: ['holy', 'shadow'],
  },
};

export const HAIR_STYLES = {
  spiky: 'Spiky Hero', long: 'Long Flowing', ponytail: 'High Ponytail', twintails: 'Twin Tails', bob: 'Bob Cut',
  mohawk: 'Mohawk', wild: 'Wild Mane', short: 'Short Neat', braid: 'Long Braid', hime: 'Hime Cut', bald: 'Shaved',
};
export const HAIR_COLORS = ['#1a1a2a', '#2b2b44', '#5a3a2a', '#a8642a', '#f0e6b8', '#ffffff', '#c8c8d8', '#d8304a', '#ff70b0', '#7a50e0', '#3080ff', '#30d0a0', '#60e040', '#ff9a30'];
export const EYE_COLORS = ['#38c8ff', '#ff3048', '#ffd040', '#50ff90', '#c070ff', '#ff70c0', '#ffffff', '#ff8020', '#20f0e0', '#a0a0ff'];
export const HORNS = { none: 'None', demon: 'Demon', ram: 'Ram', dragon: 'Dragon', unicorn: 'Unicorn', oni: 'Oni' };
export const WINGS = { none: 'None', angel: 'Angel', fallen: 'Fallen', demon: 'Demon', dragon: 'Dragon', fairy: 'Fairy' };
export const SCARS = { none: 'None', eye: 'Eye Slash', cheek: 'Cheek', cross: 'Cross' };
export const ARMORS = {
  casual: 'Traveler', leather: 'Ranger Leather', knight: 'Knight Plate', samurai: 'Samurai O-Yoroi',
  darklord: 'Dark Lord', holy: 'Holy Paladin', robe: 'Archmage Robe', ninja: 'Shinobi Garb',
};
export const CAPES = { none: 'None', short: 'Short', long: 'Royal Long', tattered: 'Tattered', mantle: 'Fur Mantle' };
export const ARMOR_COLORS = ['#3c4a8a', '#2a2a34', '#8a1c3c', '#e8e4f0', '#3a6a4a', '#5a3a8a', '#c08030', '#1a3a5a', '#6a2a1a', '#a0a8b8'];
export const CAPE_COLORS = ['#8a1c3c', '#1a1a2a', '#e8e4f0', '#2a4ab0', '#6a2aa0', '#c08030', '#1a6a4a', '#d84a8a'];

export const CLASSES = {
  swordsman: {
    name: 'Spellblade', weapon: 'sword', desc: 'Balanced sword-and-sorcery fighter. Fire & Wind starter arts.',
    stats: { hp: 120, mp: 80, atk: 14, spd: 1 }, element: 'fire',
    skills: ['fire:arc:multicast', 'wind:blink:piercing', 'fire:nova:shatter', 'lightning:chain:homing', 'wind:barrage:split', 'fire:meteor:colossal'],
    ultimate: 'u_sunfall',
  },
  mage: {
    name: 'Archmage', weapon: 'staff', desc: 'Glass cannon spellcaster. Ice, Lightning & Gravity mastery.',
    stats: { hp: 85, mp: 150, atk: 10, spd: 0.97 }, element: 'ice',
    skills: ['ice:beam:timeslow', 'lightning:chain:multicast', 'gravity:singularity:colossal', 'ice:barrage:homing', 'fire:meteor:split', 'spatial:blink:homing'],
    ultimate: 'u_absolute_zero',
  },
  paladin: {
    name: 'Holy Paladin', weapon: 'greatsword', desc: 'Armored crusader. Holy & Earth, barriers and smiting.',
    stats: { hp: 170, mp: 70, atk: 16, spd: 0.92 }, element: 'holy',
    skills: ['holy:arc:colossal', 'holy:barrier:lifesteal', 'earth:nova:shatter', 'holy:domain:lifesteal', 'earth:meteor:colossal', 'holy:beam:piercing'],
    ultimate: 'u_heavenly_judgement',
  },
  assassin: {
    name: 'Shadow Assassin', weapon: 'daggers', desc: 'Lightning-fast killer. Shadow & Blood, blinks and bleeds.',
    stats: { hp: 100, mp: 90, atk: 15, spd: 1.12 }, element: 'shadow',
    skills: ['shadow:blink:multicast', 'blood:orbit:lifesteal', 'shadow:barrage:homing', 'blood:arc:split', 'shadow:summon:multicast', 'void:chain:shatter'],
    ultimate: 'u_shadow_monarch',
  },
  ronin: {
    name: 'Ronin', weapon: 'katana', desc: 'Wandering blade master. Wind, Lightning & Time iaijutsu.',
    stats: { hp: 115, mp: 85, atk: 17, spd: 1.05 }, element: 'lightning',
    skills: ['wind:arc:piercing', 'lightning:blink:multicast', 'time:nova:timeslow', 'wind:orbit:split', 'lightning:beam:shatter', 'time:arc:multicast'],
    ultimate: 'u_thousand_cuts',
  },
  dragoon: {
    name: 'Dragoon', weapon: 'spear', desc: 'Sky-piercing lancer. Plasma, Fire & Gravity dive attacks.',
    stats: { hp: 140, mp: 75, atk: 15, spd: 1.0 }, element: 'plasma',
    skills: ['plasma:blink:colossal', 'plasma:beam:piercing', 'gravity:meteor:shatter', 'fire:chain:split', 'plasma:nova:multicast', 'wind:barrier:homing'],
    ultimate: 'u_dragon_dive',
  },
  necromancer: {
    name: 'Soul Reaper', weapon: 'scythe', desc: 'Commander of souls. Soul, Void & Nature summons and drains.',
    stats: { hp: 105, mp: 130, atk: 12, spd: 0.98 }, element: 'soul',
    skills: ['soul:summon:multicast', 'void:singularity:lifesteal', 'soul:orbit:homing', 'nature:domain:lifesteal', 'soul:chain:lifesteal', 'void:arc:shatter'],
    ultimate: 'u_void_devourer',
  },
};

export const RANDOM_NAMES = ['Kaito', 'Rimuru', 'Aria', 'Sora', 'Lilith', 'Ren', 'Yuki', 'Akira', 'Elara', 'Zephyr', 'Kiyo', 'Seraphine', 'Ryuu', 'Mira', 'Kael', 'Noir', 'Hikari', 'Azura'];
