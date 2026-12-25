import * as THREE from 'three';
import { regionAt, LAIRS } from './Regions.js';
import { bus } from '../core/EventBus.js';
import { ELEMENTS } from '../skills/Elements.js';
import { SKILL_MAP, UNIQUE_SKILLS } from '../skills/SkillDatabase.js';
import { makeGear, randomGear, WEAPON_TYPES, ARMOR_STYLES } from '../economy/Items.js';
import { pick, rand, randInt, TAU, angleDamp } from '../core/utils.js';

// ------------------------------------------------------------------------------------------------
// 16 named mini-bosses (roaming hunters & shrine guardians)
// ------------------------------------------------------------------------------------------------
export const MINI_BOSSES = [
  { id: 'mb_kingslime', name: 'King Gelatinous Rex', title: 'Crowned Slime Tyrant', type: 'slime', scale: 3, hp: 9, element: 'nature', kind: 'shrine', x: 160, z: 150, skills: ['nature:nova:colossal', 'nature:barrage:split'] },
  { id: 'mb_goblinlord', name: 'Grizzlefang the Goblin Lord', title: 'Warlord of the Plains', type: 'goblin', scale: 1.9, hp: 10, element: 'fire', kind: 'roam', x: -180, z: 120, skills: ['fire:arc:multicast', 'fire:meteor:split'] },
  { id: 'mb_alphawolf', name: 'Fenrath the Alpha', title: 'Moonhowl Pack Leader', type: 'wolf', scale: 2.2, hp: 9, element: 'ice', kind: 'roam', x: 220, z: -260, skills: ['ice:blink:multicast', 'ice:nova:timeslow'] },
  { id: 'mb_bonecolossus', name: 'Ossuary Knight Valdrek', title: 'The Unburied', type: 'skeleton', scale: 1.8, hp: 11, element: 'soul', kind: 'shrine', x: -300, z: 360, skills: ['soul:summon:multicast', 'soul:arc:lifesteal'] },
  { id: 'mb_orcchief', name: 'Gorvash Skullsplitter', title: 'Orc War-Chief', type: 'orc', scale: 1.6, hp: 10, element: 'blood', kind: 'roam', x: 380, z: -100, skills: ['blood:arc:colossal', 'earth:nova:shatter'] },
  { id: 'mb_archcultist', name: 'High Cultist Nyxara', title: 'Voice of the Abyss', type: 'darkmage', scale: 1.5, hp: 10, element: 'void', kind: 'shrine', x: 300, z: 340, skills: ['void:singularity:colossal', 'shadow:chain:multicast', 'void:barrage:homing'] },
  { id: 'mb_runegolem', name: 'Aegis Prime', title: 'Ancient Rune Sentinel', type: 'golem', scale: 1.7, hp: 8, element: 'lightning', kind: 'shrine', x: -460, z: -320, skills: ['lightning:chain:multicast', 'earth:meteor:multicast'] },
  { id: 'mb_stormgriffin', name: 'Skyrender', title: 'Storm Griffin Matriarch', type: 'griffin', scale: 2, hp: 9, element: 'wind', kind: 'roam', x: -640, z: -420, skills: ['wind:barrage:homing', 'wind:arc:multicast'] },
  { id: 'mb_treant', name: 'Elder Rootwarden', title: 'Corrupted Spirit Guardian', type: 'golem', scale: 2.1, hp: 10, element: 'nature', kind: 'shrine', x: -520, z: -640, skills: ['nature:domain:shatter', 'nature:summon:multicast'] },
  { id: 'mb_magmawyvern', name: 'Cinderwing', title: 'Magma Wyvern Broodmother', type: 'wyvern', scale: 1.6, hp: 8, element: 'fire', kind: 'roam', x: 500, z: -400, skills: ['fire:beam:colossal', 'fire:barrage:split'] },
  { id: 'mb_ironjugg', name: 'Ironjaw the Juggernaut', title: 'Forge-Born Berserker', type: 'orc', scale: 2, hp: 11, element: 'earth', kind: 'shrine', x: 660, z: -620, skills: ['earth:nova:colossal', 'earth:blink:colossal'] },
  { id: 'mb_impqueen', name: 'Queen Pyrexia', title: 'Mother of Imps', type: 'imp', scale: 2.2, hp: 12, element: 'fire', kind: 'roam', x: 460, z: 520, skills: ['fire:summon:multicast', 'fire:meteor:multicast'] },
  { id: 'mb_deathknight', name: 'Morgath the Black Knight', title: 'Demon Lord\'s Executioner', type: 'demon_soldier', scale: 1.5, hp: 10, element: 'shadow', kind: 'shrine', x: 620, z: 640, skills: ['shadow:arc:colossal', 'shadow:blink:multicast', 'void:nova:shatter'] },
  { id: 'mb_frostwitch', name: 'Isolde the Frost Witch', title: 'Exiled Elven Sorceress', type: 'elf_ranger', scale: 1.4, hp: 12, element: 'ice', kind: 'roam', x: -360, z: -520, skills: ['ice:domain:timeslow', 'ice:beam:piercing', 'ice:barrage:homing'] },
  { id: 'mb_banditking', name: 'Silvertongue Varro', title: 'Bandit King of the Frontier', type: 'royal_knight', scale: 1.4, hp: 11, element: 'lightning', kind: 'roam', x: -640, z: 420, skills: ['lightning:blink:homing', 'lightning:arc:multicast'] },
  { id: 'mb_chronoeye', name: 'The Chrono Eye', title: 'Abomination Outside Time', type: 'slime', scale: 2.6, hp: 12, element: 'time', kind: 'shrine', x: -80, z: -340, skills: ['time:domain:timeslow', 'time:barrage:homing', 'spatial:blink:multicast'] },
];

// ------------------------------------------------------------------------------------------------
// 6 colossal multi-phase world bosses
// ------------------------------------------------------------------------------------------------
export const WORLD_BOSSES = [
  { id: 'wb_dragon', type: 'dragon', name: 'Ignivar, the Crimson Calamity', title: 'ANCIENT DRAGON · WORLD BOSS', x: 700, z: -380, region: 'valkorath', scale: 1.6, hp: 4,
    phaseNames: ['Scorched Skies', 'Molten Fury', 'Apocalypse Flame'], patterns: ['scatter', 'barrage', 'line', 'nova', 'rings'],
    phaseSkills: [['fire:beam:colossal', 'fire:meteor:multicast'], ['fire:nova:colossal', 'fire:barrage:split', 'fire:domain:shatter'], ['u_sunfall', 'u_meteor_swarm', 'fire:beam:colossal']], transform: 'plasma' },
  { id: 'wb_lich', type: 'lich_king', name: 'Morvayne, the Undying Sovereign', title: 'LICH KING · WORLD BOSS', x: 380, z: 720, region: 'netheris', scale: 1.5, hp: 4,
    phaseNames: ['Grave Call', 'Soul Tempest', 'Absolute Death'], patterns: ['rings', 'scatter', 'barrage', 'line'],
    phaseSkills: [['soul:summon:multicast', 'ice:beam:timeslow'], ['soul:chain:multicast', 'void:singularity:colossal'], ['u_phantom_parade', 'u_absolute_zero', 'u_soul_harvest']], transform: 'void' },
  { id: 'wb_behemoth', type: 'behemoth', name: 'Behemoth, King of Beasts', title: 'PRIMAL TITAN · WORLD BOSS', x: -760, z: -640, region: 'sylvanor', scale: 1.4, hp: 4,
    phaseNames: ['Stampede', 'Primal Roar', 'Gaia Breaker'], patterns: ['nova', 'line', 'scatter', 'rings'],
    phaseSkills: [['earth:nova:colossal', 'earth:blink:colossal'], ['gravity:nova:shatter', 'earth:meteor:multicast'], ['u_gaia_wrath', 'u_titan_fist', 'u_earthshatter']], transform: 'earth' },
  { id: 'wb_titan', type: 'storm_titan', name: 'Raijura, the Living Tempest', title: 'STORM TITAN · WORLD BOSS', x: 420, z: -720, region: 'valkorath', scale: 1.4, hp: 4,
    phaseNames: ['Thunderhead', 'Lightning Crown', 'Ragnarok'], patterns: ['barrage', 'scatter', 'rings', 'line'],
    phaseSkills: [['lightning:chain:multicast', 'lightning:meteor:multicast'], ['lightning:beam:piercing', 'lightning:nova:colossal'], ['u_ragnarok', 'u_mjolnir', 'u_storm_lord']], transform: 'lightning' },
  { id: 'wb_azgaroth', type: 'demon_general', name: 'Azgaroth, Herald of Ruin', title: 'DEMON GENERAL · WORLD BOSS', x: 680, z: 520, region: 'netheris', scale: 1.4, hp: 4,
    phaseNames: ['Legion Command', 'Chaos Ascendant', 'True Demon Form'], patterns: ['line', 'barrage', 'nova', 'scatter'],
    phaseSkills: [['chaos:meteor:multicast', 'fire:arc:multicast'], ['chaos:nova:colossal', 'void:blink:homing', 'chaos:singularity:shatter'], ['u_chaos_genesis', 'u_world_end', 'u_demon_lord']], transform: 'chaos' },
  { id: 'wb_demonlord', type: 'demon_lord', name: 'Vaelthrax, the Demon Lord', title: 'SOVEREIGN OF NETHERIS · FINAL WORLD BOSS', x: 600, z: 640, region: 'netheris', scale: 1.2, hp: 5,
    phaseNames: ['Dark Sovereign', 'Blood Moon Eclipse', 'Endless Abyss'], patterns: ['rings', 'scatter', 'barrage', 'line', 'nova'],
    phaseSkills: [['void:arc:colossal', 'shadow:blink:multicast', 'chaos:meteor:multicast'], ['u_infinite_void', 'u_eclipse', 'blood:domain:shatter'], ['u_void_devourer', 'u_malevolent_shrine', 'u_world_end', 'u_abyssal_gate']], transform: 'void' },
];
export const MYTHIC_TIER = 5;

// The seas, straits and lava were carved after these spots were chosen: move any boss whose ground is flooded or
// molten — or that stands inside / at the walls of a safe zone, where gate guards would steal the kill — to the
// nearest open ground of the same region (map markers and quest targets follow). Called by WorldRules.
export function settleArenas(game, safeAt) {
  const T = game.terrain, bad = (x, z) => {
    if (safeAt(x, z, 45)) return 1;
    let n = 0, b = 0;
    for (let dx = -18; dx <= 18; dx += 6) for (let dz = -18; dz <= 18; dz += 6) { if (dx * dx + dz * dz > 330) continue; n++; const h = T.getHeight(x + dx, z + dz); if (h < 0.6 || T.isLava(x + dx, z + dz, h)) b++; }
    return b / n;
  };
  for (const B of [...MINI_BOSSES, ...WORLD_BOSSES]) {
    if (bad(B.x, B.z) <= 0.06) continue;
    const R = regionAt(B.x, B.z), ox = B.x, oz = B.z; let spot = null;
    for (let r = 8; r <= 260 && !spot; r += 8) for (let k = 0, n = Math.ceil(r / 3); k < n; k++) {
      const a = k / n * TAU, x = ox + Math.cos(a) * r, z = oz + Math.sin(a) * r;
      if (Math.abs(x) < 850 && Math.abs(z) < 850 && regionAt(x, z) === R && bad(x, z) <= 0.02 && T.slopeAt(x, z) < 0.9) { spot = [x, z]; break; }
    }
    if (!spot) continue;
    [B.x, B.z] = spot;
    for (const D of [...game.bosses.minis, ...game.bosses.worlds]) if (D.id === B.id) { D.x = B.x; D.z = B.z; }
    for (const L of LAIRS) if (L.x === ox && L.z === oz) { L.x = B.x; L.z = B.z; }
  }
}
const _v = new THREE.Vector3();
export class BossDirector {
  constructor(game) {
    this.game = game;
    if (!game.state.bosses) game.state.bosses = { slain: {}, mythics: 0 };
    this.d = game.state.bosses;
    this.minis = MINI_BOSSES.map((m) => ({ ...m, ent: null, respawn: 0 }));
    this.worlds = WORLD_BOSSES.map((w) => ({ ...w, ent: null, respawn: 0, introduced: false }));
    this.zones = [];
    this.t = 0;
    bus.on('kill', (e) => this.onKill(e));
  }
  get world() { return this.game.world; }
  levelFor(x, z, bonus) { return this.game.spawner.levelAt(x, z) + bonus; }
  spawnMini(m) {
    const g = this.game;
    const e = g.spawner.spawnEnemy(m.type, new THREE.Vector3(m.x, 0, m.z), this.levelFor(m.x, m.z, 3), { elite: m, element: m.element });
    m.ent = e;
    return e;
  }
  spawnWorldBoss(w, near) {
    const g = this.game;
    const pos = near ? near.clone() : new THREE.Vector3(w.x, 0, w.z);
    const e = g.spawner.spawnEnemy(w.type, pos, this.levelFor(w.x, w.z, 6), { worldBoss: w });
    w.ent = e; w.introduced = false;
    return e;
  }
  summonWorldBoss(id) {
    const w = this.worlds.find((x) => x.id === id) || this.worlds[0];
    if (w.ent?.alive) { w.ent.alive = false; w.ent.removeMe = true; }
    const pl = this.game.player;
    const p = pl.pos.clone().add(new THREE.Vector3(Math.sin(pl.facing) * 30, 0, Math.cos(pl.facing) * 30));
    return this.spawnWorldBoss(w, p);
  }
  update(dt) {
    const g = this.game, pl = g.player;
    if (g.dungeon.active) { this.updateZones(dt); return; }
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 1;
      for (const m of this.minis) {
        if (m.ent && !m.ent.alive) { m.ent = null; m.respawn = 240; }
        if (m.respawn > 0) { m.respawn -= 1; continue; }
        const d = Math.hypot(pl.pos.x - m.x, pl.pos.z - m.z);
        if (!m.ent && d < 150) this.spawnMini(m);
        else if (m.ent && d > 300 && Math.hypot(pl.pos.x - m.ent.pos.x, pl.pos.z - m.ent.pos.z) > 300) { m.ent.alive = false; m.ent.removeMe = true; m.ent = null; }
        if (m.ent && m.kind === 'roam' && !m.ent.target) { // roam a wide circuit
          m.ent.home.set(m.x + Math.cos(performance.now() / 40000 + m.x) * 60, 0, m.z + Math.sin(performance.now() / 40000 + m.z) * 60);
        }
      }
      for (const w of this.worlds) {
        if (w.ent && !w.ent.alive) { w.ent = null; w.respawn = 600; }
        if (w.respawn > 0) { w.respawn -= 1; continue; }
        const d = Math.hypot(pl.pos.x - w.x, pl.pos.z - w.z);
        if (!w.ent && d < 170) this.spawnWorldBoss(w);
        else if (w.ent && d > 320 && !w.ent.target) { w.ent.alive = false; w.ent.removeMe = true; w.ent = null; }
      }
    }
    for (const w of this.worlds) if (w.ent?.alive && !w.introduced && w.ent.pos.distanceTo(pl.pos) < 60) { w.introduced = true; this.intro(w.ent); }
    this.updateZones(dt);
  }
  intro(e) {
    const g = this.game;
    bus.emit('bossIntro', { name: e.name, title: e.title, color: '#ff3050' });
    g.fx.slowMo(1.6, 0.25);
    g.rig.kickFov(14); g.rig.addShake(0.6);
    e.startAction('roar', 1.6);
    g.audio.play('roar', { pos: e.pos, big: true });
    g.fx.ring(e.pos, 0xff2040, 30, 1.2);
    g.fx.pillar(e.pos, 0xff2040, 6 * (e.worldBoss?.scale || 1), 80, 1.6);
  }
  // ------------------------------------------------------------------ boss brain
  initBoss(e) {
    e.phase = 1; e.patT = 5; e.barrageT = 8;
    if (e.worldBoss) { e.skillsOverride = e.worldBoss.phaseSkills[0]; e.phases = e.worldBoss.phaseSkills.length; }
    if (e.elite) { e.skillsOverride = e.elite.skills; e.phases = 1; }
  }
  updateBoss(e, dt) {
    if (!e.alive) return;
    const W = e.worldBoss;
    // phase transitions
    if (W && e.phase < e.phases && e.hp < e.maxHp * (1 - e.phase / e.phases)) this.nextPhase(e);
    const tgt = e.target;
    if (!tgt || !tgt.alive || e.stunned) return;
    const d = e.pos.distanceTo(tgt.pos);
    if (d > 45) return;
    e.patT -= dt;
    if (e.patT <= 0) {
      const pats = W ? W.patterns : ['scatter', 'nova', 'barrage'];
      const p = pick(pats.slice(0, Math.min(pats.length, 2 + e.phase)));
      e.patT = (W ? 7 : 10) / (1 + (e.phase - 1) * 0.35) * rand(0.8, 1.2);
      this.pattern(e, p, tgt);
    }
  }
  nextPhase(e) {
    const g = this.game, W = e.worldBoss;
    e.phase++;
    e.invuln = 2.5;
    e.skillsOverride = W.phaseSkills[e.phase - 1];
    e.skillTimer = 2; e.speed *= 1.15; e.atk *= 1.12;
    const sc = e.rig.root.scale.x * (e.phase === e.phases ? 1.2 : 1.08);
    e.rig.root.scale.setScalar(sc); e.radius *= 1.1;
    e.enraged = e.phase === e.phases;
    e.startAction('roar', 1.6);
    const el = e.phase === e.phases ? W.transform : 'chaos';
    const E = ELEMENTS[el];
    if (e.rig.aura) { e.rig.aura.material.uniforms.c1.value.set(E.color); e.rig.aura.material.uniforms.c2.value.set(E.color2); }
    g.fx.pillar(e.pos, E.color, 8, 90, 2); g.fx.ring(e.pos, E.color, 35, 1.2); g.fx.flash(e.pos.clone().setY(e.pos.y + e.height * 0.5), E.color, 12, 0.6);
    g.particles.burst({ pos: e.pos.clone().setY(e.pos.y + e.height * 0.5), count: 80, color: E.color, color2: E.color2, speed: 22, life: 1.2, size: 1.4, shape: 1 });
    g.rig.addShake(0.8); g.fx.slowMo(1, 0.3);
    g.audio.play('roar', { pos: e.pos, big: true });
    bus.emit('bossIntro', { name: e.phase === e.phases ? `${W.phaseNames[e.phase - 1]} — ENRAGED TRANSFORMATION` : `PHASE ${['I', 'II', 'III'][e.phase - 1]}: ${W.phaseNames[e.phase - 1]}`, title: e.name, color: '#' + E.color.toString(16).padStart(6, '0') });
    // shockwave knocks everyone back
    for (const h of this.world.hostilesOf(e.team)) { const dd = h.pos.distanceTo(e.pos); if (dd < 16) h.knockback(_v.set(h.pos.x - e.pos.x, 0.8, h.pos.z - e.pos.z).normalize(), 18); }
  }
  zone(pos, r, delay, dmg, e, color = 0xff2040, opts = {}) {
    const g = this.game;
    const p = pos.clone(); p.y = this.world.getHeight(p.x, p.z);
    g.fx.telegraph(p, r, delay, color);
    this.zones.push({ p, r, t: delay, dmg, e, color, inner: opts.inner || 0, knock: opts.knock ?? 8 });
  }
  updateZones(dt) {
    const g = this.game;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t -= dt;
      if (z.t > 0) continue;
      this.zones.splice(i, 1);
      g.fx.flash(z.p.clone().setY(z.p.y + 1), z.color, z.r * 0.8, 0.35);
      g.fx.ring(z.p, z.color, z.r * 1.15, 0.4);
      g.particles.burst({ pos: z.p.clone().setY(z.p.y + 0.5), count: Math.round(18 * (g.particleMul || 1)), color: z.color, color2: 0xffd080, speed: 10, up: 6, life: 0.7, size: 0.9 });
      if (z.p.distanceTo(g.player.pos) < 60) { g.audio.play('explosion', { pos: z.p, element: 'fire' }); g.rig.addShake(0.15); }
      if (!z.e) continue;
      for (const h of this.world.hostilesOf(z.e.team)) {
        const dd = Math.hypot(h.pos.x - z.p.x, h.pos.z - z.p.z);
        if (dd < z.r + h.radius && dd >= z.inner && Math.abs(h.pos.y - z.p.y) < 4) this.world.damage(h, z.dmg, { source: z.e, knockDir: new THREE.Vector3(h.pos.x - z.p.x, 0.6, h.pos.z - z.p.z).normalize(), knock: z.knock, color: '#ff5060' });
      }
    }
  }
  pattern(e, p, tgt) {
    const g = this.game;
    const dmg = e.atk * (e.worldBoss ? 1.6 : 1.2);
    const col = e.phase >= (e.phases || 1) && e.worldBoss ? ELEMENTS[e.worldBoss.transform].color : 0xff2040;
    switch (p) {
      case 'scatter': {
        const n = 5 + e.phase * 2;
        for (let i = 0; i < n; i++) { const a = rand(0, TAU), r = i === 0 ? 0 : rand(2, 12); this.zone(tgt.pos.clone().add(_v.set(Math.cos(a) * r, 0, Math.sin(a) * r)), 4, 1.4 + i * 0.08, dmg, e, col); }
        break;
      }
      case 'rings': for (let i = 0; i < 3; i++) this.zone(e.pos, 7 + i * 7, 1.2 + i * 0.6, dmg, e, col, { inner: i * 7 }); break;
      case 'nova': this.zone(e.pos, 14 + e.phase * 2, 1.9, dmg * 1.4, e, col, { knock: 18 }); break;
      case 'line': {
        const dir = _v.set(tgt.pos.x - e.pos.x, 0, tgt.pos.z - e.pos.z).normalize().clone();
        for (let k = 0; k < 3; k++) { const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar((k - 1) * 7 * (e.phase > 1 ? 1 : 0)); for (let i = 1; i <= 8; i++) this.zone(e.pos.clone().addScaledVector(dir, i * 4.5).add(side), 3.4, 0.9 + i * 0.12, dmg, e, col); if (e.phase === 1) break; }
        break;
      }
      case 'barrage': default: {
        const waves = 1 + e.phase;
        const el = e.worldBoss ? (e.phase >= e.phases ? e.worldBoss.transform : 'fire') : (e.elite?.element || 'fire');
        for (let w = 0; w < waves; w++) g.caster.after(w * 0.45, () => {
          if (!e.alive) return;
          const base = Math.atan2(tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z);
          for (let i = 0; i < 12; i++) {
            const a = base + (i - 5.5) * 0.12 + (w % 2) * 0.06;
            const fake = { pos: e.pos.clone().setY(e.pos.y + e.height * 0.4), team: e.team, facing: a, height: 0, atk: e.atk, alive: true, scale: 0, name: e.name, isBoss: true, _rk: e._rk };   // carries the boss's rank: bolts and the burns they leave obey its damage caps
            g.caster.castBolt(fake, el, e.atk * 0.5, null, { speed: 22, scale: 1.4 });
          }
        });
        e.startAction('cast', 1);
      }
    }
  }
  // ------------------------------------------------------------------ rewards
  onKill(e) {
    const g = this.game;
    if (!(e.worldBoss || e.elite) || e.lastHitBy?.team !== 'player') return;
    const tierBoost = g.divine?.d.tier || 0;
    if (e.worldBoss) {
      this.d.slain[e.worldBoss.id] = (this.d.slain[e.worldBoss.id] || 0) + 1;
      this.d.mythics++;
      const w = makeGear('weapon', pick(Object.keys(WEAPON_TYPES)), MYTHIC_TIER, { element: e.worldBoss.transform });
      w.name = `Mythic ${w.name.replace('Mythic ', '')} of ${e.name.split(',')[0]}`;
      g.inventory.addGear(w);
      g.inventory.addGear(makeGear('armor', pick(['chest', 'head', 'acc']), MYTHIC_TIER, { style: pick(ARMOR_STYLES) }));
      g.inventory.add('dragon_scale', 3 + tierBoost); g.inventory.add('elixir', 2); g.inventory.add('phoenix', 1);
      const u = UNIQUE_SKILLS.filter((s) => !g.player.progress.unlocked.includes(s.id));
      if (u.length) g.player.learn(pick(u).id);
      g.player.addGold(5000 * (1 + tierBoost));
      g.guild.addPoints(400);
      bus.emit('bossIntro', { name: `${e.name.split(',')[0]} DEFEATED`, title: '✦ MYTHIC LOOT ACQUIRED ✦', color: '#ffd36a' });
      g.fx.pillar(e.pos, 0xffd36a, 8, 120, 3);
    } else {
      this.d.slain[e.elite.id] = (this.d.slain[e.elite.id] || 0) + 1;
      g.inventory.addGear(randomGear(Math.min(4, 1 + Math.floor(e.level / 8))));
      g.inventory.add(pick(['mithril_ore', 'spirit_essence', 'golem_heart', 'adamantite', 'hi_potion']), randInt(2, 4));
      g.player.addGold(800 * (1 + tierBoost));
      g.guild.addPoints(80);
      bus.emit('toast', { text: `⭐ Mini-boss slain: ${e.name}! Rare loot obtained.`, cls: 'levelup' });
    }
  }
}
void SKILL_MAP; void angleDamp;
