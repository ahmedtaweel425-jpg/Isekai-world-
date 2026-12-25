import * as THREE from 'three';
import { rankByKey, guardianRank } from './BossRanks.js';
import { settleArenas } from './Bosses.js';
import { bus } from '../core/EventBus.js';
import { Entity } from './Entity.js';
import { buildCharacter, MeshKit } from '../character/CharacterBuilder.js';
import { ROADS, VILLAGES, DUNGEONS, REGIONS } from './Regions.js';
import { PLANET_HALF } from './Geography.js';
import { HALF } from './Terrain.js';
import { reqFor } from '../core/LevelCap.js';
import { angleDamp } from '../core/utils.js';

// ================================================================================================
// Expansion Update 5 · Part A — World Rules Overhaul.
//   • Walled capitals & large towns: instanced perimeter walls, towers and gatehouses (one InstancedMesh
//     per part per city), real colliders, gate guards who inspect your Guild Badge / Academy Crest /
//     Kingdom Pass, a cheap Visitor Pass, or a risky leap over the wall.
//   • Safe zones: no monster may spawn inside a city, town, village, harbour or campus, and any that
//     wander in are pushed back out; gate guards attack monsters near the walls.
//   • Habitat spawning: every monster type spawns only in its matching biome / region tier.
//   • Survival fog of war on the World Map, revealed as you travel and kept in the save.
//   • 15 new dungeons (3–4 per region) with 3D stone archways, portal vortices and floating level signs.
// ================================================================================================
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const angDiff = (a, b) => Math.abs(((a - b) % TAU + TAU * 1.5) % TAU - Math.PI);
const SEG = 6, GAP = 12, WALL_H = 7;
const GATE_FEE = 25, PASS_TIME = 600;

// ------------------------------------------------------------------------------------------------
// Habitats: [name, x, z, r, day types, night extras]. First match wins; otherwise the region list.
export const HABITATS = [
  ['Witchwood Hollows', -720, -660, 130, ['darkmage', 'golem', 'wolf'], ['skeleton']],
  ['Sylvanor Spirit Forest', -580, -540, 300, ['wolf', 'griffin', 'slime', 'wolf'], ['darkmage']],
  ['Valkorath Magma Fields', 640, -620, 160, ['golem', 'wyvern', 'golem'], ['imp']],
  ['Valkorath Rock Canyons', 580, -540, 300, ['golem', 'orc', 'goblin', 'wyvern'], ['orc']],
  ['Netheris Blighted Wastes', 560, 560, 300, ['demon_soldier', 'imp', 'darkmage', 'skeleton'], ['skeleton', 'darkmage']],
  ['Frontier Wildlands', -560, 560, 260, ['goblin', 'wolf', 'slime', 'orc'], ['skeleton']],
  ['Aurelia Starter Meadows', 0, 0, 260, ['slime', 'slime', 'goblin', 'wolf'], []],
];
// New dungeons. Positions are nudged onto dry land outside safe zones at load.
export const NEW_DUNGEONS = [
  ['d_au_bandit', 'Bandit King\'s Hollow', 190, 120, 'aurelia', 2, 2, 'cave', 'orc', ['goblin', 'wolf']],
  ['d_au_aqueduct', 'Sunken Aurelian Aqueduct', -150, -240, 'aurelia', 7, 2, 'crypt', 'golem', ['skeleton', 'slime', 'goblin']],
  ['d_sy_fae', 'Moonlit Fae Hollow', -420, -700, 'sylvanor', 8, 2, 'root', 'golem', ['slime', 'wolf', 'griffin']],
  ['d_sy_thorn', 'Spirit-Thorn Sanctum', -760, -520, 'sylvanor', 22, 3, 'root', 'behemoth', ['darkmage', 'golem', 'wolf']],
  ['d_va_mine', 'Ironclad Mine Shafts', 450, -420, 'valkorath', 11, 2, 'cave', 'golem', ['golem', 'goblin', 'orc']],
  ['d_va_roost', 'Wyvern Roost Caldera', 520, -760, 'valkorath', 24, 3, 'magma', 'dragon', ['wyvern', 'imp', 'golem']],
  ['d_ne_bone', 'Bone Pits of Morvayne', 420, 500, 'netheris', 20, 3, 'crypt', 'lich_king', ['skeleton', 'darkmage']],
  ['d_ne_foundry', 'Infernal Legion Foundry', 720, 420, 'netheris', 32, 4, 'magma', 'demon_general', ['demon_soldier', 'imp', 'orc']],
  ['d_fr_caves', 'Smugglers\' Sea Caves', -680, 700, 'frontier', 5, 2, 'cave', 'orc', ['goblin', 'slime', 'wolf']],
  ['d_fr_light', 'Drowned Lighthouse', -330, 520, 'frontier', 14, 3, 'ice', 'fallen_hero', ['skeleton', 'darkmage', 'elf_ranger']],
  ['d_dr_storm', 'Storm Roost Spire', 1700, -420, 'dragon', 60, 3, 'ice', 'storm_titan', ['wyvern', 'griffin', 'golem']],
  ['d_dr_crystal', 'Crystal Wyrm Grotto', 2150, -260, 'dragon', 140, 3, 'cave', 'dragon', ['wyvern', 'golem', 'griffin']],
  ['d_dr_elder', 'Sanctum of the Elder Wyrms', 2120, 120, 'dragon', 480, 4, 'abyss', 'dragon', ['wyvern', 'demon_soldier', 'golem']],
  ['d_ca_zig', 'Calamity Jungle Ziggurat', -300, 1900, 'calamity', 90, 3, 'root', 'behemoth', ['orc', 'wolf', 'griffin']],
  ['d_ca_rib', 'Titan\'s Ribcage Hollow', 100, 2050, 'calamity', 300, 4, 'magma', 'storm_titan', ['golem', 'demon_soldier', 'wyvern']],
  ['d_ca_heart', 'Heart of Calamity', -120, 1950, 'calamity', 820, 4, 'abyss', 'demon_general', ['demon_soldier', 'imp', 'wyvern']],
].map(([id, name, x, z, region, level, floors, theme, boss, mobs]) => ({ id, name, x, z, region, level, floors, theme, boss, mobs, traps: level > 10 ? ['spike', 'fire', 'frost'] : ['spike'], added: true }));
const PORTAL_COL = { cave: 0x60e0ff, crypt: 0x9a7aff, root: 0x60ffa0, ice: 0xa0e8ff, magma: 0xff7030, abyss: 0xc040ff };

// ------------------------------------------------------------------------------------------------
class GateGuard extends Entity {
  constructor(world, post, city, i) {
    super(world, { team: 'militia', kind: 'gateguard', name: `${city.name} Gate Guard`, hp: 99999, atk: 40, speed: 6, radius: 0.5 });
    this.post = post.clone(); this.city = city; this.cd = 0; this.action = null; this.actionT = 0;
    const cape = { aurelia: '#2a4ab0', sylvanor: '#2a8a6a', valkorath: '#8a1c1c', netheris: '#3a0a3a' }[city.key] || '#3a6a4a';
    this.rig = buildCharacter({ race: city.key === 'netheris' ? 'demonkin' : city.key === 'valkorath' ? 'dwarf' : city.key === 'sylvanor' ? 'highelf' : 'human', armor: 'knight', armorColor: '#a0a8b8', trimColor: '#e8c060', cape: 'short', capeColor: cape, weapon: 'spear', hairStyle: 'short', outline: world.game.renderer.q.outline, seed: city.key + i });
    this.root.add(this.rig.root); this.height = this.rig.height || 1.8;
    world.scene.add(this.root);
    this.pos.copy(post); this.invuln = 1e9;
  }
  update(dt) {
    const w = this.world, g = w.game;
    this.cd -= dt;
    let tgt = null, best = 30 * 30;
    for (const e of w.hostilesOf('militia')) { const d = e.pos.distanceToSquared(this.post); if (d < best && e.alive) { best = d; tgt = e; } }
    let move = 0, sp = 0;
    const goal = tgt ? tgt.pos : this.post, dx = goal.x - this.pos.x, dz = goal.z - this.pos.z, d = Math.hypot(dx, dz);
    if (d > (tgt ? 2.8 + tgt.radius : 0.6)) { sp = this.speed; this.pos.x += dx / d * sp * dt; this.pos.z += dz / d * sp * dt; move = 1; this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 8, dt); }
    else if (tgt && this.cd <= 0) {
      this.cd = 1.1; this.action = 'stab'; this.actionT = 0;
      this.facing = Math.atan2(dx, dz);
      w.damage(tgt, Math.max(40, g.player.level * 18), { source: this, melee: true, knockDir: V3(dx / (d || 1), 0.3, dz / (d || 1)), knock: 6 });
    } else if (!tgt) this.facing = angleDamp(this.facing, this.city.face(this.post), 4, dt);
    if (this.action) { this.actionT += dt / 0.5; if (this.actionT >= 1) this.action = null; }
    this.applyPhysics(dt);
    this.root.rotation.y = this.facing;
    this.rig.animate(dt, { move, speed: sp, grounded: true, action: this.action, actionT: this.actionT });
  }
  dispose() { this.world.scene.remove(this.root); this.rig.dispose?.(); }
}

// ------------------------------------------------------------------------------------------------
export class WorldRules {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    exp.d.rules = exp.d.rules || { access: {}, visitor: {}, charity: {}, fog: '', seenD: {}, clock: 0 };
    this.d = exp.d.rules;
    this.guards = new Map(); this.t = 0; this.pushT = 0; this.haltT = 0; this.side = {};
    this.buildCities();
    this.buildSafeZones();
    settleArenas(game, (x, z, pad) => this.safeAt(x, z, pad));
    this.hookSpawns();
    this.addDungeons();
    this.fog = new FogOfWar(game, this);
    this.leap = { pos: V3(0, 0, 0), city: null };
    game.world.interactables.push({ pos: this.leap.pos, r: 3.4, label: '🧗 Leap over the city wall', kind: 'wall', cond: () => !!this.leap.city, action: () => this.doLeap() });
  }
  get clock() { return this.d.clock; }

  // ---------------------------------------------------------------------------------------------
  // Walls
  buildCities() {
    const g = this.game, plans = this.exp.cities?.plans || [];
    this.cities = plans.map((P) => {
      const R = P.r1 + 10, C = { key: P.key, name: P.town, x: P.x, z: P.z, R, gates: [] };
      C.face = (p) => Math.atan2(p.x - C.x, p.z - C.z);
      // gates where roads cross the wall
      const ang = [];
      for (const [ax, az, bx, bz] of ROADS) {
        const dx = bx - ax, dz = bz - az, fx = ax - P.x, fz = az - P.z;
        const A = dx * dx + dz * dz, B = 2 * (fx * dx + fz * dz), Cc = fx * fx + fz * fz - R * R, disc = B * B - 4 * A * Cc;
        if (disc < 0) continue;
        for (const s of [-1, 1]) { const t = (-B + s * Math.sqrt(disc)) / (2 * A); if (t >= 0 && t <= 1) ang.push(Math.atan2(az + dz * t - P.z, ax + dx * t - P.x)); }
      }
      if (P.key === 'aurelia') ang.push(Math.atan2(-190 - P.z, -60 - P.x));              // toward the Royal Academy
      if (!ang.length) ang.push(Math.atan2(-P.z, -P.x));
      for (const a of ang) if (!C.gates.some((b) => angDiff(a, b.a) < 0.4)) C.gates.push({ a, half: (GAP / 2 + SEG / 2) / R });
      if (C.gates.length === 1) C.gates.push({ a: C.gates[0].a + Math.PI, half: C.gates[0].half });   // every city has at least two gates
      for (const G of C.gates) { G.x = P.x + Math.cos(G.a) * R; G.z = P.z + Math.sin(G.a) * R; }
      return C;
    }).filter((C) => C.R > 40);
    // shared baked part geometry
    const piece = (fn) => { const r = MeshKit.root(); fn(r); MeshKit.bake(r, false); MeshKit.texturize(r); let m = null; r.traverse((o) => { if (o.isMesh && !o.userData.archOutline && !m) m = o; }); return m; };
    const { part, UNIT } = MeshKit;
    const seg = piece((r) => { part(r, UNIT.box, 0xc8c0b0, 0, 1.5, 0, SEG + 0.5, 11, 2.2); for (const x of [-2, 0, 2]) part(r, UNIT.box, 0xb8b0a0, x, 7.6, 0, 1.1, 1.2, 2.4); });
    const tower = piece((r) => { part(r, UNIT.cyl, 0xd0c8b8, 0, 2.5, 0, 2.6, 13, 2.6); part(r, UNIT.cone, 0x2a4ab0, 0, 10.6, 0, 3.2, 3.6, 3.2); });
    const arch = piece((r) => { part(r, UNIT.box, 0xc0b8a8, 0, 9.3, 0, GAP + 1, 2, 2.6); part(r, UNIT.box, 0x8a1c3c, 0, 7.6, 1.35, 3, 2.6, 0.1); });
    const gate = piece((r) => { for (let x = -5; x <= 5; x += 1.25) part(r, UNIT.box, 0x3a3038, x, 3.6, 0, 0.18, 7.2, 0.18); for (const y of [1.5, 3.5, 5.5]) part(r, UNIT.box, 0x3a3038, 0, y, 0, 11, 0.2, 0.2); });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V3(1, 1, 1), Y = V3(0, 1, 0);
    const colliders = g.world.colliders;
    for (const C of this.cities) {
      const segs = [], towers = [], arches = [], gates = [];
      const n = Math.ceil(TAU * C.R / SEG);
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU;
        if (C.gates.some((G) => angDiff(a, G.a) < G.half)) continue;
        const x = C.x + Math.cos(a) * C.R, z = C.z + Math.sin(a) * C.R, y = g.terrain.getHeight(x, z);
        if (y < 0.4) continue;                                                // no walls across water
        segs.push([x, y, z, -a + Math.PI / 2]);
        if (i % 7 === 0) towers.push([x, y, z]);
        for (let k = -1; k <= 1; k++) { const bx = C.x + Math.cos(a + k * 2 / C.R) * C.R, bz = C.z + Math.sin(a + k * 2 / C.R) * C.R; colliders.addBox(bx - 1.2, bz - 1.2, bx + 1.2, bz + 1.2); }
      }
      for (const G of C.gates) {
        const y = g.terrain.getHeight(G.x, G.z);
        for (const s of [-1, 1]) { const a = G.a + s * (GAP / 2 + 1.5) / C.R; towers.push([C.x + Math.cos(a) * C.R, y, C.z + Math.sin(a) * C.R]); }
        arches.push([G.x, y, G.z, -G.a + Math.PI / 2]); gates.push([G.x, y, G.z, -G.a + Math.PI / 2]); G.y = y;
      }
      const inst = (src, list, rot = true) => {
        if (!src || !list.length) return null;
        const im = new THREE.InstancedMesh(src.geometry, src.material, list.length);
        list.forEach(([x, y, z, r], i) => { q.setFromAxisAngle(Y, rot ? r : 0); im.setMatrixAt(i, m4.compose(V3(x, y, z), q, one)); });
        im.computeBoundingSphere(); im.receiveShadow = true; im.userData.cityWall = C.key;
        g.renderer.scene.add(im); return im;
      };
      C.meshes = [inst(seg, segs), inst(tower, towers, false), inst(arch, arches)];
      C.port = inst(gate, gates); C.portOpen = null;
    }
  }
  setPortcullis(C, open) {
    if (!C.port || C.portOpen === open) return;
    C.portOpen = open;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    C.gates.forEach((G, i) => { q.setFromAxisAngle(V3(0, 1, 0), -G.a + Math.PI / 2); C.port.setMatrixAt(i, m4.compose(V3(G.x, G.y + (open ? 6.4 : 0), G.z), q, V3(1, 1, 1))); });
    C.port.instanceMatrix.needsUpdate = true;
  }
  cityAt(x, z, pad = 0) { for (const C of this.cities) if (Math.hypot(x - C.x, z - C.z) < C.R + pad) return C; return null; }
  authorized(C) { return !!this.d.access[C.key] || (this.d.visitor[C.key] || 0) > this.clock || this.game.state.creative; }

  // ---------------------------------------------------------------------------------------------
  // Gate checkpoint
  credentials() {
    const g = this.game, out = [];
    if (g.guild?.registered) out.push(['badge', `🪪 Show your Adventurer Guild Badge (${g.guild.rankName}-Rank)`]);
    if (this.exp.academy?.A.choice === 'enrolled') out.push(['crest', '🎓 Show your Royal Academy Crest']);
    const cl = this.exp.cityLife?.d;
    if (g.kingdom?.founded || cl?.pass?.royal || cl?.pass?.noble) out.push(['pass', `📜 Show your Kingdom Pass${g.kingdom?.founded ? ` (Sovereign of ${g.kingdom.d.name})` : ''}`]);
    return out;
  }
  checkpoint(C) {
    const g = this.game, D = g.ui.dialog, who = { name: `${C.name} Gate Guard`, sub: 'Checkpoint · Identity inspection', icon: '🛡' };
    if (this.d.access[C.key]) return D.show(who, `"${g.player.name}! Your papers are on file — the gates of ${C.name} are always open to you."`, []);
    const pass = (this.d.visitor[C.key] || 0) - this.clock;
    const opts = this.credentials().map(([k, label]) => ({ label, cls: 'primary', fn: () => {
      this.d.access[C.key] = true; this.setPortcullis(C, true); g.ui.closeAll();
      bus.emit('toast', { text: `🛡 "${k === 'badge' ? 'A registered adventurer' : k === 'crest' ? 'A student of the Royal Academy' : 'A pass bearing the royal seal'}. Welcome to ${C.name}." The gates open for you — permanently.`, cls: 'levelup' });
      this.exp.fates?.ep(`Papers, Please: Entering ${C.name}`, 'Adventure Arc');
      g.audio?.play('ui');
    } }));
    const gold = g.state.progress.gold, free = gold < GATE_FEE && !this.d.charity[C.key];
    opts.push({ label: free ? '🎫 Ask for a free Visitor Pass (you are broke — once only)' : `🎫 Buy a Visitor Pass (${GATE_FEE} gold · 10 min)`, disabled: gold < GATE_FEE && !free, fn: () => {
      if (free) this.d.charity[C.key] = true; else g.state.progress.gold -= GATE_FEE;
      this.d.visitor[C.key] = this.clock + PASS_TIME; this.setPortcullis(C, true); g.ui.closeAll();
      bus.emit('toast', { text: `🎫 Visitor Pass for ${C.name}: 10 minutes. Register at the Adventurer Guild for permanent entry.` });
    } });
    D.show(who, `"Halt, traveller! None enter ${C.name} without papers. Show me your <b>Adventurer Guild Badge</b>, a <b>Royal Academy crest</b> or a <b>Kingdom Pass</b>."${pass > 0 ? `<br><br><span class="muted">Your Visitor Pass is valid for ${Math.ceil(pass / 60)} more min.</span>` : ''}<br><br><span class="muted">No papers? Buy a Visitor Pass, or try your luck climbing the walls (🧗 at the wall)…</span>`, opts);
  }
  doLeap() {
    const g = this.game, pl = g.player, C = this.leap.city; if (!C) return;
    const dx = pl.pos.x - C.x, dz = pl.pos.z - C.z, d = Math.hypot(dx, dz), inward = d > C.R, nd = inward ? C.R - 4 : C.R + 4;
    const x = C.x + dx / d * nd, z = C.z + dz / d * nd;
    g.particles.burst({ pos: pl.pos.clone().setY(pl.pos.y + 1), count: 20, color: 0xffffff, color2: 0xa0a0a0, speed: 6, up: 6, life: 0.6, size: 0.6 });
    this.side[C.key] = inward ? 'in' : 'out';
    pl.pos.set(x, g.world.getHeight(x, z) + 6, z); pl.vel.set(0, 2, 0); pl.forceAction('dash', 0.4); g.party?.teleportAll(pl.pos);
    this.leap.city = null;
    if (!inward || this.authorized(C)) return;
    const night = g.sky.isNight(), near = [...this.guards.values()].some((e) => e.city === C && e.pos.distanceTo(pl.pos) < 45);
    if (near || Math.random() < (night ? 0.15 : 0.4)) {
      const fine = 50 + pl.level * 5;
      g.ui.dialog.show({ name: `${C.name} Watch`, sub: '🚨 Intruder!', icon: '🚨' }, `"You there! Climbing the walls of ${C.name}? Pay the fine or be thrown out at the gate."`, [
        { label: `💰 Pay the ${fine} gold fine (and get a Visitor Pass)`, disabled: g.state.progress.gold < fine, fn: () => { g.state.progress.gold -= fine; this.d.visitor[C.key] = this.clock + PASS_TIME; g.ui.closeAll(); } },
        { label: '🚪 Get thrown out', cls: 'danger', fn: () => { const G = C.gates[0], a = G.a; pl.pos.set(C.x + Math.cos(a) * (C.R + 6), G.y + 1, C.z + Math.sin(a) * (C.R + 6)); g.party?.teleportAll(pl.pos); g.ui.closeAll(); } },
      ]);
    } else bus.emit('toast', { text: `🥷 You slip over the walls of ${C.name} unseen.`, color: '#9adfff' });
  }

  // ---------------------------------------------------------------------------------------------
  // Safe zones & habitat spawning
  buildSafeZones() {
    const Z = this.cities.map((C) => ({ x: C.x, z: C.z, r: C.R + 2, city: C }));
    for (const V of VILLAGES) Z.push({ x: V.x, z: V.z, r: 45 });
    for (const H of this.exp.voyage?.harbors || []) Z.push({ x: H.x, z: H.z, r: 40 });
    if (this.exp.academy?.campus) Z.push({ x: this.exp.academy.campus.x, z: this.exp.academy.campus.z, r: 30 });
    this.safe = Z;
  }
  safeAt(x, z, pad = 0) { for (const s of this.safe) if ((x - s.x) ** 2 + (z - s.z) ** 2 < (s.r + pad) ** 2) return s; return null; }
  exempt() { const g = this.game; return !!(g.dungeon?.active || g.arena?.active || g.tournament?.active || g.siege?.active || this.exp.legion?.active || this.exp.realms?.inRealm?.()); }
  hookSpawns() {
    const g = this.game, sp = g.spawner, spawn = sp.spawnEnemy.bind(sp);
    sp.spawnEnemy = (type, pos, level, opts = {}) => {
      const scripted = opts.worldBoss || opts.elite || opts.siegeTarget || (opts.team && opts.team !== 'enemy');
      if (!scripted && !this.exempt() && this.safeAt(pos.x, pos.z, 4)) return null;      // ZERO monsters inside safe zones
      return spawn(type, pos, level, opts);
    };
    const pick = sp.pickType.bind(sp);
    sp.pickType = (x, z, night) => {
      for (const [, hx, hz, r, day, nt] of HABITATS) if ((x - hx) ** 2 + (z - hz) ** 2 < r * r) { const pool = [...day]; if (night) pool.push(...nt); return pool[Math.floor(Math.random() * pool.length)]; }
      return pick(x, z, night);
    };
  }
  habitatAt(x, z) { for (const H of HABITATS) if ((x - H[1]) ** 2 + (z - H[2]) ** 2 < H[3] ** 2) return H[0]; return null; }

  // ---------------------------------------------------------------------------------------------
  // Dungeons: new entrances + archway / vortex / level sign on every dungeon
  landNear(x, z) {
    const g = this.game, h = (a, b) => g.world.getHeight(a, b);
    for (let r = 0; r < 260; r += 12) for (let k = 0; k < 12; k++) {
      const a = k / 12 * TAU, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, y = h(px, pz);
      if (y > 2 && !this.safeAt(px, pz, 25) && !g.terrain.isLava?.(px, pz, y - 0.5)) return [px, pz];
      if (!r) break;
    }
    return [x, z];
  }
  addDungeons() {
    const g = this.game;
    for (const D of NEW_DUNGEONS) { if (DUNGEONS.some((x) => x.id === D.id)) continue; [D.x, D.z] = this.landNear(D.x, D.z); DUNGEONS.push(D); }
    // portal vortex shader shared by every entrance
    this.vortexMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 }, col: { value: new THREE.Color(0x60e0ff) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float time; uniform vec3 col; varying vec2 vUv; void main(){ vec2 p = vUv*2.0-1.0; float r = length(p); if (r>1.0) discard; float a = atan(p.y,p.x); float s = sin(a*5.0 - r*14.0 + time*4.0)*0.5+0.5; float glow = smoothstep(1.0,0.2,r); gl_FragColor = vec4(col*(0.6+s*0.9)+vec3(1.0)*pow(1.0-r,6.0), glow*(0.55+0.45*s)); }' });
    this.portals = [];
    const { part, UNIT } = MeshKit;
    for (const D of DUNGEONS) {
      const y = g.world.getHeight(D.x, D.z), grp = MeshKit.root(), yaw = Math.atan2(-D.x, -D.z);
      if (D.added) {
        const arch = MeshKit.root();
        for (const s of [-1, 1]) { part(arch, UNIT.box, 0x8a8478, s * 3.4, 3.5, 0, 1.6, 8, 1.8); part(arch, UNIT.box, 0x6a6458, s * 3.4, 0.3, 0, 2.2, 0.6, 2.4); }
        part(arch, UNIT.box, 0x8a8478, 0, 8, 0, 9, 1.6, 2); part(arch, UNIT.box, 0x6a6458, 0, 9.1, 0, 7, 0.6, 1.6);
        part(arch, UNIT.box, 0x5a5448, 0, 0.12, 2, 7, 0.25, 3); part(arch, UNIT.oct, PORTAL_COL[D.theme], 0, 8, 1.05, 0.5, 0.7, 0.2, { glow: true });
        MeshKit.bake(arch, false); MeshKit.texturize(arch); grp.add(arch);
        g.world.interactables.push({ pos: V3(D.x, y, D.z), r: 6, label: `Enter Dungeon: ${D.name} (Lv.${D.level} · ${rankByKey(guardianRank(D.level)).icon} ${rankByKey(guardianRank(D.level)).name} guardian)`, kind: 'dungeon', id: D.id, action: () => g.dungeon.enter(D) });
      }
      const mat = this.vortexMat.clone(); mat.uniforms.col.value.set(PORTAL_COL[D.theme] || 0x60e0ff); mat.uniforms.time = this.vortexMat.uniforms.time;
      const vortex = new THREE.Mesh(new THREE.CircleGeometry(3, 32), mat); vortex.position.set(0, 3.6, D.added ? 0.1 : 0.6); vortex.scale.set(1, 1.25, 1); grp.add(vortex);
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 112; const c = cv.getContext('2d');
      c.fillStyle = 'rgba(10,6,30,.78)'; c.beginPath(); c.roundRect(4, 4, 504, 104, 30); c.fill(); c.strokeStyle = '#' + (PORTAL_COL[D.theme] || 0x60e0ff).toString(16).padStart(6, '0'); c.lineWidth = 5; c.stroke();
      c.textAlign = 'center'; c.fillStyle = '#ffffff'; c.font = '900 34px sans-serif'; c.fillText(`⛩ ${D.name}`, 256, 48);
      c.fillStyle = D.level >= 100 ? '#ff8090' : '#ffd36a'; c.font = '700 28px sans-serif'; c.fillText(`Lv ${D.level} · ${D.floors} floors${D.level + 4 >= 100 ? ` · needs Lv ${reqFor(D.level + 4)}` : ''}`, 256, 88);
      const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthWrite: false, transparent: true }));
      sign.scale.set(9, 2, 1); sign.position.set(0, 11.5, 0); grp.add(sign);
      grp.position.set(D.x, y, D.z); grp.rotation.y = yaw; g.renderer.scene.add(grp);
      this.portals.push({ grp, D, sign });
    }
    // 50% Boss Level Gate at every dungeon door (its guardian is Lv +4)
    const dg = g.dungeon, enter = dg.enter.bind(dg);
    dg.enter = (D) => {
      const lv = D.level + 4;
      if (!g.state.creative && lv >= 100 && g.player.level < reqFor(lv)) { this.exp.levels?.prompt(`${D.name} Guardian`, lv); return; }
      this.d.seenD[D.id] = true; return enter(D);
    };
  }

  // ---------------------------------------------------------------------------------------------
  update(dt) {
    const g = this.game, pl = g.player;
    if (g.mode !== 'play') return;
    this.d.clock += dt; this.haltT -= dt;
    this.vortexMat.uniforms.time.value += dt;
    // gate barrier: unauthorised players are held at the gate (no walls in the gap)
    const aloft = this.exp.voyage?.active(); if (aloft) this.side = {};   // airships pass over the walls: no gate checks up there
    if (!aloft) for (const C of this.cities) {
      const dx = pl.pos.x - C.x, dz = pl.pos.z - C.z, d = Math.hypot(dx, dz);
      if (Math.abs(d - C.R) > 30) { this.side[C.key] = d < C.R ? 'in' : 'out'; continue; }
      const side = this.side[C.key] ?? (d < C.R ? 'in' : 'out');
      if (side === 'out' && d < C.R + 2 && !this.authorized(C) && !g.dungeon.active) {
        const k = (C.R + 2.2) / d; pl.pos.x = C.x + dx * k; pl.pos.z = C.z + dz * k; pl.vel.x = pl.vel.z = 0;
        if (this.haltT <= 0) { this.haltT = 8; this.checkpoint(C); }
      } else this.side[C.key] = d < C.R ? 'in' : 'out';
    }
    this.t -= dt; if (this.t > 0) return; this.t = 0.25;
    const p = pl.pos;
    // walls/portcullis visibility, gate guards (lazy), leap prompt
    this.leap.city = null;
    for (const C of this.cities) {
      const dc = Math.hypot(p.x - C.x, p.z - C.z);
      this.setPortcullis(C, this.authorized(C));
      if (Math.abs(dc - C.R) < 3.6 && !C.gates.some((G) => angDiff(Math.atan2(p.z - C.z, p.x - C.x), G.a) < G.half * 1.4) && !g.dungeon.active) { this.leap.city = C; this.leap.pos.copy(p); }
      C.gates.forEach((G, gi) => {
        const near = Math.hypot(p.x - G.x, p.z - G.z) < 110 && !g.dungeon.active;
        for (const s of [-1, 1]) {
          const key = `${C.key}:${gi}:${s}`, have = this.guards.get(key);
          if (near && !have) {
            const a = G.a + s * (GAP / 2 - 1.5) / C.R, post = V3(C.x + Math.cos(a) * (C.R + 3), 0, C.z + Math.sin(a) * (C.R + 3)); post.y = g.world.getHeight(post.x, post.z);
            const e = new GateGuard(g.world, post, C, gi * 2 + s); g.world.add(e); this.guards.set(key, e);
            g.world.interactables.push({ pos: e.pos, r: 4, label: `🛡 ${C.name} Gate Guard — Checkpoint`, kind: 'npc', cond: () => !e.removeMe, action: () => this.checkpoint(C) });
          } else if (!near && have) { have.removeMe = true; this.guards.delete(key); }
        }
      });
    }
    // monsters never pass through the walls: push them back out of every safe zone
    if (!this.exempt()) for (const e of g.world.hostilesOf('player')) {
      if (e.team !== 'enemy' || e.siegeTarget || e.tourney || e.fateTag || e.acadTag) continue;
      const s = this.safeAt(e.pos.x, e.pos.z); if (!s) continue;
      const dx = e.pos.x - s.x, dz = e.pos.z - s.z, d = Math.hypot(dx, dz) || 1, k = (s.r + 0.6) / d;
      e.pos.x = s.x + dx * k; e.pos.z = s.z + dz * k;
      if (e.target === pl && this.safeAt(p.x, p.z)) e.target = null;
    }
    // portals: draw only nearby; discovered dungeons show on the world map
    for (const P of this.portals) {
      const d = Math.hypot(p.x - P.D.x, p.z - P.D.z);
      P.grp.visible = d < 220 && !g.dungeon.active;
      if (d < 90 && !this.d.seenD[P.D.id]) { this.d.seenD[P.D.id] = true; bus.emit('toast', { text: `⛩ Dungeon discovered: ${P.D.name} (Lv ${P.D.level}) — marked on your map.`, color: '#9adfff' }); }
    }
    this.fog.update();
  }
}

// ================================================================================================
// Survival fog of war: a 140×140 bit grid over the whole planet (40 m cells), saved as base64.
// ================================================================================================
const FN = 140, CELL = (PLANET_HALF * 2) / FN, REVEAL = 110;
class FogOfWar {
  constructor(game, W) {
    this.game = game; this.W = W; this.d = W.d;
    this.bits = new Uint8Array(Math.ceil(FN * FN / 8));
    try { if (this.d.fog) { const s = atob(this.d.fog); for (let i = 0; i < Math.min(s.length, this.bits.length); i++) this.bits[i] = s.charCodeAt(i); } } catch { /* fresh fog */ }
    this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = FN;
    this.dirty = true; this.count = 0; for (const b of this.bits) for (let k = 0; k < 8; k++) this.count += (b >> k) & 1;
    const st = game.state, save = st.save.bind(st);
    st.save = (...a) => { this.store(); return save(...a); };
    this.patchMap();
  }
  get active() { const g = this.game; return g.state.worldMode !== 'creative' && !g.state.creative; }
  has(i, j) { const n = j * FN + i; return (this.bits[n >> 3] >> (n & 7)) & 1; }
  set(i, j) { const n = j * FN + i; if (!((this.bits[n >> 3] >> (n & 7)) & 1)) { this.bits[n >> 3] |= 1 << (n & 7); this.count++; this.dirty = true; } }
  cellOf(x, z) { return [Math.floor((x + PLANET_HALF) / CELL), Math.floor((z + PLANET_HALF) / CELL)]; }
  revealedAt(x, z) { const [i, j] = this.cellOf(x, z); return i >= 0 && j >= 0 && i < FN && j < FN && this.has(i, j); }
  update() {
    const p = this.game.player.pos, [ci, cj] = this.cellOf(p.x, p.z), rc = Math.ceil(REVEAL / CELL);
    if (this.game.dungeon?.active) return;
    for (let j = cj - rc; j <= cj + rc; j++) for (let i = ci - rc; i <= ci + rc; i++) {
      if (i < 0 || j < 0 || i >= FN || j >= FN) continue;
      const cx = -PLANET_HALF + (i + 0.5) * CELL, cz = -PLANET_HALF + (j + 0.5) * CELL;
      if ((cx - p.x) ** 2 + (cz - p.z) ** 2 < REVEAL * REVEAL) this.set(i, j);
    }
  }
  store() { let s = ''; for (const b of this.bits) s += String.fromCharCode(b); this.d.fog = btoa(s); }
  redraw() {
    if (!this.dirty) return; this.dirty = false;
    const c = this.cv.getContext('2d'), img = c.createImageData(FN, FN);
    for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { const k = (j * FN + i) * 4; img.data[k] = 14; img.data[k + 1] = 10; img.data[k + 2] = 28; img.data[k + 3] = this.has(i, j) ? 0 : 242; }
    c.putImageData(img, 0, 0);
  }
  patchMap() {
    const M = this.game.ui.map, draw = M.draw.bind(M);
    M.draw = () => {
      draw();
      const g = this.game, c = M.cv.getContext('2d'), W = M.cv.width;
      // discovered dungeons on the planet view (the kingdom view draws the core ones itself)
      if (M.planet) for (const D of DUNGEONS) if (this.W.d.seenD[D.id] || !this.active) { const [x, y] = M.toMap(D.x, D.z); c.font = '16px sans-serif'; c.fillStyle = '#fff'; c.fillText('⛩', x, y); }
      if (!this.active || g.dungeon.active) return;
      this.redraw();
      const span = M.planet ? PLANET_HALF : HALF, s0 = (-span + PLANET_HALF) / CELL, sw = (span * 2) / CELL;
      c.save(); c.imageSmoothingEnabled = true; c.drawImage(this.cv, s0, s0, sw, sw, 0, 0, W, W); c.restore();
      const p = g.player.pos, [px, py] = M.toMap(p.x, p.z);
      c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.arc(px, py, 6, 0, 7); c.fill(); c.stroke();
      c.font = '700 15px sans-serif'; c.textAlign = 'left'; c.fillStyle = 'rgba(10,6,30,.75)'; c.fillRect(8, 8, 250, 26); c.fillStyle = '#9adfff';
      c.fillText(`🌫 Fog of War · explored ${(this.count / (FN * FN) * 100).toFixed(1)}%`, 16, 22); c.textAlign = 'center';
    };
  }
}
void REGIONS;
