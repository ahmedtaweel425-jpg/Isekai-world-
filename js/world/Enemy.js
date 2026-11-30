import * as THREE from 'three';
import { Entity } from './Entity.js';
import { buildCharacter } from '../character/CharacterBuilder.js';
import { buildSlime, buildWolf, buildGolem, buildDragon, buildGriffin, buildRam, buildCatapult } from './MonsterModels.js';
import { SKILL_MAP } from '../skills/SkillDatabase.js';
import { angleDamp, rand, pick, clamp, TAU } from '../core/utils.js';

const A = (o) => o; // readability helper for appearance objects
export const ENEMY_TYPES = {
  slime: { name: 'Slime', model: 'slime', tame: { chance: 0.7, kind: 'pet' }, hp: 45, atk: 7, speed: 3.4, radius: 0.75, xp: 8, gold: 3, aggro: 15, colors: [0x5ad0ff, 0x7aff7a, 0xff7ab0, 0xffd060, 0xb07aff],
    attack: { anim: 'slash1', dur: 0.8, hit: 0.5, range: 1.9, arc: 0.2, dmg: 1 } },
  wolf: { name: 'Dire Wolf', model: 'wolf', tame: { chance: 0.5, kind: 'ground' }, hp: 70, atk: 10, speed: 7.2, radius: 0.8, xp: 14, gold: 5, aggro: 22,
    attack: { anim: 'stab', dur: 0.75, hit: 0.5, range: 2.4, arc: 0.4, dmg: 1 } },
  goblin: { name: 'Goblin Raider', model: 'humanoid', hp: 60, atk: 9, speed: 4.8, radius: 0.5, xp: 12, gold: 8, aggro: 18,
    app: A({ race: 'highelf', skinColor: '#6aa040', hairStyle: 'mohawk', hairColor: '#2a2a1a', eyeColor: '#ffd040', armor: 'leather', armorColor: '#5a4a2a', trimColor: '#8a7a5a', weapon: 'club', scale: 0.72, bulk: 1.1, cape: 'none' }),
    attack: { anim: 'slash2', dur: 0.85, hit: 0.48, range: 2.0, arc: 0.3, dmg: 1 } },
  skeleton: { name: 'Skeleton Knight', model: 'humanoid', hp: 95, atk: 12, speed: 4.0, radius: 0.5, xp: 18, gold: 10, aggro: 20, night: true,
    app: A({ race: 'human', skinColor: '#e8e0d0', hairStyle: 'bald', eyeColor: '#40c0ff', armor: 'darklord', armorColor: '#3a3a44', trimColor: '#40c0ff', weapon: 'sword', cape: 'tattered', capeColor: '#2a2030', aura: 'soul' }),
    attack: { anim: 'slash1', dur: 0.9, hit: 0.48, range: 2.3, arc: 0.3, dmg: 1.1 } },
  orc: { name: 'Orc Berserker', model: 'humanoid', hp: 170, atk: 16, speed: 3.8, radius: 0.75, xp: 30, gold: 16, aggro: 18,
    app: A({ race: 'human', skinColor: '#5a8a4a', hairStyle: 'wild', hairColor: '#1a1a1a', eyeColor: '#ff4020', horns: 'oni', armor: 'samurai', armorColor: '#6a4a2a', trimColor: '#a08040', weapon: 'axe', scale: 1.3, bulk: 1.45 }),
    attack: { anim: 'slash3', dur: 1.1, hit: 0.52, range: 2.8, arc: 0.2, dmg: 1.3 } },
  darkmage: { name: 'Abyssal Cultist', model: 'humanoid', hp: 70, atk: 11, speed: 3.6, radius: 0.5, xp: 22, gold: 14, aggro: 26, ranged: 'shadow', night: true,
    app: A({ race: 'demonkin', skinColor: '#8a7aa0', hairStyle: 'long', hairColor: '#c8c8e0', eyeColor: '#c070ff', horns: 'ram', armor: 'robe', armorColor: '#2a1a3a', trimColor: '#c070ff', weapon: 'staff', aura: 'shadow', wings: 'none' }),
    skills: ['shadow:chain:homing', 'void:barrage:homing'], skillCd: 7,
    attack: { anim: 'cast', dur: 1.0, hit: 0.5, range: 18, arc: 0.6, dmg: 1 } },
  golem: { name: 'Rune Golem', model: 'golem', tame: { chance: 0.35, kind: 'pet' }, hp: 320, atk: 22, speed: 2.6, radius: 1.3, xp: 55, gold: 30, aggro: 16, mass: 4,
    attack: { anim: 'slash3', dur: 1.4, hit: 0.5, range: 3.6, arc: -1, dmg: 1.2, aoe: 4.2 } },
  griffin: { name: 'Griffin', model: 'griffin', hp: 170, atk: 15, speed: 8, radius: 1.1, xp: 40, gold: 20, aggro: 24, tame: { chance: 0.35, kind: 'fly' },
    attack: { anim: 'stab', dur: 0.8, hit: 0.5, range: 3, arc: 0.3, dmg: 1 } },
  wyvern: { name: 'Wyvern', model: 'wyvern', hp: 400, atk: 20, speed: 6, radius: 2, xp: 75, gold: 35, aggro: 26, ranged: 'fire', skills: ['fire:barrage:homing'], skillCd: 9, tame: { chance: 0.3, kind: 'fly' }, mass: 3,
    attack: { anim: 'cast', dur: 1.1, hit: 0.5, range: 16, arc: 0.5, dmg: 0.9 } },
  imp: { name: 'Hellfire Imp', model: 'humanoid', hp: 60, atk: 13, speed: 6.5, radius: 0.45, xp: 26, gold: 14, aggro: 24, ranged: 'fire',
    app: A({ race: 'demonkin', skinColor: '#c03030', horns: 'demon', wings: 'demon', armor: 'casual', armorColor: '#3a0a10', weapon: 'daggers', scale: 0.6, hairStyle: 'spiky', hairColor: '#1a0a0a', eyeColor: '#ffd040' }),
    attack: { anim: 'cast', dur: 0.9, hit: 0.5, range: 14, arc: 0.6, dmg: 0.9 } },
  demon_soldier: { name: 'Demon Legionnaire', model: 'humanoid', hp: 240, atk: 20, speed: 4.6, radius: 0.7, xp: 48, gold: 24, aggro: 22, mass: 2,
    app: A({ race: 'demonkin', skinColor: '#4a2030', horns: 'demon', armor: 'darklord', armorColor: '#200a14', trimColor: '#ff3040', weapon: 'greatsword', scale: 1.2, bulk: 1.2, cape: 'tattered', capeColor: '#2a0008', eyeColor: '#ff3030', hairStyle: 'bald' }),
    attack: { anim: 'slash3', dur: 1.0, hit: 0.5, range: 3.2, arc: 0.2, dmg: 1.1 } },
  royal_knight: { name: 'Aurelian Knight', model: 'humanoid', hp: 260, atk: 19, speed: 5, radius: 0.55, xp: 45, gold: 25, aggro: 22, mass: 2,
    app: A({ race: 'human', armor: 'knight', armorColor: '#e8e4f0', trimColor: '#e8c060', cape: 'long', capeColor: '#2a4ab0', weapon: 'sword', hairStyle: 'short' }),
    attack: { anim: 'slash1', dur: 0.9, hit: 0.48, range: 2.6, arc: 0.3, dmg: 1 } },
  elf_ranger: { name: 'Sylvan Ranger', model: 'humanoid', hp: 150, atk: 16, speed: 6, radius: 0.5, xp: 40, gold: 22, aggro: 28, ranged: 'nature',
    app: A({ race: 'highelf', armor: 'leather', armorColor: '#2a6a3a', trimColor: '#c0e080', cape: 'short', capeColor: '#3a8a4a', weapon: 'staff', hairStyle: 'long', hairColor: '#f0e6b8' }),
    attack: { anim: 'cast', dur: 1.0, hit: 0.5, range: 20, arc: 0.6, dmg: 0.9 } },
  ram: { name: 'Battering Ram', model: 'ram', hp: 1100, atk: 70, speed: 2.4, radius: 2.2, xp: 90, gold: 50, aggro: 0, siege: 'ram', mass: 20,
    attack: { anim: 'stab', dur: 1.6, hit: 0.6, range: 5, arc: -1, dmg: 1 } },
  catapult: { name: 'Siege Catapult', model: 'catapult', hp: 800, atk: 55, speed: 1.8, radius: 2.4, xp: 90, gold: 50, aggro: 0, siege: 'catapult', mass: 20,
    attack: { anim: 'cast', dur: 2.0, hit: 0.55, range: 55, arc: -1, dmg: 1 } },
  // ---------------------------------------------------------------- bosses
  demon_general: { name: 'Demon General Azgaroth', title: 'Herald of the Demon Lord', model: 'humanoid', boss: true, hp: 5200, atk: 34, speed: 5.2, radius: 1.3, xp: 1200, gold: 900, aggro: 45, mass: 6,
    app: A({ race: 'demonkin', skinColor: '#6a3048', horns: 'demon', wings: 'demon', armor: 'darklord', armorColor: '#1a1018', trimColor: '#ff3050', cape: 'tattered', capeColor: '#3a0010', weapon: 'greatsword', scale: 2.4, bulk: 1.25, aura: 'chaos', hairStyle: 'wild', hairColor: '#e8e8f0', eyeColor: '#ff2040' }),
    skills: ['chaos:meteor:multicast', 'fire:arc:multicast', 'chaos:nova:colossal', 'void:blink:homing', 'fire:barrage:homing', 'chaos:singularity:shatter'], skillCd: 4.5,
    attack: { anim: 'slash1', dur: 1.15, hit: 0.5, range: 5.5, arc: 0.1, dmg: 1 } },
  lich_king: { name: 'Lich King Morvayne', title: 'Sovereign of the Undying', model: 'humanoid', boss: true, hp: 4200, atk: 30, speed: 3.6, radius: 1.1, xp: 1100, gold: 800, aggro: 45, mass: 5,
    app: A({ race: 'human', skinColor: '#c8c0b0', hairStyle: 'long', hairColor: '#e0e0f0', halo: true, armor: 'robe', armorColor: '#1a1a3a', trimColor: '#60ffd8', weapon: 'staff', cape: 'long', capeColor: '#101020', aura: 'soul', scale: 2.1, eyeColor: '#60ffd8', wings: 'fallen' }),
    skills: ['soul:summon:multicast', 'ice:beam:timeslow', 'void:singularity:colossal', 'soul:chain:multicast', 'ice:barrage:homing', 'shadow:domain:shatter'], skillCd: 4,
    attack: { anim: 'cast', dur: 1.0, hit: 0.5, range: 22, arc: 0.6, dmg: 0.8 }, ranged: 'soul' },
  dragon: { name: 'Ancient Dragon Ignivar', title: 'Calamity of Crimson Skies', model: 'dragon', boss: true, tame: { chance: 0.12, kind: 'fly' }, hp: 7000, atk: 38, speed: 5.5, radius: 3.2, xp: 1600, gold: 1400, aggro: 55, mass: 10,
    skills: ['fire:beam:colossal', 'fire:meteor:multicast', 'fire:nova:colossal', 'fire:barrage:split', 'fire:domain:shatter'], skillCd: 4.5,
    attack: { anim: 'slash1', dur: 1.2, hit: 0.5, range: 7.5, arc: 0.3, dmg: 1 } },
  behemoth: { name: 'Behemoth', title: 'King of Beasts', model: 'wolf', boss: true, tame: { chance: 0.15, kind: 'ground' }, hp: 6000, atk: 36, speed: 7, radius: 2.6, xp: 1300, gold: 1000, aggro: 45, mass: 9,
    skills: ['earth:nova:colossal', 'earth:meteor:multicast', 'earth:blink:colossal', 'gravity:nova:shatter'], skillCd: 4.2,
    attack: { anim: 'stab', dur: 1.0, hit: 0.5, range: 6.5, arc: 0.3, dmg: 1 } },
  storm_titan: { name: 'Storm Titan Raijura', title: 'Avatar of Thunder', model: 'golem', boss: true, hp: 6500, atk: 34, speed: 3.4, radius: 2.6, xp: 1400, gold: 1100, aggro: 50, mass: 10,
    skills: ['lightning:chain:multicast', 'lightning:meteor:multicast', 'lightning:nova:colossal', 'lightning:beam:piercing'], skillCd: 4,
    attack: { anim: 'slash3', dur: 1.4, hit: 0.5, range: 7, arc: -1, dmg: 1, aoe: 8 } },
  demon_lord: { name: 'Demon Lord Vaelthrax', title: 'Sovereign of Netheris', model: 'humanoid', boss: true, hp: 6000, atk: 40, speed: 5.4, radius: 1.6, xp: 3000, gold: 3000, aggro: 50, mass: 12,
    app: A({ race: 'demonkin', skinColor: '#3a1a2a', horns: 'demon', wings: 'demon', armor: 'darklord', armorColor: '#0a0408', trimColor: '#ff2040', cape: 'tattered', capeColor: '#200008', weapon: 'scythe', scale: 3.0, bulk: 1.3, aura: 'void', hairStyle: 'wild', hairColor: '#f0f0ff', eyeColor: '#ff2040', halo: true }),
    skills: ['void:arc:colossal', 'chaos:meteor:multicast'], skillCd: 4,
    attack: { anim: 'slash2', dur: 1.1, hit: 0.5, range: 7, arc: 0.1, dmg: 1.1 } },
  fallen_hero: { name: 'Fallen Hero Lucien', title: 'The Previous Otherworlder', model: 'humanoid', boss: true, hp: 4800, atk: 36, speed: 6.5, radius: 0.9, xp: 1300, gold: 1000, aggro: 45, mass: 4,
    app: A({ race: 'fallenangel', skinColor: '#f0e4e0', hairStyle: 'spiky', hairColor: '#f8f8ff', eyeColor: '#ffd040', wings: 'fallen', halo: true, armor: 'holy', armorColor: '#2a2a3a', trimColor: '#ffd040', weapon: 'katana', cape: 'long', capeColor: '#e8e4f0', aura: 'holy', scale: 1.6, scar: 'eye' }),
    skills: ['holy:arc:multicast', 'shadow:blink:multicast', 'holy:meteor:homing', 'shadow:orbit:lifesteal', 'holy:nova:shatter', 'time:domain:timeslow'], skillCd: 3.8,
    attack: { anim: 'slash2', dur: 0.8, hit: 0.48, range: 3.4, arc: 0.2, dmg: 1 } },
};
export const BOSS_KEYS = Object.keys(ENEMY_TYPES).filter((k) => ENEMY_TYPES[k].boss);
export const MOB_KEYS = Object.keys(ENEMY_TYPES).filter((k) => !ENEMY_TYPES[k].boss && !ENEMY_TYPES[k].siege);

const _v = new THREE.Vector3();
export class Enemy extends Entity {
  constructor(world, type, level = 1, pos, opts = {}) {
    const T = ENEMY_TYPES[type];
    const tier = (opts.team || 'enemy') === 'enemy' ? (world.game.divine?.d.tier || 0) : 0;
    level += tier * 5;
    const special = opts.worldBoss || opts.elite;
    const lvlHp = (1 + (level - 1) * 0.28) * (1 + tier * 0.6) * (special ? special.hp : 1), lvlAtk = (1 + (level - 1) * 0.14) * (1 + tier * 0.3) * (opts.elite ? 1.5 : opts.worldBoss ? 1.2 : 1);
    super(world, { team: opts.team || 'enemy', kind: type, name: T.name, hp: Math.round(T.hp * lvlHp), atk: T.atk * lvlAtk, speed: T.speed, radius: T.radius, level, isBoss: !!T.boss, xp: Math.round(T.xp * (1 + (level - 1) * 0.2)), gold: Math.round(T.gold * (1 + (level - 1) * 0.15)), mass: T.mass || 1 });
    this.T = T; this.type = type;
    this.title = T.title;
    this.xpValue = Math.round(this.xpValue * (1 + tier * 0.3) * (special ? 6 : 1)); this.goldValue = Math.round(this.goldValue * (1 + tier * 0.3) * (special ? 6 : 1));
    if (opts.elite) { this.elite = opts.elite; this.name = opts.elite.name; this.title = opts.elite.title; }
    if (opts.worldBoss) { this.worldBoss = opts.worldBoss; this.isBoss = true; this.name = opts.worldBoss.name; this.title = opts.worldBoss.title; }
    this.def = T.boss ? 20 : level * 1.5;
    this.rig = this._buildModel(T, opts);
    this.root.add(this.rig.root);
    this.height = this.rig.height || 1.8;
    this.scale = (T.app?.scale) || 1;
    const sm = special?.scale || 1;
    if (sm !== 1) { this.rig.root.scale.setScalar(sm); this.radius *= sm; this.height *= sm; this.scale *= sm; this.mass *= sm * 2; }
    if (special) { this.def = (this.def || 0) + 15; world.game.bosses?.initBoss(this); }
    world.scene.add(this.root);
    this.pos.copy(pos);
    this.home = pos.clone();
    this.siegeTarget = opts.siegeTarget || null;
    this.state = 'idle';
    this.stateT = rand(0, 3);
    this.action = 'none'; this.actionT = 0; this.actionDur = 0; this.struck = false;
    this.attackCd = rand(0.5, 1.5);
    this.skillTimer = (T.skillCd || 6) * rand(0.6, 1.2);
    this.wander = null;
    this.target = null;
    this.moveAmt = 0; this.curSpeed = 0;
    this.enraged = false;
    this.facing = rand(0, TAU);
    this.flashT = 0;
    if (T.boss) world.game.audio?.play('roar', { pos: this.pos });
  }
  _buildModel(T, opts) {
    const elems = ['fire', 'ice', 'lightning', 'nature', 'void'];
    switch (T.model) {
      case 'slime': { const c = pick(T.colors); return buildSlime(c, 1 + this.level * 0.02); }
      case 'wolf': return T.boss ? buildWolf(0x3a2a2a, 3.6, 0xffa020, { horns: true, spikeColor: 0xe8dcc0 }) : buildWolf(pick([0x6a6a7a, 0x8a7a6a, 0x4a4a5a]), 1);
      case 'golem': return T.boss ? buildGolem(0x2a3a6a, 0xffe94a, 2.6) : buildGolem(pick([0x8a8078, 0x7a7a8a]), pick([0x60e0ff, 0x80ff80, 0xff8040]), 1);
      case 'dragon': return buildDragon(0x8a2a2a, 0xe8b080, 2.2);
      case 'wyvern': return buildDragon(0x3a6a3a, 0xc8d890, 0.8, 0xff4020);
      case 'griffin': return buildGriffin(1.1);
      case 'ram': return buildRam(1);
      case 'catapult': return buildCatapult(1);
      case 'humanoid':
      default: {
        const app = { ...T.app, outline: true, seed: Math.random() * 1e6 };
        if (!T.boss && !app.aura) app.aura = null;
        if (opts.element) app.aura = opts.element;
        if (opts.elite) app.aura = opts.elite.element;
        void elems;
        return buildCharacter(app);
      }
    }
  }
  get timeMul() { return this.localTime * (this.stunned ? 0 : 1); }
  skillPower() { return (this.atk / 14) * (this.isBoss ? 0.42 : 0.5); }

  startAction(name, dur) { this.action = name; this.actionT = 0; this.actionDur = dur; this.struck = false; }
  onDamaged(dmg, info) {
    this.flashT = 0.12;
    if (!this.target && info?.source && info.source.team !== this.team) this.target = info.source;
    if (this.state === 'idle' || this.state === 'wander') this.state = 'chase';
    if (!this.isBoss && dmg > this.maxHp * 0.12 && this.action === 'none') this.startAction('hurt', 0.3);
  }
  onDeath() {
    this.action = 'none';
    this.world.game.audio?.play(this.isBoss ? 'roar' : 'death', { pos: this.pos, low: true });
  }
  stagger(t = 1.2) {
    this.action = 'hurt'; this.actionT = 0; this.actionDur = Math.min(0.6, t);
    this.status.set('stun', { t: this.isBoss ? t * 0.4 : t, power: 1, src: null, acc: 0 });
  }

  update(dt) {
    const world = this.world;
    if (!this.alive) {
      this.deadT += dt;
      this.rig.animate(dt, { dead: true, move: 0, speed: 0, grounded: true });
      if (this.deadT > 2.2) this.root.position.y -= dt * 1.5;
      if (this.deadT > 3.2) this.removeMe = true;
      return;
    }
    const tm = this.timeMul;
    const edt = dt * tm;
    const T = this.T;
    this.stateT -= edt;
    this.attackCd -= edt;
    this.skillTimer -= edt * (this.enraged ? 1.6 : 1);
    if (this.flashT > 0) this.flashT -= dt;

    // target acquisition
    if (!this.target || !this.target.alive || this.target.pos.distanceToSquared(this.pos) > (T.aggro * 2.2) ** 2) {
      this.target = world.nearestHostile(this.pos, this.team, T.aggro, null, -1);
    }
    if (T.siege) this.target = null;
    if (this.siegeTarget && this.target && this.target.pos.distanceToSquared(this.pos) > 30 * 30) this.target = null;
    if (this.worldBoss || this.elite) world.game.bosses?.updateBoss(this, edt);
    if (this.isBoss && !this.worldBoss && !this.enraged && this.hp < this.maxHp * 0.5) {
      this.enraged = true; this.speed *= 1.25;
      this.startAction('roar', 1.2);
      world.game.audio?.play('roar', { pos: this.pos });
      world.fx.ring(this.pos, 0xff2040, 16, 0.8);
      world.game.rig.addShake(0.5);
      world.game.bus?.emit('toast', { text: `⚠ ${this.name} is ENRAGED!`, cls: 'levelup' });
    }
    let moveDir = null, moveSpeed = 0;
    const tgt = this.target;
    if (this.action !== 'none') {
      this.actionT += edt / this.actionDur;
      if (this.action === 'attack') this._updateAttack(edt);
      if (this.actionT >= 1) this.action = 'none';
    } else if (this.feared && tgt) {
      moveDir = _v.set(this.pos.x - tgt.pos.x, 0, this.pos.z - tgt.pos.z).normalize(); moveSpeed = this.speed;
    } else if (tgt) {
      this.state = 'chase';
      const dx = tgt.pos.x - this.pos.x, dz = tgt.pos.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      const want = Math.atan2(dx, dz);
      this.facing = angleDamp(this.facing, want, 8, edt);
      const atk = T.attack;
      const reach = atk.range + tgt.radius + this.radius * 0.3;
      // skills
      const skills = this.skillsOverride || T.skills;
      if (skills && this.skillTimer <= 0 && dist < 32) {
        this.skillTimer = (T.skillCd || (this.elite ? 6 : 6)) * rand(0.8, 1.3) / (this.phase ? 1 + (this.phase - 1) * 0.25 : 1);
        const sk = SKILL_MAP.get(pick(skills));
        if (sk) {
          this.startAction(sk.anim === 'castUp' ? 'castUp' : 'cast', 0.9);
          this.facing = want;
          world.fx.ring(this.pos, 0xff2040, 3 + this.radius * 2, 0.6);
          world.game.caster.cast(sk, this);
        }
      } else if (dist <= reach && this.attackCd <= 0) {
        this.attackCd = (this.isBoss ? 1.4 : 1.8) * rand(0.8, 1.3) / (this.enraged ? 1.3 : 1);
        this.startAction('attack', atk.dur);
        this.attackAnim = atk.anim; this.structTarget = null;
        this.facing = want;
        if (atk.aoe) world.fx.telegraph(this.pos.clone().addScaledVector(_v.set(Math.sin(want), 0, Math.cos(want)), this.radius * 0.8), atk.aoe, atk.dur * atk.hit, 0xff2040);
      } else if (dist > reach * 0.85 || (T.ranged && dist > atk.range * 0.9)) {
        moveDir = _v.set(dx / dist, 0, dz / dist); moveSpeed = this.speed;
        if (T.ranged && dist < atk.range * 0.5) { moveDir.negate(); moveSpeed = this.speed * 0.6; }
      }
    } else if (this.siegeTarget && world.game.siege) {
      const st = world.game.siege.nearestStructure(this.pos);
      const goal = st ? st.pos : this.siegeTarget;
      const dx = goal.x - this.pos.x, dz = goal.z - this.pos.z, dist = Math.hypot(dx, dz);
      const reach = (T.siege === 'catapult' ? T.attack.range : T.attack.range + (st ? st.radius : 2));
      this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 4, edt);
      if (st && dist <= reach) {
        if (this.attackCd <= 0) { this.attackCd = T.siege ? 3.2 : 1.6; this.startAction('attack', T.attack.dur); this.attackAnim = T.attack.anim; this.structTarget = st; }
      } else if (dist > 2) { moveDir = _v.set(dx / dist, 0, dz / dist); moveSpeed = this.speed * 0.9; }
    } else {
      // wander near home
      if (this.stateT <= 0) {
        this.stateT = rand(3, 8);
        const a = rand(0, TAU), r = rand(2, 14);
        this.wander = this.home.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      }
      if (this.wander) {
        const dx = this.wander.x - this.pos.x, dz = this.wander.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 1) { moveDir = _v.set(dx / d, 0, dz / d); moveSpeed = this.speed * 0.35; this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 4, edt); }
      }
    }
    if (moveDir && !this.stunned) {
      const sp = moveSpeed * this.slowMul * tm;
      this.pos.x += moveDir.x * sp * dt; this.pos.z += moveDir.z * sp * dt;
      if (this.feared) this.facing = angleDamp(this.facing, Math.atan2(moveDir.x, moveDir.z), 8, edt);
      this.curSpeed = sp;
    } else this.curSpeed = 0;
    this.moveAmt = clamp(this.curSpeed / Math.max(1, this.speed), 0, 1);
    this.applyPhysics(dt);
    this.root.rotation.y = this.facing;

    const anim = this.action === 'attack' ? this.attackAnim : this.action;
    const pl = world.game.player;
    const far = pl && !this.isBoss && this.pos.distanceToSquared(pl.pos) > 75 * 75;
    this._lodT = (this._lodT || 0) + dt;
    if (far && (this._lod = !this._lod)) return;
    const adt = far ? this._lodT : dt; this._lodT = 0;
    this.rig.animate(adt * Math.max(0.15, tm), {
      move: this.moveAmt, speed: this.curSpeed, grounded: this.grounded, action: anim === 'none' ? null : anim,
      actionT: this.actionT, power: this.isBoss ? (this.enraged ? 1 : 0.55) : 0.3, flying: false,
    });
    // stun / freeze visual
    if (this.stunned && Math.random() < 0.2) world.particles.burst({ pos: this.pos.clone().setY(this.pos.y + this.height + 0.2), count: 1, color: 0xffe080, speed: 1, life: 0.5, size: 0.4, shape: 1 });
    for (const [k, s] of this.status) {
      if (Math.random() < 0.08) {
        const c = { burn: 0xff6020, bleed: 0xff2040, poison: 0x60ff40, chill: 0x80d8ff, freeze: 0xd0f8ff, shock: 0xffe94a, corrode: 0xa060ff, melt: 0xff60d0, drain: 0x60ffd8, timeslow: 0xffd890, slowed: 0xffd890, fear: 0x9a6acd }[k];
        if (c) world.particles.burst({ pos: this.pos.clone().setY(this.pos.y + this.height * 0.6), count: 1, color: c, speed: 1.5, radius: this.radius, up: 1, life: 0.6, size: 0.45 * (this.isBoss ? 2 : 1) });
      }
      void s;
    }
  }
  _updateAttack() {
    const atk = this.T.attack;
    const world = this.world;
    // anime "glint" parry cue right before the strike
    if (!this.glinted && !this.structTarget && this.actionT > atk.hit - 0.22) {
      this.glinted = true;
      const tip = this.rig.weaponTip;
      const gp = tip ? tip.getWorldPosition(new THREE.Vector3()) : this.pos.clone().setY(this.pos.y + this.height * 0.8);
      world.particles.burst({ pos: gp, count: 2, color: 0xffffff, color2: 0xff4060, speed: 0.2, life: 0.35, size: 1.6 * (this.isBoss ? 2 : 1), shape: 1, sizeEnd: 0.4 });
      world.game.audio?.play('glint', { pos: this.pos, quiet: true });
    }
    if (!this.struck && this.actionT >= atk.hit) {
      this.struck = true; this.glinted = false;
      if (this.structTarget) { world.game.siege?.attackStructure(this, this.structTarget); this.structTarget = null; return; }
      const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
      if (this.T.ranged) {
        const tgt = this.target;
        if (tgt) {
          const n = this.isBoss ? 3 : 1;
          for (let i = 0; i < n; i++) world.game.caster.castBolt(this, this.T.ranged, this.atk * atk.dmg, tgt, { homing: this.isBoss, scale: this.isBoss ? 1.6 : 1 });
        }
        return;
      }
      const center = this.pos.clone().add(new THREE.Vector3(fx * this.radius * 0.8, 0, fz * this.radius * 0.8));
      if (atk.aoe) {
        world.fx.ring(center, 0xffa060, atk.aoe, 0.4);
        world.particles.burst({ pos: center, count: 20, color: 0x8a7a6a, speed: 8, up: 6, gravity: 18, life: 0.8, size: 0.5, shape: 3, additive: false });
        if (world.game.player.pos.distanceTo(this.pos) < 30) world.game.rig.addShake(0.35);
      } else {
        const tip = this.rig.weaponTip;
        const gp = tip ? tip.getWorldPosition(new THREE.Vector3()) : center.clone().setY(center.y + 1);
        world.particles.burst({ pos: gp, count: 8, color: 0xffffff, color2: 0xff8080, speed: 6, life: 0.25, size: 0.5, shape: 1 });
      }
      world.game.audio?.play('swing', { pos: this.pos, low: this.isBoss });
      for (const e of world.hostilesOf(this.team)) {
        const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (atk.aoe) {
          const cx = e.pos.x - center.x, cz = e.pos.z - center.z;
          if (Math.hypot(cx, cz) > atk.aoe + e.radius) continue;
        } else {
          if (d > atk.range + e.radius + this.radius * 0.5) continue;
          if (d > 0.5 && (dx * fx + dz * fz) / d < atk.arc) continue;
        }
        if (Math.abs(e.pos.y - this.pos.y) > 3 + this.height * 0.5) continue;
        world.damage(e, this.atk * atk.dmg, { source: this, melee: true, knockDir: new THREE.Vector3(dx / (d || 1), 0.25, dz / (d || 1)), knock: this.isBoss ? 12 : 5 });
      }
    }
  }
  dispose() { this.world.scene.remove(this.root); this.rig.dispose?.(); }
}
