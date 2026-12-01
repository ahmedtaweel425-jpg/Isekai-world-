import { isZero, slotCount, SLOT_LEVELS, CLASS_SKILL_LEVELS, ULT_LEVEL } from '../core/Progression.js';
import * as THREE from 'three';
import { Entity } from '../world/Entity.js';
import { buildCharacter } from './CharacterBuilder.js';
import { buildPetModel, PET_INFO } from './Companions.js';
import { CIRCLES } from '../world/Regions.js';
import { RACES, CLASSES } from './CharacterData.js';
import { SKILL_MAP, SKILLS, PASSIVE_MAP, UNIQUE_SKILLS } from '../skills/SkillDatabase.js';
import { ELEMENTS } from '../skills/Elements.js';
import { bus } from '../core/EventBus.js';
import { clamp, angleDamp, rand, pick } from '../core/utils.js';

const COMBO = [
  { anim: 'slash1', dur: 0.42, hit: 0.42, mul: 1.0, arc: 0.25, lunge: 6 },
  { anim: 'slash2', dur: 0.42, hit: 0.42, mul: 1.1, arc: 0.0, lunge: 6 },
  { anim: 'slash3', dur: 0.62, hit: 0.5, mul: 1.7, arc: 0.1, lunge: 9, heavy: true },
];
const REACH = { sword: 3.0, greatsword: 3.8, katana: 3.3, daggers: 2.5, spear: 4.2, scythe: 3.9, staff: 2.8, bow: 2.8, hammer: 3.6 };
const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3();

export class Player extends Entity {
  constructor(world, state) {
    super(world, { team: 'player', kind: 'player', name: state.profile.name, hp: 100, radius: 0.5 });
    this.state = state;
    this.profile = state.profile;
    this.progress = state.progress;
    this.cooldowns = new Map();
    this.mp = 100; this.maxMp = 100; this.st = 100; this.maxSt = 100;
    this.ult = 0;
    this.action = null; this.actionT = 0; this.actionDur = 0; this.actionData = null;
    this.comboIdx = 0; this.comboTimer = 0; this.bufferedAttack = false;
    this.dashT = 0; this.dashDir = new THREE.Vector3();
    this.parryT = 0; this.parryCd = 0;
    this.channel = 0;
    this.lockTarget = null; this.aimTarget = null;
    this.flyingMode = false;
    this.deadTimer = 0;
    this.sprinting = false;
    this.passive = {};
    this.trailT = 0;
    this.moveAmt = 0; this.curSpeed = 0;
    world.scene.add(this.root);
    this.rebuild();
    this.ensureStarterSkills();
    this.recalc(true);
  }
  get level() { return this.progress ? this.progress.level : 1; }
  set level(v) { /* derived from progress */ }
  get cls() { return CLASSES[this.profile.classId] || CLASSES.swordsman; }
  get race() { return RACES[this.profile.race] || RACES.human; }
  get creative() { return this.state.creative; }
  get copts() { return this.state.creativeOpts; }
  get godMode() { return this.creative && this.copts.infinite; }
  auraElement() { const a = this.profile.aura; return a === 'none' ? null : a === 'auto' || !a ? this.cls.element : a; }

  rebuild() {
    if (this.rig) { this.root.remove(this.rig.root); this.rig.dispose(); }
    const p = this.profile;
    const inv = this.world.game.inventory;
    const wpn = inv?.equipped('weapon'), chest = inv?.equipped('chest');
    this.weaponType = wpn ? wpn.sub : this.cls.weapon;
    this.weaponEvo = wpn ? wpn.evo : 0;
    this.rig = buildCharacter({
      race: p.race, hairStyle: p.hairStyle, hairColor: p.hairColor, eyeColor: p.eyeColor, skinColor: p.skinColor, horns: p.horns, wings: p.wings,
      halo: p.halo, scar: p.scar, armor: chest?.style || p.armor, armorColor: p.armorColor, trimColor: wpn?.evo ? '#ffd36a' : p.trimColor, cape: p.cape, capeColor: p.capeColor,
      weapon: this.weaponType, weaponScale: 1 + (wpn ? wpn.tier * 0.05 + wpn.evo * 0.14 : 0), aura: (wpn?.element) || this.auraElement(), outline: this.world.game.renderer.q.outline, seed: p.name,
    });
    this.rig.setOutline(this.world.game.renderer.q.outline);
    this.root.add(this.rig.root);
    this.height = this.rig.height;
    this.name = p.name;
    if (this.mounted) { const m = this.mounted; this.mounted = null; this.mountRig = null; this.toggleMount(m); }
  }
  onEquipChanged() { this.rebuild(); this.recalc(); }
  ensureStarterSkills() {
    const pr = this.progress;
    if (isZero(this.state)) {
      // Story mode: only the class skills earned so far (the first one at Lv 1), ultimate from Lv 10.
      CLASS_SKILL_LEVELS.forEach((l, i) => { if (pr.level >= l && this.cls.skills[i]) this.learn(this.cls.skills[i], true); });
      if (pr.level >= ULT_LEVEL) { this.learn(this.cls.ultimate, true); if (!pr.ultimate) pr.ultimate = this.cls.ultimate; }
      if (!pr.active.some(Boolean)) pr.active[0] = this.cls.skills[0];
      return;
    }
    const set = new Set(pr.unlocked);
    for (const id of this.cls.skills) set.add(id);
    set.add(this.cls.ultimate);
    pr.unlocked = [...set];
    if (!pr.active.some(Boolean)) pr.active = this.cls.skills.slice(0, 6);
    if (!pr.ultimate) pr.ultimate = this.cls.ultimate;
  }
  levelMilestones(L) {
    const pr = this.progress;
    const si = SLOT_LEVELS.indexOf(L);
    if (si > 0) bus.emit('toast', { text: `🔓 Skill slot ${si + 1} unlocked!`, cls: 'levelup' });
    const ci = CLASS_SKILL_LEVELS.indexOf(L);
    if (ci > 0 && this.cls.skills[ci]) {
      const id = this.cls.skills[ci];
      this.learn(id);
    }
    // fill any free unlocked slot with learned class skills, in order
    const n = slotCount(this.state);
    for (const id of this.cls.skills) {
      if (!pr.unlocked.includes(id) || pr.active.includes(id)) continue;
      const free = pr.active.findIndex((x, i) => i < n && !x);
      if (free < 0) break;
      pr.active[free] = id;
    }
    if (L === ULT_LEVEL) {
      this.learn(this.cls.ultimate, true);
      if (!pr.ultimate) pr.ultimate = this.cls.ultimate;
      bus.emit('toast', { text: `★ Ultimate awakened: ${SKILL_MAP.get(this.cls.ultimate)?.name || 'Ultimate'}!`, cls: 'levelup' });
    }
  }
  isUnlocked(skill) { return this.creative || this.progress.unlocked.includes(skill.id); }
  learn(id, quiet = false) {
    if (this.progress.unlocked.includes(id)) return false;
    this.progress.unlocked.push(id);
    const s = SKILL_MAP.get(id);
    if (!quiet && s) bus.emit('toast', { text: `📖 New skill learned: ${s.name}`, color: '#' + ELEMENTS[s.element].color.toString(16).padStart(6, '0') });
    return true;
  }
  learnRandomSkill(n = 1, source = null) {
    const el = this.cls.element;
    for (let i = 0; i < n; i++) {
      if (source?.isBoss && Math.random() < 0.6) {
        const u = UNIQUE_SKILLS.filter((s) => !this.progress.unlocked.includes(s.id));
        if (u.length) { this.learn(pick(u).id); continue; }
      }
      const pool = SKILLS.filter((s) => !s.unique && s.level <= this.level + 2 && !this.progress.unlocked.includes(s.id));
      if (!pool.length) return;
      const pref = pool.filter((s) => s.element === el || this.race.affinity?.includes(s.element));
      this.learn(pick(pref.length && Math.random() < 0.5 ? pref : pool).id);
    }
  }

  // ------------------------------------------------------------------ stats
  recalc(fill = false) {
    const c = this.cls.stats, r = this.race.stats, L = this.level;
    const P = { hpMul: 0, mpMul: 0, regenMul: 0, spdMul: 0, lifesteal: 0, crit: 0, cdr: 0, berserk: 0, defMul: 0, stMul: 0, stRegen: 0, ultGain: 0, manaCost: 0, thorns: 0, melee: 0, parryWin: 0, parryMana: 0, gold: 0, xp: 0, hpRegen: 0, echo: 0, statusAll: 0, boss: 0, manaOnHit: 0, dashIframe: 0, dashTrail: false, summon: 0, aura: 0, dashCost: 0, elem: {}, statusPower: {} };
    for (const id of this.progress.passive) {
      const p = PASSIVE_MAP.get(id); if (!p) continue;
      for (const [k, v] of Object.entries(p.mods)) {
        if (k === 'elem' || k === 'statusPower') for (const [e, x] of Object.entries(v)) P[k][e] = (P[k][e] || 0) + x;
        else if (typeof v === 'boolean') P[k] = v; else P[k] += v;
      }
    }
    this.passive = P;
    const hpFrac = this.maxHp ? this.hp / this.maxHp : 1, mpFrac = this.maxMp ? this.mp / this.maxMp : 1;
    this.maxHp = Math.round((c.hp + r.hp + L * 16) * (1 + P.hpMul));
    this.maxMp = Math.round((c.mp + r.mp + L * 6) * (1 + P.mpMul));
    this.maxSt = Math.round(100 * (1 + P.stMul));
    this.atk = (c.atk + L * 1.9) * (1 + r.atk);
    this.def = L * 1.2 + (this.profile.armor === 'knight' || this.profile.armor === 'holy' || this.profile.armor === 'darklord' ? 10 : this.profile.armor === 'samurai' ? 7 : 3);
    this.speed = 8.2 * c.spd * (1 + r.spd + P.spdMul);
    const dv = this.world.game.divine?.mods() || {};
    this.maxHp = Math.round(this.maxHp * (1 + (dv.hp || 0))); this.maxMp = Math.round(this.maxMp * (1 + (dv.mp || 0))); this.speed *= 1 + (dv.spd || 0);
    this.divineDmg = dv.dmg || 0; this.divineDef = dv.def || 0;
    const eq = this.world.game.inventory?.totals();
    if (eq) {
      this.maxHp += eq.hp; this.maxMp += eq.mp; this.atk += eq.atk; this.def += eq.def;
      P.crit += eq.crit; this.speed *= 1 + eq.spd; this.equipSkill = eq.elemBonus || 0;
    }
    if (fill) { this.hp = this.maxHp; this.mp = this.maxMp; this.st = this.maxSt; }
    else { this.hp = Math.min(this.maxHp, Math.round(this.maxHp * hpFrac)); this.mp = this.maxMp * mpFrac; }
  }
  skillPower(el) {
    const aff = this.race.affinity?.includes(el) ? 0.15 : 0;
    const berserk = this.passive.berserk ? this.passive.berserk * (1 - this.hp / this.maxHp) : 0;
    const kb = this.world.game.kingdom?.bonuses?.() || {};
    const buff = this.world.game.inventory?.buffs.might ? 0.3 : 0;
    return (this.atk / 14) * (1 + (this.passive.elem[el] || 0) + aff + berserk + (kb.skillDmg || 0) + (this.equipSkill || 0) + buff + (this.divineDmg || 0));
  }
  statusPower(el) { return 1 + (this.passive.statusAll || 0) + (this.passive.statusPower[el] || 0); }
  outgoing(dmg, target, o) {
    let crit = Math.random() < 0.08 + this.passive.crit;
    if (crit) dmg *= 1.8;
    if (target.isBoss) dmg *= 1 + this.passive.boss;
    dmg *= 1 + (o.melee ? this.divineDmg || 0 : 0);
    if (o.melee) dmg *= 1 + this.passive.melee + (this.world.game.inventory?.buffs.might ? 0.3 : 0);
    if (this.passive.aura) dmg *= 1 + this.passive.aura;
    if (this.creative && this.copts.oneHit) dmg *= 100;
    return { dmg, crit };
  }
  incoming(dmg, src, o) {
    dmg *= 1 - this.passive.defMul;
    if (this.world.game.inventory?.buffs.iron) dmg *= 0.7;
    dmg *= 1 - (this.divineDef || 0);
    if (this.passive.thorns && o.melee && src?.alive) this.world.damage(src, dmg * this.passive.thorns, { source: this, noStatus: true, color: '#ffb0b0' });
    if (dmg > 0) { this.world.game.rig.addShake(Math.min(0.35, dmg / this.maxHp * 2)); bus.emit('player:hurt', dmg); }
    return dmg;
  }
  onDealtDamage(dmg, target, o) {
    if (target.team === 'enemy') {
      this.ult = Math.min(100, this.ult + (o.melee ? 2.2 : 0.6 + dmg * 0.01) * (1 + this.passive.ultGain));
      if (this.passive.manaOnHit) this.gainMana(this.passive.manaOnHit);
    }
  }
  gainMana(v) { this.mp = Math.min(this.maxMp, this.mp + v); }
  addGold(v, quiet = false) { const dv = this.world.game.divine?.mods() || {}; this.progress.gold += Math.round(v * (1 + (this.passive.gold || 0) + (dv.gold || 0) + (dv.diffXp || 0))); if (!quiet) bus.emit('gold', v); }
  addXp(v) {
    const pr = this.progress;
    pr.xp += Math.round(v * (1 + (this.race.stats.xp || 0) + (this.passive.xp || 0) + (this.world.game.kingdom?.bonuses?.().xp || 0) + (this.world.game.divine?.mods().xp || 0) + (this.world.game.divine?.mods().diffXp || 0)));
    let leveled = false;
    while (pr.xp >= this.state.xpToNext(pr.level)) {
      pr.xp -= this.state.xpToNext(pr.level);
      pr.level++; leveled = true;
      if (isZero(this.state)) this.levelMilestones(pr.level); else this.learnRandomSkill(1);
    }
    if (leveled) {
      this.recalc(true);
      this.world.fx.pillar(this.pos, 0xffd36a, 1.6, 30, 1.2);
      this.world.fx.ring(this.pos, 0xffd36a, 8, 0.8);
      this.world.particles.burst({ pos: this.pos.clone().setY(this.pos.y + 1), count: 40, color: 0xffd36a, color2: 0xffffff, speed: 8, up: 4, life: 1.2, size: 0.6, shape: 1 });
      this.world.game.audio?.play('levelup');
      bus.emit('toast', { text: `✦ LEVEL UP! Lv.${pr.level} ✦`, cls: 'levelup' });
    }
  }

  // ------------------------------------------------------------------ combat hooks
  tryParry(src, o) {
    if (this.parryT <= 0 || !src) return false;
    this.parryT = 0;
    const fx = this.world.fx;
    const pos = this.pos.clone().setY(this.pos.y + 1.2);
    fx.flash(pos, 0xfff0a0, 2.4, 0.25);
    fx.ring(this.pos, 0xffffff, 6, 0.4);
    this.world.particles.burst({ pos, count: 30, color: 0xffffff, color2: 0xffd36a, speed: 12, life: 0.4, size: 0.6, shape: 1 });
    fx.hitStop(0.12, 0.02); fx.slowMo(0.7, 0.3);
    this.world.game.rig.addShake(0.3); this.world.game.rig.kickFov(6);
    this.world.game.audio?.play('parry');
    this.invuln = Math.max(this.invuln, 0.4);
    this.ult = Math.min(100, this.ult + 15);
    this.st = Math.min(this.maxSt, this.st + 25);
    if (this.passive.parryMana) this.gainMana(this.passive.parryMana);
    if (src.stagger && src.team === 'enemy' && o.melee) {
      src.stagger(1.6);
      this.world.damage(src, this.atk * 2.2, { source: this, melee: true, element: this.cls.element, knockDir: _v.set(src.pos.x - this.pos.x, 0.3, src.pos.z - this.pos.z).normalize().clone(), knock: 8 });
    }
    bus.emit('toast', { text: '⚔ PERFECT PARRY!', cls: 'levelup' });
    return true;
  }
  onDeath() {
    const g0 = this.world.game;
    if (g0.tournament?.onPlayerDown()) return;
    if (g0.expansion?.onPlayerDeath(this)) return;   // Chrono Regression
    if (g0.divine?.tryPhoenix()) {
      this.alive = true; this.hp = this.maxHp * 0.5; this.invuln = 3;
      this.world.fx.pillar(this.pos, 0xff8030, 3, 40, 1.5);
      bus.emit('toast', { text: '🔥 Phoenix Soul — the goddess returns you to life!', cls: 'levelup' });
      return;
    }
    const inv = this.world.game.inventory;
    if (inv?.count('phoenix') > 0) {
      inv.remove('phoenix', 1);
      this.alive = true; this.hp = this.maxHp * 0.6; this.invuln = 3;
      this.world.fx.pillar(this.pos, 0xff8030, 3, 40, 1.5); this.world.fx.ring(this.pos, 0xff8030, 10, 0.8);
      this.world.game.audio?.play('levelup');
      bus.emit('toast', { text: '🔥 The Phoenix Feather blazes — you rise again!', cls: 'levelup' });
      return;
    }
    this.deadTimer = 3.5;
    this.action = null;
    this.world.game.audio?.play('death');
    bus.emit('toast', { text: '💀 You have fallen… Returning to the village.', cls: 'levelup' });
  }
  respawn() {
    this.alive = true;
    this.recalc(true);
    this.status.clear();
    const K = this.world.game.kingdom;
    if (this.world.game.dungeon?.active) this.world.game.dungeon.exit(true);
    const home = K?.founded ? { x: K.center.x, z: K.center.z + 20 } : { x: CIRCLES[0].x + 4, z: CIRCLES[0].z + 6 };
    this.pos.set(home.x, this.world.getHeight(home.x, home.z), home.z);
    this.vel.set(0, 0, 0);
    this.progress.gold = Math.floor(this.progress.gold * 0.9);
    this.invuln = 3;
  }

  forceAction(name, dur) { this.action = name; this.actionT = 0; this.actionDur = dur; this.actionData = null; }
  startAttack() {
    const step = COMBO[this.comboIdx];
    this.action = step.anim; this.actionT = 0; this.actionDur = step.dur / (this.cls.stats.spd); this.actionData = { step, struck: false, ranged: this.weaponType === 'staff' };
    // soft target facing
    const t = this.lockTarget?.alive ? this.lockTarget : this.world.nearestHostile(this.pos, 'player', 7, null, -1);
    if (t) this.facing = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    const f = _f.set(Math.sin(this.facing), 0, Math.cos(this.facing));
    if (!this.actionData.ranged) { this.vel.x += f.x * step.lunge; this.vel.z += f.z * step.lunge; }
    this.world.game.audio?.play('swing', { element: this.cls.element, heavy: step.heavy });
    this.comboIdx = (this.comboIdx + 1) % COMBO.length;
    this.comboTimer = this.actionDur + 0.55;
  }
  resolveAttack() {
    const d = this.actionData, step = d.step;
    const w = this.world;
    const f = _f.set(Math.sin(this.facing), 0, Math.cos(this.facing));
    if (d.ranged) {
      const t = this.lockTarget?.alive ? this.lockTarget : w.nearestHostile(this.pos, 'player', 30, f, 0.5);
      for (let i = 0; i < (step.heavy ? 3 : 1); i++) w.caster.castBolt(this, this.cls.element, this.atk * step.mul * 1.15, t, { homing: true, speed: 30, scale: step.heavy ? 1.4 : 1 });
      return;
    }
    const reach = (REACH[this.weaponType] || 3) * (step.heavy ? 1.15 : 1) * (this.mounted ? 1.3 : 1);
    let hits = 0;
    for (const e of w.hostilesOf('player')) {
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach + e.radius) continue;
      if (dist > 0.6 && (dx * f.x + dz * f.z) / dist < step.arc - 0.1) continue;
      if (Math.abs(e.pos.y - this.pos.y) > 2.5 + e.height * 0.5) continue;
      hits++;
      w.damage(e, this.atk * step.mul, {
        source: this, melee: true, element: step.heavy ? this.cls.element : null, status: step.heavy ? ELEMENTS[this.cls.element].status : null,
        knockDir: _v.set(dx / (dist || 1), step.heavy ? 0.5 : 0.1, dz / (dist || 1)).clone(), knock: step.heavy ? 9 : 4,
        hitPos: e.pos.clone().setY(e.pos.y + e.height * 0.5),
      });
    }
    // slash arc flash
    const el = ELEMENTS[this.cls.element];
    const c = this.pos.clone().addScaledVector(f, reach * 0.6); c.y += 1.1;
    w.particles.burst({ pos: c, count: Math.round(12 * (this.world.game.particleMul || 1)), color: 0xffffff, color2: el.color, speed: 6, radius: reach * 0.4, life: 0.25, size: 0.5, shape: 1 });
    if (step.heavy) { w.fx.ring(this.pos, el.color, reach + 1, 0.3); this.world.game.rig.addShake(0.15); }
    if (hits) this.world.game.rig.addShake(0.08 + hits * 0.02);
  }
  castSlot(i) {
    if (i >= slotCount(this.state)) { bus.emit('toast', { text: `🔒 Skill slot ${i + 1} unlocks at Lv ${SLOT_LEVELS[i] ?? '?'}` }); return; }
    const id = this.progress.active[i];
    const skill = id && SKILL_MAP.get(id);
    if (!skill) { bus.emit('toast', { text: 'Empty skill slot — open the Grimoire (G) to bind skills.' }); return; }
    this.castSkill(skill);
  }
  castSkill(skill, isUlt = false) {
    if (!this.alive) return false;
    const cd = this.cooldowns.get(skill.id) || 0;
    if (cd > 0 && !(this.creative && this.copts.infinite)) { this.world.game.audio?.play('deny'); return false; }
    const cost = skill.mana * (1 + (this.passive.manaCost || 0));
    if (!this.godMode && this.mp < cost && !isUlt) { bus.emit('toast', { text: 'Not enough mana!' }); this.world.game.audio?.play('deny'); return false; }
    if (!this.godMode && !isUlt) this.mp -= cost;
    this.cooldowns.set(skill.id, (this.godMode ? Math.min(0.35, skill.cd) : skill.cd * (1 - (this.passive.cdr || 0))));
    this.action = skill.anim || 'cast'; this.actionT = 0; this.actionDur = 0.55; this.actionData = null;
    if (this.lockTarget?.alive) this.facing = Math.atan2(this.lockTarget.pos.x - this.pos.x, this.lockTarget.pos.z - this.pos.z);
    else { const t = this.world.nearestHostile(this.pos, 'player', 30, _f.set(Math.sin(this.facing), 0, Math.cos(this.facing)), 0.6); this.aimTarget = t; }
    this.world.caster.cast(skill, this, { power: isUlt ? 1.25 : 1 });
    if (this.passive.echo && Math.random() < this.passive.echo) this.world.caster.after(0.5, () => this.world.caster.cast(skill, this));
    bus.emit('skill:cast', { skill, ult: isUlt });
    return true;
  }
  castUltimate() {
    if (isZero(this.state) && !this.progress.ultimate) { bus.emit('toast', { text: `🔒 Your Ultimate awakens at Lv ${ULT_LEVEL}` }); return; }
    if (this.ult < 100 && !this.godMode) { bus.emit('toast', { text: `Ultimate charging… ${Math.floor(this.ult)}%` }); return; }
    const skill = SKILL_MAP.get(this.progress.ultimate) || SKILL_MAP.get(this.cls.ultimate);
    if (!skill) return;
    this.cooldowns.delete(skill.id);
    if (this.castSkill(skill, true)) this.ult = 0;
  }
  cycleLock() {
    const w = this.world;
    const cam = w.game.rig.forward(_f);
    const cands = w.hostilesOf('player').filter((e) => e.pos.distanceToSquared(this.pos) < 45 * 45)
      .map((e) => { const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1; return { e, s: d * (1.6 - (dx * cam.x + dz * cam.z) / d) - (e.isBoss ? 25 : 0) }; })
      .sort((a, b) => a.s - b.s).map((c) => c.e);
    if (!cands.length) { this.lockTarget = null; return; }
    if (!this.lockTarget) { this.lockTarget = cands[0]; return; }
    const i = cands.indexOf(this.lockTarget);
    this.lockTarget = i === -1 ? cands[0] : (i + 1 < cands.length ? cands[i + 1] : null);
    if (this.lockTarget) w.game.audio?.play('ui');
  }

  // ------------------------------------------------------------------ main update
  update(dt) {
    const game = this.world.game;
    const input = game.input;
    const rig = game.rig;
    if (!this.alive) {
      this.deadTimer -= dt;
      this.rig.animate(dt, { dead: true, move: 0, speed: 0, grounded: true });
      if (this.deadTimer <= 0) this.respawn();
      return;
    }
    if (this.creative && this.copts.infinite) { this.hp = this.maxHp; this.mp = this.maxMp; this.st = this.maxSt; this.ult = 100; if (this.progress.gold < 999999) this.progress.gold = 999999; }
    this.flyingMode = (this.creative && this.copts.flight) || (this.mounted && this.mountInfo.kind === 'fly');
    this.flying = this.flyingMode;
    const playing = game.mode === 'play';
    const P = this.passive;
    // timers
    for (const [k, v] of this.cooldowns) { if (v <= dt) this.cooldowns.delete(k); else this.cooldowns.set(k, v - dt); }
    this.parryT -= dt; this.parryCd -= dt; this.comboTimer -= dt; this.channel -= dt;
    if (this.comboTimer <= 0) this.comboIdx = 0;
    if (this.hurtT > 0) this.hurtT -= dt;
    // regen
    this.mp = Math.min(this.maxMp, this.mp + this.maxMp * 0.035 * (1 + P.regenMul) * dt);
    if (!this.sprinting && this.dashT <= 0) this.st = Math.min(this.maxSt, this.st + 28 * (1 + P.stRegen) * dt);
    if (P.hpRegen) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * P.hpRegen * dt);

    const stunned = this.stunned;
    const mv = playing && !stunned ? input.moveVector() : { x: 0, y: 0 };
    const camF = rig.forward(_f), camR = rig.right(_r);
    const want = _v.set(camR.x * mv.x + camF.x * mv.y, 0, camR.z * mv.x + camF.z * mv.y);
    const mlen = Math.min(1, want.length());
    if (mlen > 0.01) want.normalize();

    if (playing && !stunned) {
      if (input.pressed('lock')) this.cycleLock();
      if (input.pressed('parry') && this.parryCd <= 0) {
        this.parryT = 0.26 * (1 + P.parryWin); this.parryCd = 0.55;
        this.forceAction('parry', 0.4);
        game.audio?.play('guard');
      }
      if (input.pressed('dash') && this.dashT <= 0) {
        const cost = 22 * (1 + P.dashCost);
        if (this.st >= cost || this.godMode) {
          this.st -= cost;
          this.dashT = 0.2;
          this.invuln = Math.max(this.invuln, 0.32 * (1 + P.dashIframe));
          this.dashDir.copy(mlen > 0.01 ? want : _f.set(Math.sin(this.facing), 0, Math.cos(this.facing)));
          this.facing = Math.atan2(this.dashDir.x, this.dashDir.z);
          this.forceAction('dash', 0.25);
          game.audio?.play('dash', { element: this.cls.element });
          rig.kickFov(5);
        }
      }
      if (input.pressed('attack')) {
        if (!this.action || (this.actionData && this.actionT > 0.55) || this.action?.startsWith?.('dash')) this.startAttack();
        else this.bufferedAttack = true;
      }
      for (let i = 0; i < 6; i++) if (input.pressed('skill' + (i + 1))) this.castSlot(i);
      if (input.pressed('ult')) this.castUltimate();
      if (input.pressed('jump') && !this.flyingMode && this.grounded) { this.vel.y = 11; this.grounded = false; game.audio?.play('jump'); }
      if (input.pressed('fly') && this.creative) { this.copts.flight = !this.copts.flight; bus.emit('toast', { text: this.copts.flight ? '🕊 Flight ON (Space up / Ctrl down)' : 'Flight OFF' }); bus.emit('creative:changed'); }
      if (input.pressed('interact')) this.interact();
      if (input.pressed('tame')) this.tame();
      if (input.pressed('mount')) this.toggleMount();
      if (input.pressed('potion')) this.world.game.inventory.quickPotion();
    }
    // action progression
    if (this.action) {
      this.actionT += dt / this.actionDur;
      if (this.actionData && !this.actionData.struck && this.actionT >= this.actionData.step.hit) { this.actionData.struck = true; this.resolveAttack(); }
      if (this.actionData && this.actionT > 0.25 && this.actionT < 0.65 && this.rig.weaponTip && !this.actionData.ranged) {
        const tp = this.rig.weaponTip.getWorldPosition(new THREE.Vector3());
        const el = ELEMENTS[this.cls.element];
        this.world.particles.burst({ pos: tp, count: 2, color: el.color, color2: 0xffffff, speed: 0.5, life: 0.22, size: 0.55, shape: 0 });
      }
      if (this.actionT >= 1) {
        this.action = null; this.actionData = null;
        if (this.bufferedAttack) { this.bufferedAttack = false; this.startAttack(); }
      }
    }
    if (this.channel > 0 && !this.action) { this.action = 'cast'; this.actionT = 0.5; this.actionDur = 10; }
    if (this.channel <= 0 && this.action === 'cast' && this.actionDur === 10) this.action = null;

    // movement
    const sprintHeld = input.isDown('dash') && mlen > 0.1;
    this.sprinting = sprintHeld && this.dashT <= 0 && (this.st > 1 || this.godMode);
    if (this.sprinting && !this.godMode) this.st = Math.max(0, this.st - 14 * dt);
    let speed = this.speed * (this.sprinting ? 1.45 : 1) * this.slowMul;
    if (this.creative && this.copts.speed) speed *= 3;
    if (this.flyingMode && !this.mounted) speed *= 1.8;
    if (this.mounted) speed *= this.mountInfo.speed;
    if (this.world.game.inventory?.buffs.swift) speed *= 1.3;
    const attacking = this.actionData && this.actionT < 0.75;
    if (attacking) speed *= 0.25;
    if (this.channel > 0) speed *= 0.4;
    if (this.dashT > 0) {
      this.dashT -= dt;
      const ds = 30 * (this.creative && this.copts.speed ? 2 : 1);
      this.pos.x += this.dashDir.x * ds * dt; this.pos.z += this.dashDir.z * ds * dt;
      if (this.flyingMode) this.pos.y += (input.isDown('jump') ? 1 : 0) * ds * dt * 0.5;
      this.trailT -= dt;
      if (this.trailT <= 0) {
        this.trailT = 0.025;
        const el = ELEMENTS[this.cls.element];
        this.world.particles.burst({ pos: this.pos.clone().setY(this.pos.y + 1), count: 4, color: el.color, color2: 0xffffff, speed: 1, radius: 0.5, life: 0.35, size: 0.8 });
        if (P.dashTrail) for (const e of this.world.hostilesOf('player')) if (e.pos.distanceToSquared(this.pos) < 4) this.world.damage(e, this.atk * 0.5, { source: this, element: this.cls.element, noKnock: true });
      }
      this.curSpeed = ds;
    } else if (mlen > 0.01 && !stunned) {
      this.pos.x += want.x * speed * mlen * dt; this.pos.z += want.z * speed * mlen * dt;
      if (!attacking) {
        const lockFace = this.lockTarget?.alive && !this.sprinting;
        const target = lockFace ? Math.atan2(this.lockTarget.pos.x - this.pos.x, this.lockTarget.pos.z - this.pos.z) : Math.atan2(want.x, want.z);
        this.facing = angleDamp(this.facing, target, 14, dt);
      }
      this.curSpeed = speed * mlen;
    } else {
      this.curSpeed = 0;
      if (this.lockTarget?.alive && !this.action) this.facing = angleDamp(this.facing, Math.atan2(this.lockTarget.pos.x - this.pos.x, this.lockTarget.pos.z - this.pos.z), 8, dt);
    }
    if (this.flyingMode && playing) {
      const up = (input.isDown('jump') ? 1 : 0) - (input.isDown('descend') ? 1 : 0);
      this.vel.y = up * speed * 0.9;
      const ceil = 220;
      if (this.pos.y > ceil) this.pos.y = ceil;
    }
    if (this.lockTarget && (!this.lockTarget.alive || this.lockTarget.pos.distanceToSquared(this.pos) > 70 * 70)) this.lockTarget = null;
    this.applyPhysics(dt);
    this.root.rotation.y = this.facing;
    this.moveAmt = clamp(this.curSpeed / this.speed, 0, 1.4);
    const auraPower = this.ult >= 100 ? 0.6 : (this.action && !this.actionData ? 0.7 : this.creative ? 0.08 : 0.0);   // aura only flares when casting or ult-ready
    if (this.mounted && this.mountRig) {
      const air = this.pos.y - this.world.getHeight(this.pos.x, this.pos.z) > 0.8;
      this.mountRig.animate(dt, { move: Math.min(1, this.moveAmt), speed: this.curSpeed / (this.mountInfo.speed || 1), grounded: true, flying: this.mountInfo.kind === 'fly' && air, action: this.actionData ? 'stab' : null, actionT: this.actionT });
      this.rig.root.position.y = this.mountRig.body.position.y + this.saddleOff;
    }
    // lava of Valkorath
    if (this.world.game.terrain.isLava(this.pos.x, this.pos.z, this.pos.y) && !this.flyingMode) {
      this.lavaT = (this.lavaT || 0) - dt;
      if (this.lavaT <= 0) { this.lavaT = 0.5; this.world.damage(this, this.maxHp * 0.06, { element: 'fire', status: 'burn', dot: true, color: '#ff6020' }); this.vel.y = 6; }
    }
    this.rig.animate(dt, {
      riding: !!this.mounted,
      move: this.mounted ? 0 : this.moveAmt, speed: this.curSpeed, grounded: this.grounded || this.flyingMode, flying: this.flyingMode && (this.pos.y - this.world.getHeight(this.pos.x, this.pos.z) > 0.6),
      action: this.action || (this.hurtT > 0 ? 'hurt' : null), actionT: this.hurtT > 0 && !this.action ? 1 - this.hurtT / 0.2 : this.actionT, power: auraPower,
    });
    if (this.ult >= 100 && Math.random() < 0.3) {
      const el = ELEMENTS[this.cls.element];
      this.world.particles.burst({ pos: this.pos.clone().setY(this.pos.y + rand(0.2, 2)), count: 1, color: el.color, color2: el.color2, speed: 1, radius: 0.6, up: 2, life: 0.8, size: 0.5 });
    }
  }
  interact() {
    const g = this.world.game;
    if (g.party.reviveNear(this.pos)) return;
    const it = this.world.nearestInteractable(this.pos);
    if (it) { g.audio?.play('ui'); it.action(); return; }
    if (this.tameTarget()) this.tame();
  }
  tameTarget() {
    const party = this.world.game.party;
    let best = null, bd = 49;
    for (const e of this.world.hostilesOf('player')) { const d = e.pos.distanceToSquared(this.pos); if (d < bd + e.radius * e.radius * 4 && party.tameable(e)) { best = e; bd = d; } }
    return best;
  }
  tame() { const e = this.tameTarget(); if (e) this.world.game.party.tryTame(e); }
  toggleMount(force) {
    const g = this.world.game, party = g.party;
    if (this.mounted && !force) {
      this.root.remove(this.mountRig.root); this.mountRig = null; this.mounted = null; this.rig.root.position.y = 0;
      g.fx.ring(this.pos, 0xffffff, 3, 0.4); party.sync(); g.rig.targetDist = 9; return;
    }
    const pet = force || party.d.pets.find((p) => p.id === party.d.mount);
    if (!pet) { bus.emit('toast', { text: 'No mount! Tame a Dire Wolf, Griffin or Wyvern (weaken it, then press F / interact).' }); return; }
    const m = buildPetModel(pet.type, true);
    this.mountRig = m.rig; this.mountInfo = PET_INFO[pet.type];
    this.saddleOff = m.saddle - m.rig.body.position.y;
    this.root.add(m.rig.root);
    this.mounted = pet;
    party.sync();
    g.fx.ring(this.pos, 0x80e0ff, 4, 0.5); g.audio.play('summon', { element: 'wind' });
    g.rig.targetDist = Math.max(g.rig.targetDist, 12);
    if (!force) bus.emit('toast', { text: `🐎 Riding ${pet.name}${this.mountInfo.kind === 'fly' ? ' — Space to ascend, Ctrl/X to descend' : ''}` });
  }
}
