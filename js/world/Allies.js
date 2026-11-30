import * as THREE from 'three';
import { Entity } from './Entity.js';
import { buildCharacter, MeshKit } from '../character/CharacterBuilder.js';
import { buildSlime } from './MonsterModels.js';
import { COMPANIONS } from '../character/Companions.js';
import { ELEMENTS } from '../skills/Elements.js';
import { SKILL_MAP } from '../skills/SkillDatabase.js';
import { RACES, HAIR_STYLES, HAIR_COLORS, EYE_COLORS, ARMOR_COLORS, CAPE_COLORS, RANDOM_NAMES } from '../character/CharacterData.js';
import { angleDamp, rand, pick, clamp, TAU, hexToCss } from '../core/utils.js';

const _v = new THREE.Vector3();
const HUMANOID_SUMMON = new Set(['shadow', 'soul', 'blood', 'holy', 'chaos', 'time']);

export function randomAppearance(seed, overrides = {}) {
  const raceKey = pick(Object.keys(RACES));
  const race = RACES[raceKey];
  return {
    race: raceKey, hairStyle: pick(Object.keys(HAIR_STYLES).filter((h) => h !== 'bald')), hairColor: pick(HAIR_COLORS), eyeColor: pick(EYE_COLORS),
    skinColor: pick(race.skins), horns: race.defaults.horns || (Math.random() < 0.1 ? pick(['ram', 'oni', 'unicorn']) : 'none'),
    wings: race.defaults.wings || 'none', halo: !!race.defaults.halo, scar: Math.random() < 0.2 ? pick(['eye', 'cheek', 'cross']) : 'none',
    armor: pick(['knight', 'samurai', 'leather', 'holy', 'ninja', 'casual', 'robe']), armorColor: pick(ARMOR_COLORS), trimColor: pick(['#e8c060', '#c0c8d8', '#ff7ab0', '#60d0ff']),
    cape: pick(['none', 'short', 'long', 'tattered', 'mantle']), capeColor: pick(CAPE_COLORS), weapon: pick(['sword', 'greatsword', 'katana', 'spear', 'staff', 'daggers']),
    seed, ...overrides,
  };
}

// ------------------------------------------------------------------------------------------------
// Summoned entity (spirit familiar or spectral warrior). Works for either team.
// ------------------------------------------------------------------------------------------------
export class Summon extends Entity {
  constructor(world, o) {
    const E = ELEMENTS[o.element];
    const humanoid = HUMANOID_SUMMON.has(o.element);
    super(world, { team: o.team, kind: 'summon', name: `${E.name} ${humanoid ? 'Knight' : 'Spirit'}`, hp: 120 * o.scale + (o.caster.maxHp || 100) * 0.3, atk: o.caster.atk || 10, speed: humanoid ? 7 : 8, radius: 0.5 * o.scale });
    this.o = o; this.E = E; this.element = o.element;
    this.life = o.life; this.humanoid = humanoid;
    this.owner = o.caster;
    this.scale = o.scale;
    this.atkCd = rand(0.2, 0.8);
    if (humanoid) {
      const dark = o.element === 'shadow' || o.element === 'chaos';
      this.rig = buildCharacter({
        race: 'human', skinColor: dark ? '#1a1024' : '#2a2438', hairStyle: pick(['spiky', 'wild', 'long', 'short']), hairColor: dark ? '#0a0610' : '#3a3050',
        eyeColor: hexToCss(E.color), armor: pick(['darklord', 'knight', 'samurai']), armorColor: dark ? '#120a1a' : '#2a2a3a', trimColor: hexToCss(E.color),
        cape: 'tattered', capeColor: '#0a0610', weapon: pick(['sword', 'greatsword', 'katana', 'spear']), aura: o.element, scale: 1.05 * o.scale, outline: true, seed: Math.random() * 1e5,
        horns: Math.random() < 0.4 ? 'demon' : 'none',
      });
      this.height = this.rig.height;
    } else {
      const root = new THREE.Group();
      const body = MeshKit.joint(root, 0, 1.6, 0);
      MeshKit.part(body, MeshKit.UNIT.oct, E.color, 0, 0, 0, 0.45, 0.7, 0.45, { glow: true, boost: 1.3 });
      MeshKit.part(body, MeshKit.UNIT.sphere, 0xffffff, 0, 0.1, 0.25, 0.08, 0.08, 0.08, { glow: true, boost: 2 });
      const ring = MeshKit.joint(body, 0, 0, 0);
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; MeshKit.part(ring, MeshKit.UNIT.oct, E.color2, Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9, 0.12, 0.28, 0.12, { glow: true }); }
      MeshKit.bake(root, false);
      body.scale.setScalar(o.scale);
      let t = 0;
      this.rig = { root, height: 2.2 * o.scale, animate: (dt) => { t += dt; body.position.y = 1.6 * o.scale + Math.sin(t * 3) * 0.2; ring.rotation.y += dt * 3; body.rotation.y += dt * 0.6; } };
      this.height = 2.2 * o.scale;
      this.flying = true;
    }
    this.root.add(this.rig.root);
    world.scene.add(this.root);
    this.pos.copy(o.pos);
    this.facing = o.caster.facing || 0;
    this.action = null; this.actionT = 0;
    this.spawnT = 0;
  }
  skillPower() { return 1; }
  update(dt) {
    const world = this.world;
    if (!this.alive) { this.removeMe = true; world.caster.emit(this.element, this.pos.clone().setY(this.pos.y + 1), 20, { speed: 5 }); return; }
    this.spawnT += dt;
    this.life -= dt;
    if (this.life <= 0 || (this.owner && !this.owner.alive && this.owner.team === 'enemy')) { this.alive = false; this.hp = 0; return; }
    const tm = this.timeMul, edt = dt * tm;
    this.atkCd -= edt;
    const tgt = world.nearestHostile(this.pos, this.team, 28, null, -1);
    let move = 0;
    const ownerPos = this.owner?.pos || this.pos;
    if (tgt) {
      const dx = tgt.pos.x - this.pos.x, dz = tgt.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 10, edt);
      const range = this.humanoid ? 2.2 + tgt.radius : 12;
      if (d > range) { this.pos.x += dx / d * this.speed * this.slowMul * edt; this.pos.z += dz / d * this.speed * this.slowMul * edt; move = 1; }
      else if (this.atkCd <= 0) {
        this.atkCd = this.humanoid ? 0.9 : 1.1;
        if (this.humanoid) {
          this.action = pick(['slash1', 'slash2', 'stab']); this.actionT = 0;
          world.caster.after(0.25, () => {
            if (!tgt.alive || !this.alive) return;
            world.damage(tgt, this.o.dmg * 0.35, { source: this.owner || this, element: this.element, status: this.E.status, knockDir: _v.set(dx / (d || 1), 0.2, dz / (d || 1)).clone(), knock: 4, mods: new Set(), summonHit: true });
            world.caster.emit(this.element, tgt.pos.clone().setY(tgt.pos.y + 1), 8, { speed: 6 });
          });
        } else {
          world.caster.castBolt(this, this.element, this.o.dmg * 0.4, tgt, { homing: true, speed: 26 });
        }
      }
    } else {
      // follow owner
      const dx = ownerPos.x - this.pos.x, dz = ownerPos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 4) { this.pos.x += dx / d * this.speed * edt; this.pos.z += dz / d * this.speed * edt; this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 6, edt); move = 1; }
      if (d > 60) this.pos.copy(ownerPos);
    }
    if (this.action) { this.actionT += edt / 0.5; if (this.actionT >= 1) this.action = null; }
    this.applyPhysics(dt);
    if (this.flying) this.pos.y = world.getHeight(this.pos.x, this.pos.z);
    this.root.rotation.y = this.facing;
    const fade = Math.min(1, this.spawnT / 0.3) * Math.min(1, this.life / 0.5);
    this.root.scale.setScalar(Math.max(0.01, fade));
    this.rig.animate(dt, { move, speed: move * this.speed, grounded: true, action: this.action, actionT: this.actionT, power: 0.8 });
    if (Math.random() < 0.15) world.caster.emit(this.element, this.pos.clone().setY(this.pos.y + this.height * 0.5), 1, { speed: 1, life: 0.6, size: 0.5, dark: false });
  }
  dispose() { this.world.scene.remove(this.root); this.rig.dispose?.(); }
}

// ------------------------------------------------------------------------------------------------
// Ally adventurer (guild squad member): follows the player, fights with melee + one skill.
// ------------------------------------------------------------------------------------------------
const ALLY_SKILLS = ['fire:arc:piercing', 'ice:barrage:homing', 'lightning:chain:multicast', 'holy:nova:lifesteal', 'wind:blink:homing', 'earth:meteor:shatter', 'nature:barrage:homing', 'plasma:beam:piercing', 'blood:arc:lifesteal', 'shadow:barrage:homing'];
export class Ally extends Entity {
  constructor(world, pos, idx = 0, opts = {}) {
    const app = opts.appearance || randomAppearance(Math.random() * 1e6);
    super(world, { team: 'player', kind: 'ally', name: opts.name || pick(RANDOM_NAMES), hp: 260 + world.game.player.level * 25, atk: 12 + world.game.player.level * 1.6, speed: 7.5, radius: 0.5 });
    this.rig = buildCharacter({ ...app, outline: true, aura: opts.aura || null });
    this.root.add(this.rig.root);
    this.height = this.rig.height;
    world.scene.add(this.root);
    this.pos.copy(pos);
    this.idx = idx;
    this.skill = SKILL_MAP.get(pick(ALLY_SKILLS));
    this.skillCd = rand(2, 6);
    this.atkCd = 0;
    this.action = null; this.actionT = 0;
    this.regen = 0;
  }
  skillPower(el) { return (this.atk / 14) * 0.8; }
  update(dt) {
    const world = this.world;
    if (!this.alive) {
      this.deadT += dt; this.rig.animate(dt, { dead: true });
      if (this.deadT > 3) this.removeMe = true;
      return;
    }
    const pl = world.game.player;
    const tm = this.timeMul, edt = dt * tm;
    this.atkCd -= edt; this.skillCd -= edt;
    const tgt = world.nearestHostile(pl.pos, 'player', 26, null, -1);
    let move = 0, sp = 0;
    if (tgt && tgt.pos.distanceTo(this.pos) < 40) {
      const dx = tgt.pos.x - this.pos.x, dz = tgt.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 10, edt);
      if (this.skillCd <= 0 && d < 18 && this.skill) {
        this.skillCd = rand(6, 10);
        this.action = this.skill.anim; this.actionT = 0;
        world.game.caster.cast(this.skill, this);
      } else if (d > 2.2 + tgt.radius) { sp = this.speed; this.pos.x += dx / d * sp * edt; this.pos.z += dz / d * sp * edt; move = 1; }
      else if (this.atkCd <= 0) {
        this.atkCd = 0.8;
        this.action = pick(['slash1', 'slash2', 'stab']); this.actionT = 0;
        world.caster.after(0.22, () => {
          if (tgt.alive && this.alive && tgt.pos.distanceTo(this.pos) < 4 + tgt.radius) world.damage(tgt, this.atk * 1.1, { source: this, melee: true, knockDir: new THREE.Vector3(dx / (d || 1), 0.2, dz / (d || 1)), knock: 4 });
        });
      }
    } else {
      // formation behind player
      const ang = pl.facing + Math.PI + (this.idx - 2) * 0.45;
      const tx = pl.pos.x + Math.sin(ang) * (3.5 + (this.idx % 2) * 1.5), tz = pl.pos.z + Math.cos(ang) * (3.5 + (this.idx % 2) * 1.5);
      const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 1.2) { sp = Math.min(this.speed * (d > 10 ? 1.6 : 1), d * 3); this.pos.x += dx / d * sp * edt; this.pos.z += dz / d * sp * edt; move = clamp(sp / this.speed, 0, 1); this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 8, edt); }
      else this.facing = angleDamp(this.facing, pl.facing, 4, edt);
      if (d > 80) this.pos.set(tx, world.getHeight(tx, tz), tz);
      this.regen += dt; if (this.regen > 1) { this.regen = 0; this.heal(this.maxHp * 0.02, true); }
    }
    if (this.action) { this.actionT += edt / 0.6; if (this.actionT >= 1) this.action = null; }
    this.applyPhysics(dt);
    this.root.rotation.y = this.facing;
    this.rig.animate(dt, { move, speed: sp, grounded: this.grounded, action: this.action, actionT: this.actionT, power: 0.2 });
  }
  dispose() { this.world.scene.remove(this.root); this.rig.dispose?.(); }
}

// ------------------------------------------------------------------------------------------------
// Neutral villager / king / guild NPCs with unique procedural looks and flavour dialogue.
// ------------------------------------------------------------------------------------------------
const LINES = [
  'Another hero summoned from another world? The goddess must be desperate…',
  'They say a Demon General commands the legion camps of Netheris.',
  'The Adventurer Guild pays well for slime cores!',
  'Did you see that light last night? A Domain Expansion, I swear!',
  'My grandfather was summoned too. He invented mayonnaise here.',
  'When the Blood Moon rises, the demon legions march. Lock your doors.',
  'An Ancient Dragon sleeps on Crimson Peak in Valkorath. Don\'t wake it.',
  'The elves of Sylvanor pray at shrines that float in the sky.',
  'Status Open! …Ah, nothing happens when I do it.',
  'The frontier to the south-west is unclaimed. Someone should found a kingdom there!',
];
const RULERS = {
  aurelia: { name: 'King Aldric IV', app: { race: 'human', armor: 'holy', armorColor: '#8a1c3c', trimColor: '#ffd36a', cape: 'mantle', capeColor: '#a01830', hairStyle: 'long', hairColor: '#e8e8f0', weapon: 'sword', scale: 1.08 } },
  sylvanor: { name: 'High Queen Elowyn', app: { race: 'highelf', armor: 'robe', armorColor: '#e8f4f0', trimColor: '#60ffd8', cape: 'long', capeColor: '#2a8a6a', hairStyle: 'hime', hairColor: '#f8f8ff', weapon: 'staff', halo: true, scale: 1.1 } },
  valkorath: { name: 'Forge-Emperor Brakka', app: { race: 'dwarf', armor: 'samurai', armorColor: '#5a3a2a', trimColor: '#ff8040', cape: 'mantle', capeColor: '#3a1a10', hairStyle: 'wild', hairColor: '#e05020', weapon: 'greatsword', scale: 1.15 } },
  netheris: { name: 'Demon Lord Vaelthrax (projection)', app: { race: 'demonkin', armor: 'darklord', armorColor: '#100810', trimColor: '#ff2040', cape: 'tattered', capeColor: '#200008', hairStyle: 'wild', hairColor: '#f0f0ff', horns: 'demon', wings: 'demon', weapon: 'scythe', aura: 'chaos', scale: 2.0, eyeColor: '#ff2040' } },
};
export class NPC extends Entity {
  constructor(world, pos, role = 'villager', opts = {}) {
    let app = randomAppearance(Math.random() * 1e6, { weapon: 'none', cape: Math.random() < 0.3 ? 'short' : 'none', armor: pick(['casual', 'robe', 'leather']) });
    let name = pick(RANDOM_NAMES);
    let line = pick(LINES);
    if (role === 'king') role = 'ruler', opts.region = 'aurelia';
    if (role === 'ruler') { const R = RULERS[opts.region]; app = { ...app, horns: 'none', wings: 'none', halo: false, ...R.app }; name = R.name; line = ''; }
    else if (role === 'guild') { app = { ...app, armor: 'casual', armorColor: '#3a2a5a', hairStyle: pick(['twintails', 'ponytail', 'bob']), weapon: 'none' }; name = 'Guild Clerk ' + name; }
    else if (role === 'merchant') { app = { ...app, armor: 'casual', armorColor: '#8a6a2a', cape: 'short', capeColor: '#c08030' }; name = 'Merchant ' + name; }
    else if (role === 'blacksmith') { app = { ...app, armor: 'leather', armorColor: '#3a2a22', bulk: 1.25, weapon: 'axe' }; name = 'Smith ' + name; }
    else if (role === 'alchemist') { app = { ...app, armor: 'robe', armorColor: '#3a6a5a', weapon: 'staff' }; name = 'Alchemist ' + name; }
    else if (role === 'companion') { const C = COMPANIONS[opts.companion]; app = C.app || app; name = C.name; }
    if (opts.app) app = { ...app, ...opts.app };
    super(world, { team: 'neutral', kind: 'npc', name, hp: 999, radius: 0.45 });
    this.role = role; this.opts = opts; this.companionKey = opts.companion;
    if (role === 'guild' && !world.guildClerk) world.guildClerk = this;
    const C = role === 'companion' ? COMPANIONS[opts.companion] : null;
    this.rig = C?.monster === 'slime' ? buildSlime(0x7ad8ff, 1.3, 0xc070ff) : buildCharacter({ ...app, outline: true });
    this.root.add(this.rig.root);
    world.scene.add(this.root);
    this.pos.copy(pos); this.home = pos.clone();
    this.height = this.rig.height || 1.8;
    this.wander = null; this.t = rand(0, 4);
    this.line = line;
    this.invuln = 1e9;
    this.static = opts.static || role !== 'villager';
    world.interactables.push({ pos: this.pos, r: 4, label: `Talk to ${name}`, kind: 'npc', npc: this, cond: () => !this.removeMe, action: () => world.game.ui.dialog.npc(this) });
  }
  update(dt) {
    this.t -= dt;
    let move = 0, sp = 0;
    if (!this.static) {
      if (this.t <= 0) { this.t = rand(4, 10); const a = rand(0, TAU), r = rand(0, 10); this.wander = this.home.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
      if (this.wander) {
        const dx = this.wander.x - this.pos.x, dz = this.wander.z - this.pos.z, d = Math.hypot(dx, dz);
        if (d > 0.8) { sp = 1.8; this.pos.x += dx / d * sp * dt; this.pos.z += dz / d * sp * dt; move = 0.35; this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 4, dt); }
      }
    }
    const pl = this.world.game.player;
    const near = pl && pl.pos.distanceToSquared(this.pos) < 25;
    if (near) { move = 0; sp = 0; this.facing = angleDamp(this.facing, Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z), 5, dt); }
    if (!near && pl && pl.pos.distanceToSquared(this.pos) > 160 * 160) { this.root.visible = false; return; }
    this.root.visible = true;
    if (this.opts.y === undefined) this.applyPhysics(dt);
    this.root.rotation.y = this.facing;
    this.rig.animate(dt, { move, speed: sp, grounded: true });
  }
  dispose() { this.world.scene.remove(this.root); this.rig.dispose?.(); }
}
