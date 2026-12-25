import * as THREE from 'three';
import { Entity } from '../world/Entity.js';
import { buildCharacter } from './CharacterBuilder.js';
import { buildSlime, buildWolf, buildGolem, buildDragon, buildGriffin } from '../world/MonsterModels.js';
import { SKILL_MAP } from '../skills/SkillDatabase.js';
import { ENEMY_TYPES } from '../world/Enemy.js';
import { bus } from '../core/EventBus.js';
import { angleDamp, rand, pick, clamp, TAU } from '../core/utils.js';

// ------------------------------------------------------------------------------------------------
// 9 recruitable companions
// ------------------------------------------------------------------------------------------------
export const COMPANIONS = {
  lyra: { name: 'Lyra Starwhisper', title: 'Elven Spirit Healer', cls: 'Healer', role: 'healer', element: 'nature', x: -560, z: -470,
    app: { race: 'highelf', hairStyle: 'long', hairColor: '#f0e6b8', eyeColor: '#50ff90', armor: 'robe', armorColor: '#2a6a4a', trimColor: '#e8c060', cape: 'long', capeColor: '#e8e4f0', weapon: 'staff', skinColor: '#fbeee4' },
    req: { gold: 0 }, skills: ['nature:barrier:lifesteal', 'holy:nova:lifesteal', 'nature:barrage:homing'], ult: 'u_world_tree',
    story: 'Last priestess of a fallen spirit grove, Lyra wanders Sylvanor searching for the seed of a new World-Tree. She can hear the voices of the forest… and they whispered your name.' },
  garrick: { name: 'Garrick Ironhold', title: 'Dwarven Ironwall', cls: 'Guardian', role: 'tank', element: 'earth', x: 600, z: -470,
    app: { race: 'dwarf', hairStyle: 'wild', hairColor: '#c05a20', eyeColor: '#ffd040', armor: 'knight', armorColor: '#6a6a74', trimColor: '#e8c060', cape: 'short', capeColor: '#8a1c3c', weapon: 'greatsword', skinColor: '#e0b090' },
    req: { rank: 2 }, skills: ['earth:barrier:shatter', 'earth:nova:colossal', 'earth:meteor:shatter'], ult: 'u_gaia_wrath',
    story: 'Exiled forge-master of Valkorath who refused to craft weapons for the Demon Lord. He swore an oath on his anvil to protect the weak — and he never breaks an oath.' },
  kira: { name: 'Kira Swiftclaw', title: 'Beastkin Stormblade', cls: 'Assassin', role: 'rogue', element: 'lightning', x: 310, z: -150,
    app: { race: 'beastkin', hairStyle: 'twintails', hairColor: '#f0f0f0', eyeColor: '#ffe94a', armor: 'ninja', armorColor: '#2a2a44', trimColor: '#ffe94a', cape: 'none', weapon: 'daggers', skinColor: '#e8c8a8' },
    req: { gold: 400 }, skills: ['lightning:blink:multicast', 'lightning:chain:homing', 'shadow:barrage:homing'], ult: 'u_storm_lord',
    story: 'A mercenary with a debt to every guild in Emberfall. Fast enough to outrun thunder, she\'ll follow anyone who pays her tab — and maybe stay for the adventure.' },
  seraphina: { name: 'Seraphina Vale', title: 'Fallen Angel Paladin', cls: 'Paladin', role: 'bruiser', element: 'holy', x: 0, z: 70,
    app: { race: 'fallenangel', hairStyle: 'hime', hairColor: '#ffffff', eyeColor: '#ffd040', armor: 'holy', armorColor: '#e8e4f0', trimColor: '#ffd36a', cape: 'long', capeColor: '#ffffff', weapon: 'sword', wings: 'angel', halo: true, skinColor: '#fdf4ee' },
    req: { rank: 3 }, skills: ['holy:arc:colossal', 'holy:domain:lifesteal', 'holy:meteor:homing'], ult: 'u_heavenly_judgement',
    story: 'Cast out of heaven for sparing a demon child, Seraphina became the Colosseum\'s undefeated champion. She fights to prove mercy is not weakness.' },
  ren: { name: 'Ren Kurogane', title: 'Wandering Ronin', cls: 'Swordmaster', role: 'bruiser', element: 'wind', x: -270, z: -130,
    app: { race: 'human', hairStyle: 'ponytail', hairColor: '#1a1a2a', eyeColor: '#9affc8', armor: 'samurai', armorColor: '#1a3a5a', trimColor: '#c0c8d8', cape: 'tattered', capeColor: '#2a2a3a', weapon: 'katana', scar: 'eye', skinColor: '#f2d2b6' },
    req: { gold: 0 }, skills: ['wind:arc:piercing', 'wind:blink:multicast', 'time:arc:multicast'], ult: 'u_thousand_cuts',
    story: 'Another otherworlder, summoned a decade before you. He lost his party to the Demon General and now seeks a hero worthy of finishing their journey.' },
  mordecai: { name: 'Mordecai Ashveil', title: 'Demonkin Necromancer', cls: 'Necromancer', role: 'mage', element: 'soul', x: 470, z: 450,
    app: { race: 'demonkin', hairStyle: 'long', hairColor: '#c8c8e0', eyeColor: '#60ffd8', horns: 'ram', armor: 'robe', armorColor: '#1a1a2a', trimColor: '#60ffd8', cape: 'tattered', capeColor: '#101018', weapon: 'scythe', skinColor: '#b89cb8' },
    req: { level: 15 }, skills: ['soul:summon:multicast', 'void:singularity:lifesteal', 'soul:chain:lifesteal'], ult: 'u_phantom_parade',
    story: 'A defector from the Demon Lord\'s inner court. Mordecai knows the secrets of Netheris — and the price of betrayal. He needs a sovereign strong enough to shelter him.' },
  ignis: { name: 'Ignis Draketh', title: 'Dragonborn Dragoon', cls: 'Dragoon', role: 'bruiser', element: 'fire', x: 640, z: -560,
    app: { race: 'dragonborn', hairStyle: 'spiky', hairColor: '#d8302a', eyeColor: '#ff8020', horns: 'dragon', armor: 'darklord', armorColor: '#5a1a1a', trimColor: '#ff8030', cape: 'short', capeColor: '#2a0a0a', weapon: 'spear', skinColor: '#b0504a' },
    req: { level: 20 }, skills: ['fire:blink:colossal', 'plasma:beam:piercing', 'fire:meteor:multicast'], ult: 'u_dragon_dive',
    story: 'Heir to a dragon bloodline thought extinct. Ignis hunts the Ancient Dragon Ignivar — the beast that may be his own grandfather.' },
  mira: { name: 'Mira Moonbloom', title: 'Chrono Alchemist & Bard', cls: 'Support', role: 'support', element: 'time', x: 22, z: 28,
    app: { race: 'human', hairStyle: 'bob', hairColor: '#ff70b0', eyeColor: '#c070ff', armor: 'casual', armorColor: '#5a3a8a', trimColor: '#ffd36a', cape: 'short', capeColor: '#3a8ad8', weapon: 'staff', skinColor: '#f6dcc6' },
    req: { gold: 200 }, skills: ['time:domain:timeslow', 'time:barrage:homing', 'spatial:barrier:homing'], ult: 'u_chrono_stasis',
    story: 'Aurelia\'s most famous market alchemist sings songs that bend time by half a heartbeat. Her potions are 30% more effective — when they don\'t explode.' },
  nyx: { name: 'Nyx the Slime Sage', title: 'Ancient Slime Scholar', cls: 'Arcanist', role: 'mage', element: 'ice', x: -640, z: -600, monster: 'slime',
    req: { item: 'taming_charm' }, skills: ['ice:beam:timeslow', 'ice:barrage:homing', 'gravity:singularity:shatter'], ult: 'u_absolute_zero',
    story: 'A 3,000-year-old slime who absorbed an entire elven library. Speaks in footnotes. Bribable with Taming Charms, which it eats.' },
};
export const COMPANION_KEYS = Object.keys(COMPANIONS);
export const BOND_TITLES = ['Stranger', 'Acquaintance', 'Ally', 'Comrade', 'Friend', 'Trusted', 'Close Friend', 'Sworn Sibling', 'Soulmate', 'Fated', 'Eternal Bond'];

export class Companion extends Entity {
  constructor(world, key, data) {
    const C = COMPANIONS[key];
    const lvl = Math.max(1, world.game.player.level);
    const bondMul = 1 + (data.bond || 0) * 0.06;
    const roleHp = { tank: 2.0, bruiser: 1.4, rogue: 1.0, mage: 0.85, healer: 0.9, support: 0.95 }[C.role];
    super(world, { team: 'player', kind: 'companion', name: C.name, hp: Math.round((180 + lvl * 22) * roleHp * bondMul), atk: (12 + lvl * 1.8) * bondMul, speed: 7.8, radius: 0.5 });
    this.key = key; this.C = C; this.data = data;
    this.def = C.role === 'tank' ? 40 + lvl : 10 + lvl * 0.6;
    this.rig = C.monster === 'slime' ? buildSlime(0x7ad8ff, 1.3, 0xc070ff) : buildCharacter({ ...C.app, outline: true, aura: C.element, seed: key });
    this.root.add(this.rig.root); this.height = this.rig.height || 1.8;
    world.scene.add(this.root);
    this.skills = C.skills.map((id) => SKILL_MAP.get(id)).filter(Boolean);
    this.skillCd = rand(2, 4); this.atkCd = 0; this.supportCd = 3; this.tauntCd = 2; this.ultCharge = 0;
    this.action = null; this.actionT = 0;
    this.downed = 0; this.slot = 0;
    this.bondAcc = 0;
  }
  skillPower(el) { return (this.atk / 14) * 0.85 * (el === this.C.element ? 1.15 : 1); }
  onDeath() {
    this.alive = true; this.hp = 1; this.downed = 20;
    this.status.clear();
    bus.emit('toast', { text: `💔 ${this.C.name} is down! (revives in 20s, or press E near them)` });
  }
  revive(frac = 0.4) { this.downed = 0; this.hp = this.maxHp * frac; this.invuln = 2; this.world.fx.pillar(this.pos, 0x7affc8, 1, 10, 0.6); }
  get isDown() { return this.downed > 0; }
  update(dt) {
    const w = this.world, pl = w.game.player;
    if (this.downed > 0) {
      this.downed -= dt; this.invuln = 0.5;
      this.rig.animate(dt, { dead: true, move: 0 });
      if (this.downed <= 0) { this.rig.body && (this.rig.body.rotation.x = 0); this.revive(); }
      return;
    }
    const tm = this.timeMul, edt = dt * tm;
    this.atkCd -= edt; this.skillCd -= edt; this.supportCd -= edt; this.tauntCd -= edt;
    const role = this.C.role;
    const enemy = w.nearestHostile(pl.pos, 'player', 30, null, -1);
    let move = 0, sp = 0;
    const goTo = (tx, tz, speed, stop = 1) => {
      const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
      if (d > stop) { sp = Math.min(speed, d * 3); this.pos.x += dx / d * sp * edt; this.pos.z += dz / d * sp * edt; move = clamp(sp / this.speed, 0, 1); this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 9, edt); }
      return d;
    };
    // bond grows with time adventuring together
    this.bondAcc += dt * (enemy ? 2 : 0.3);
    if (this.bondAcc > 60) { this.bondAcc = 0; w.game.party.addBond(this.key, 1); }
    // support / heal
    if ((role === 'healer' || role === 'support') && this.supportCd <= 0) {
      const allies = w.alliesOf('player').filter((a) => a.alive && !a.isDown && a.pos.distanceToSquared(this.pos) < 400);
      const hurt = allies.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (role === 'healer' && hurt && hurt.hp / hurt.maxHp < 0.75) {
        this.supportCd = 3.5;
        hurt.heal(hurt.maxHp * (0.2 + (this.data.bond || 0) * 0.01));
        w.fx.pillar(hurt.pos, 0x7aff9a, 1, 6, 0.5); w.fx.ring(hurt.pos, 0x7aff9a, 3, 0.5);
        this.action = 'castUp'; this.actionT = 0;
        w.game.audio.play('summon', { element: 'nature', pos: this.pos, quiet: true });
      } else if (role === 'support') {
        this.supportCd = 14;
        w.game.inventory.buffs.might = Math.max(w.game.inventory.buffs.might || 0, 8);
        w.game.inventory.buffs.swift = Math.max(w.game.inventory.buffs.swift || 0, 8);
        w.fx.ring(pl.pos, 0xc070ff, 5, 0.6);
        bus.emit('toast', { text: `🎵 ${this.C.name}'s Chrono Song: +Might +Haste` });
        this.action = 'castUp'; this.actionT = 0;
      } else this.supportCd = 1;
    }
    if (enemy) {
      const dx = enemy.pos.x - this.pos.x, dz = enemy.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      // tank taunt
      if (role === 'tank' && this.tauntCd <= 0) {
        this.tauntCd = 6;
        for (const e of w.hostilesOf('player')) if (e.pos.distanceToSquared(this.pos) < 14 * 14 && !e.isBoss) e.target = this;
        w.fx.ring(this.pos, 0xffa040, 8, 0.5);
      }
      this.ultCharge += edt * 2;
      if (this.ultCharge >= 100 && (this.data.bond || 0) >= 5) {
        this.ultCharge = 0;
        const u = SKILL_MAP.get(this.C.ult);
        if (u) { this.facing = Math.atan2(dx, dz); w.game.caster.cast(u, this, { power: 0.6 }); bus.emit('toast', { text: `✨ ${this.C.name}: 「${u.name}」!` }); this.action = 'castUp'; this.actionT = 0; }
      } else if (this.skillCd <= 0 && d < 24 && this.skills.length) {
        this.skillCd = rand(4, 7) * (role === 'mage' ? 0.7 : 1);
        this.facing = Math.atan2(dx, dz);
        const s = pick(this.skills);
        this.action = s.anim; this.actionT = 0;
        w.game.caster.cast(s, this);
      } else if (role === 'mage' || role === 'healer' || role === 'support') {
        const want = 12;
        if (d > want + 3) goTo(enemy.pos.x, enemy.pos.z, this.speed, want);
        else if (d < want - 4) goTo(this.pos.x - dx / d * 5, this.pos.z - dz / d * 5, this.speed, 0.5);
        else this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 8, edt);
        if (this.atkCd <= 0) { this.atkCd = 1.4; w.game.caster.castBolt(this, this.C.element, this.atk * 0.9, enemy, { homing: true, speed: 26 }); this.action = 'cast'; this.actionT = 0; }
      } else {
        if (role === 'rogue' && d > 5 && d < 16 && this.skillCd > 2 && Math.random() < 0.01) { this.pos.set(enemy.pos.x - dx / d * 1.5, enemy.pos.y, enemy.pos.z - dz / d * 1.5); w.fx.flash(this.pos.clone().setY(this.pos.y + 1), 0xffe94a, 1.5, 0.2); }
        if (d > 2.2 + enemy.radius) goTo(enemy.pos.x, enemy.pos.z, this.speed * (role === 'rogue' ? 1.25 : 1), 2 + enemy.radius);
        else if (this.atkCd <= 0) {
          this.atkCd = role === 'rogue' ? 0.55 : role === 'tank' ? 1.1 : 0.85;
          this.facing = Math.atan2(dx, dz);
          this.action = pick(['slash1', 'slash2', 'slash3']); this.actionT = 0;
          w.caster.after(0.22, () => { if (enemy.alive && this.alive && !this.isDown) w.damage(enemy, this.atk * (role === 'rogue' ? 1.1 : 1.25), { source: this, melee: true, element: Math.random() < 0.3 ? this.C.element : null, knockDir: new THREE.Vector3(dx / (d || 1), 0.2, dz / (d || 1)), knock: 4 }); });
        }
      }
    } else {
      const ang = pl.facing + Math.PI + (this.slot - 1) * 0.7;
      const tx = pl.pos.x + Math.sin(ang) * 3.2, tz = pl.pos.z + Math.cos(ang) * 3.2;
      const d = goTo(tx, tz, this.speed * (Math.hypot(tx - this.pos.x, tz - this.pos.z) > 10 ? 1.7 : 1), 1.2);
      if (d <= 1.2) this.facing = angleDamp(this.facing, pl.facing, 4, edt);
      if (d > 70) this.pos.set(tx, w.getHeight(tx, tz, pl.pos.y), tz);
      if (Math.random() < dt * 0.5) this.heal(this.maxHp * 0.02, true);
    }
    if (this.action) { this.actionT += edt / 0.6; if (this.actionT >= 1) this.action = null; }
    this.applyPhysics(dt);
    if (pl.flying && this.pos.distanceToSquared(pl.pos) > 60 * 60) this.pos.copy(pl.pos);
    this.root.rotation.y = this.facing;
    this.rig.animate(dt, { move, speed: sp, grounded: this.grounded, action: this.action, actionT: this.actionT, power: this.ultCharge >= 100 ? 0.9 : 0.25 });
  }
  dispose() { this.world.scene.remove(this.root); this.rig.dispose?.(); }
}

// ------------------------------------------------------------------------------------------------
// Pets (tamed monsters) & mount models
// ------------------------------------------------------------------------------------------------
export const PET_INFO = {
  slime: { name: 'Slime', kind: 'pet', icon: '🟢' }, golem: { name: 'Rune Golem', kind: 'pet', icon: '🗿' },
  wolf: { name: 'Dire Wolf', kind: 'ground', speed: 2.0, icon: '🐺' }, behemoth: { name: 'Behemoth', kind: 'ground', speed: 2.4, icon: '🦏' },
  griffin: { name: 'Griffin', kind: 'fly', speed: 2.5, icon: '🦅' }, wyvern: { name: 'Wyvern', kind: 'fly', speed: 2.7, icon: '🐲' }, dragon: { name: 'Ancient Dragon', kind: 'fly', speed: 3.2, icon: '🐉' },
};
export function buildPetModel(type, mount = false) {
  switch (type) {
    case 'slime': return { rig: buildSlime(0x7aff9a, 1.1), saddle: 1.2 };
    case 'golem': return { rig: buildGolem(0x8a8078, 0x60e0ff, mount ? 0.8 : 0.8), saddle: 3.2 };
    case 'wolf': { const s = mount ? 1.6 : 1.1; return { rig: buildWolf(0x6a6a7a, s, 0x60e0ff), saddle: 1.25 * s }; }
    case 'behemoth': { const s = mount ? 2.2 : 1.6; return { rig: buildWolf(0x3a2a2a, s, 0xffa020, { horns: true, spikeColor: 0xe8dcc0 }), saddle: 1.25 * s }; }
    case 'griffin': { const s = mount ? 1.6 : 1.1; return { rig: buildGriffin(s), saddle: 1.55 * s }; }
    case 'wyvern': { const s = mount ? 0.75 : 0.55; return { rig: buildDragon(0x3a6a3a, 0xc8d890, s, 0xff4020), saddle: 3.4 * s }; }
    case 'dragon': { const s = mount ? 0.95 : 0.6; return { rig: buildDragon(0x8a2a2a, 0xe8b080, s), saddle: 3.4 * s }; }
    default: return { rig: buildSlime(0xffffff, 1), saddle: 1 };
  }
}
export class Pet extends Entity {
  constructor(world, data) {
    const T = ENEMY_TYPES[data.type];
    const lvl = Math.max(1, world.game.player.level);
    super(world, { team: 'player', kind: 'pet', name: `${data.name} (Lv.${lvl})`, hp: (T.boss ? 900 : T.hp * 1.6) + lvl * 20, atk: (T.boss ? 30 : T.atk) + lvl * 1.4, speed: 9, radius: Math.min(1.5, T.radius) });
    this.data = data; this.T = T;
    const m = buildPetModel(data.type, false);
    this.rig = m.rig; this.root.add(this.rig.root); this.height = this.rig.height || 1.5;
    world.scene.add(this.root);
    this.atkCd = 0; this.action = null; this.actionT = 0;
  }
  onDeath() { this.alive = true; this.hp = this.maxHp * 0.5; this.pos.copy(this.world.game.player.pos); bus.emit('toast', { text: `${this.data.name} retreated to your side.` }); }
  update(dt) {
    const w = this.world, pl = w.game.player;
    const edt = dt * this.timeMul;
    this.atkCd -= edt;
    const enemy = w.nearestHostile(pl.pos, 'player', 24, null, -1);
    let move = 0, sp = 0;
    const tx = enemy ? enemy.pos.x : pl.pos.x + Math.sin(pl.facing + 2.3) * 3, tz = enemy ? enemy.pos.z : pl.pos.z + Math.cos(pl.facing + 2.3) * 3;
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
    const stop = enemy ? 2 + enemy.radius + this.radius * 0.5 : 1.5;
    if (d > stop) { sp = Math.min(this.speed * (d > 12 ? 1.4 : 1), d * 3); this.pos.x += dx / d * sp * edt; this.pos.z += dz / d * sp * edt; move = clamp(sp / this.speed, 0, 1); this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 8, edt); }
    else if (enemy && this.atkCd <= 0) {
      this.atkCd = 1; this.action = this.T.attack.anim === 'cast' ? 'stab' : this.T.attack.anim; this.actionT = 0;
      w.caster.after(0.3, () => { if (enemy.alive) w.damage(enemy, this.atk, { source: this, melee: true, knockDir: new THREE.Vector3(dx / (d || 1), 0.2, dz / (d || 1)), knock: 4 }); });
    }
    if (d > 80) this.pos.set(pl.pos.x, w.getHeight(pl.pos.x, pl.pos.z, pl.pos.y), pl.pos.z);
    if (this.action) { this.actionT += edt / 0.7; if (this.actionT >= 1) this.action = null; }
    this.applyPhysics(dt);
    this.root.rotation.y = this.facing;
    this.rig.animate(dt, { move, speed: sp, grounded: true, action: this.action, actionT: this.actionT });
  }
  dispose() { this.world.scene.remove(this.root); }
}

// ------------------------------------------------------------------------------------------------
// Party manager: recruitment, bond, active party, pets, taming, mounts.
// ------------------------------------------------------------------------------------------------
export class Party {
  constructor(game) {
    this.game = game;
    const s = game.state;
    if (!s.party) s.party = { recruited: {}, active: [], pets: [], activePet: null, mount: null };
    for (const h of s.party.heroes || []) COMPANIONS[h.key] = h;      // heroes recruited from towns (Squad.js)
    this.d = s.party;
    this.ents = new Map();
    this.petEnt = null;
  }
  isRecruited(k) { return !!this.d.recruited[k]; }
  reqText(k) {
    const r = COMPANIONS[k].req;
    if (r.gold) return `Hire fee: ${r.gold} gold`;
    if (r.rank !== undefined) return `Requires Guild Rank ${['F', 'E', 'D', 'C', 'B', 'A', 'S'][r.rank]}`;
    if (r.level) return `Requires Level ${r.level}`;
    if (r.item) return 'Requires a Taming Charm (as a gift)';
    return 'Free to join';
  }
  canRecruit(k) {
    const r = COMPANIONS[k].req, g = this.game;
    if (g.state.creative) return true;
    if (r.gold && g.state.progress.gold < r.gold) return false;
    if (r.rank !== undefined && g.guild.rank < r.rank) return false;
    if (r.level && g.player.level < r.level) return false;
    if (r.item && g.inventory.count(r.item) < 1) return false;
    return true;
  }
  recruit(k) {
    if (this.isRecruited(k)) return;
    if (!this.canRecruit(k)) { bus.emit('toast', { text: `Cannot recruit yet — ${this.reqText(k)}` }); return; }
    const r = COMPANIONS[k].req, g = this.game;
    if (!g.state.creative) { if (r.gold) g.state.progress.gold -= r.gold; if (r.item) g.inventory.remove(r.item, 1); }
    this.d.recruited[k] = { bond: 0, bondXp: 0 };
    bus.emit('toast', { text: `🤝 ${COMPANIONS[k].name} joined you!`, cls: 'levelup' });
    g.audio.play('levelup');
    // remove the world NPC
    const npc = g.world.entities.find((e) => e.kind === 'npc' && e.companionKey === k); if (npc) npc.removeMe = true;
    if (this.d.active.length < 3) this.setActive(k, true);
  }
  setActive(k, on) {
    if (on) { if (this.d.active.includes(k)) return; if (this.d.active.length >= 3) { bus.emit('toast', { text: 'Party is full (3 companions).' }); return; } this.d.active.push(k); }
    else this.d.active = this.d.active.filter((x) => x !== k);
    this.sync();
  }
  addBond(k, n) {
    const d = this.d.recruited[k]; if (!d) return;
    d.bondXp = (d.bondXp || 0) + n;
    const need = (d.bond + 1) * 3;
    if (d.bondXp >= need && d.bond < 10) {
      d.bondXp -= need; d.bond++;
      bus.emit('toast', { text: `💞 Bond with ${COMPANIONS[k].name} → ${BOND_TITLES[d.bond]} (Lv.${d.bond})${d.bond === 5 ? ' — Ultimate unlocked!' : ''}`, cls: d.bond === 5 ? 'levelup' : '' });
    }
  }
  gift(k) {
    const g = this.game;
    if (!g.state.creative && g.state.progress.gold < 150) { bus.emit('toast', { text: 'A gift costs 150 gold.' }); return; }
    if (!g.state.creative) g.state.progress.gold -= 150;
    this.addBond(k, 4);
    g.audio.play('coin');
    bus.emit('toast', { text: `🎁 ${COMPANIONS[k].name} loved your gift!` });
  }
  sync() {
    const w = this.game.world, pl = this.game.player;
    for (const [k, e] of this.ents) if (!this.d.active.includes(k)) { e.removeMe = true; this.ents.delete(k); }
    this.d.active.forEach((k, i) => {
      let e = this.ents.get(k);
      if (!e || e.removeMe) {
        e = new Companion(w, k, this.d.recruited[k]);
        const a = pl.facing + Math.PI + (i - 1) * 0.7;
        e.pos.set(pl.pos.x + Math.sin(a) * 3, pl.pos.y, pl.pos.z + Math.cos(a) * 3);
        w.add(e); this.ents.set(k, e);
      }
      e.slot = i;
    });
    // pet
    const want = this.d.activePet && this.d.mount !== this.d.activePet ? this.d.pets.find((p) => p.id === this.d.activePet) : null;
    if (this.petEnt && (!want || this.petEnt.data !== want)) { this.petEnt.removeMe = true; this.petEnt = null; }
    if (want && !this.petEnt) { this.petEnt = new Pet(w, want); this.petEnt.pos.copy(pl.pos).add(new THREE.Vector3(2, 0, -2)); w.add(this.petEnt); }
  }
  // ------------------------------------------------------------------ taming
  tameable(e) {
    if (!e || !e.alive || e.team !== 'enemy' || !e.T?.tame) return false;
    if (e.elite || e.tourney) return false;
    return e.hp / e.maxHp < (e.isBoss ? 0.18 : 0.35) || (this.game.state.creative && e.hp / e.maxHp < 0.9);
  }
  tryTame(e) {
    const g = this.game;
    const charm = g.inventory.count('taming_charm') > 0;
    let ch = e.T.tame.chance + (charm ? 0.35 : 0) + (1 - e.hp / e.maxHp) * 0.3 + (g.divine?.mods().tame || 0);
    if (g.state.creative) ch = 1;
    if (charm) g.inventory.remove('taming_charm', 1);
    g.fx.ring(e.pos, 0xff70c0, 5, 0.6);
    if (Math.random() < ch) {
      const info = PET_INFO[e.type];
      const pet = { id: 'p' + Date.now().toString(36), type: e.type, name: info.name, kind: info.kind };
      this.d.pets.push(pet);
      e.alive = false; e.removeMe = true; e.hp = 0;
      g.fx.pillar(e.pos, 0xff9ad0, 2, 20, 1);
      g.particles.burst({ pos: e.pos.clone().setY(e.pos.y + 1), count: 40, color: 0xff9ad0, color2: 0xffffff, speed: 8, life: 1, size: 0.6, shape: 1 });
      g.audio.play('levelup');
      bus.emit('toast', { text: `💖 Tamed ${info.name}! ${info.kind === 'pet' ? 'New pet' : info.kind === 'fly' ? 'New FLYING mount' : 'New mount'} — manage in Party (P). ${info.kind !== 'pet' ? 'Press Shift+H (or tap RIDE) to ride.' : ''}`, cls: 'levelup' });
      if (!this.d.activePet) { this.d.activePet = pet.id; }
      if (info.kind !== 'pet' && !this.d.mount) this.d.mount = pet.id;
      this.sync();
      return true;
    }
    e.attackCd = 0; e.target = g.player;
    bus.emit('toast', { text: `The ${e.name} resisted taming! (${Math.round(ch * 100)}% chance${charm ? ', charm used' : ' — use a Taming Charm'})` });
    g.audio.play('deny');
    return false;
  }
  update(dt) {
    for (const [k, e] of this.ents) if (e.removeMe) this.ents.delete(k);
    if (this.petEnt?.removeMe) this.petEnt = null;
    void dt;
  }
  teleportAll(pos) {
    let i = 0;
    for (const e of [...this.ents.values(), this.petEnt].filter(Boolean)) { const a = i++ * 1.5; e.pos.set(pos.x + Math.cos(a) * 3, pos.y, pos.z + Math.sin(a) * 3); }
  }
  reviveNear(pos) {
    for (const e of this.ents.values()) if (e.isDown && e.pos.distanceToSquared(pos) < 16) { e.revive(0.5); bus.emit('toast', { text: `✚ Revived ${e.C.name}` }); return true; }
    return false;
  }
}
void TAU;
