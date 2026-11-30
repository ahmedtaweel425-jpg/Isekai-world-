import * as THREE from 'three';
import { buildStructure, STRUCTURES } from '../kingdom/Architecture.js';
import { MeshKit } from '../character/CharacterBuilder.js';
import { BUILDINGS } from '../kingdom/Buildings.js';
import { REGIONS, CIRCLES, VILLAGES, DUNGEONS, NODE_FIELDS } from './Regions.js';
import { NPC } from './Allies.js';
import { COMPANIONS } from '../character/Companions.js';
import { ITEMS } from '../economy/Items.js';
import { mulberry32, rand, pick, TAU } from '../core/utils.js';
import { bus } from '../core/EventBus.js';

const DUNGEON_COLORS = { cave: 0x60ff90, root: 0x40ffd0, magma: 0xff6020, abyss: 0xb040ff, crypt: 0x80a0ff, ice: 0xa0f0ff };
const NODE_DEF = {
  herb: { items: [['moonleaf', 0.75], ['frostcap', 0.25]], color: 0x60e060, label: 'Herbs' },
  spirit: { items: [['spirit_moss', 0.8], ['spirit_essence', 0.2]], color: 0x60ffd8, label: 'Spirit Moss' },
  fireherb: { items: [['fireblossom', 1]], color: 0xff6030, label: 'Fireblossom' },
  bloodroot: { items: [['bloodroot', 1]], color: 0xc02040, label: 'Bloodroot' },
  ore: { items: [['iron_ore', 0.65], ['stone', 0.35]], color: 0xc0c8d8, label: 'Ore Vein', rock: true },
  mithril: { items: [['mithril_ore', 0.7], ['adamantite', 0.3]], color: 0x80ffe0, label: 'Mithril Vein', rock: true },
  abyss: { items: [['abyss_shard', 0.6], ['stone', 0.4]], color: 0xb040ff, label: 'Abyss Crystal', rock: true },
  wood: { items: [['wood', 1]], color: 0x8a5a3a, label: 'Lumber', rock: true },
};

// Places every landmark of the open world and owns their idle animations.
export class WorldBuilder {
  constructor(game) {
    this.game = game;
    this.anims = [];
    this.placed = [];
    this.nodes = [];
    this.rng = mulberry32(77);
  }
  get world() { return this.game.world; }
  ground(x, z, w = 4, d = 4, yaw = 0) {
    const t = this.game.terrain;
    let m = Infinity;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [dx, dz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [0, 0]]) m = Math.min(m, t.getHeight(x + dx * c + dz * s, z - dx * s + dz * c));
    return m;
  }
  place(type, x, z, yaw = 0, opts = {}) {
    const def = STRUCTURES[type] || BUILDINGS[type] || { w: 4, d: 4 };
    const res = buildStructure(type, opts.seed ?? Math.floor(this.rng() * 1e6), opts.level || 1, opts);
    const y = opts.y ?? this.ground(x, z, def.w, def.d, yaw) - (opts.sink ?? 0.3);
    MeshKit.texturize(res.group);
    res.group.position.set(x, y, z);
    res.group.rotation.y = yaw;
    if (opts.scale) res.group.scale.setScalar(opts.scale);
    this.game.renderer.scene.add(res.group);
    const sc = opts.scale || 1;
    if (!def.noCollide && !opts.noCollide && def.w > 0) {
      const ca = Math.abs(Math.cos(yaw)), sa = Math.abs(Math.sin(yaw));
      const hw = def.w / 2 * sc, hd = def.d / 2 * sc;
      const ex = hw * ca + hd * sa, ez = hw * sa + hd * ca;
      res.collider = this.world.colliders.addBox(x - ex, z - ez, x + ex, z + ez);
    }
    for (const a of res.anim || []) this.anims.push({ ...a, group: res.group, base: a.base ?? (a.obj ? a.obj.position.y : 0) });
    const p = { ...res, def, x, z, y, yaw };
    this.placed.push(p);
    return p;
  }
  npc(x, z, role, opts = {}) {
    const n = new NPC(this.world, new THREE.Vector3(x, this.world.getHeight(x, z, opts.y ?? 999), z), role, opts);
    if (opts.y !== undefined) n.pos.y = opts.y;
    this.world.add(n);
    return n;
  }
  circle(C) {
    const p = this.place('teleportCircle', C.x, C.z, 0, { noCollide: true, sink: 0 });
    this.world.interactables.push({ pos: new THREE.Vector3(C.x, p.y, C.z), r: 5, label: `Teleport Circle: ${C.name}`, kind: 'circle', id: C.id, action: () => this.game.ui.openMap(true) });
  }

  build() {
    const W = this.world;
    // ================================================================ AURELIA
    const A = REGIONS.aurelia;
    this.place('castle', 0, -78, 0, { seed: 7 });
    const th = this.place('throneHall', -62, -40, Math.PI / 2, { seed: 3, noCollide: true, sink: 0 });
    this.addHallColliders(th, 26, 38);
    this.place('fountain', 0, 0, 0, { seed: 3 });
    this.place('goddessStatue', -24, -18, Math.PI / 4, { seed: 1 });
    W.interactables.push({ pos: new THREE.Vector3(-24, this.game.terrain.getHeight(-24, -18), -18), r: 6, label: 'Goddess Statue: Divine Reincarnation', kind: 'divine', action: () => this.game.ui.openDivine() });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; this.place('stall', Math.cos(a) * 22, Math.sin(a) * 22 + 4, -a - Math.PI / 2, { seed: 30 + i }); }
    this.place('guildhq', 58, -12, -Math.PI / 2, { seed: 11 });
    this.place('colosseum', 72, 64, 0, { noCollide: true, sink: 0 });
    this.addColosseumColliders(72, 64);
    this.place('blacksmith', -40, 30, Math.PI / 2, { seed: 4 });
    this.place('alchemyLab', -44, 6, Math.PI / 2, { seed: 4 });
    this.place('tower', 40, -52, 0, { seed: 5 });
    const homes = [[-26, 52], [-46, 64], [-14, 78], [20, 92], [-60, 84], [40, 24], [-74, 30], [-84, -14], [86, -40], [94, 0], [30, -40], [-30, -100], [36, -104]];
    homes.forEach(([x, z], i) => this.place(i % 3 === 0 ? 'manor' : 'house', x, z, Math.atan2(-x, -z) + Math.PI, { seed: 100 + i }));
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * TAU;
      if (Math.abs(Math.cos(a)) > 0.985 || Math.abs(Math.sin(a)) > 0.985) continue;
      this.place('wallSeg', Math.cos(a) * 120, Math.sin(a) * 120, -a + Math.PI / 2, { seed: i });
    }
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) this.place('gate', Math.cos(a) * 120, Math.sin(a) * 120, -a + Math.PI / 2, { noCollide: true });
    for (let i = 0; i < 10; i++) { this.place('lamp', 4.5, 12 + i * 10, 0, { noCollide: true }); this.place('lamp', -4.5, 12 + i * 10, 0, { noCollide: true }); }
    // ================================================================ SYLVANOR
    const S = REGIONS.sylvanor;
    this.place('spiritTree', S.x, S.z - 30, 0, { seed: 9 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; this.place('spiritTree', S.x + Math.cos(a) * 85, S.z + Math.sin(a) * 85, a, { scale: 0.42, seed: 20 + i }); }
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU + 0.5;
      const x = S.x + Math.cos(a) * 55, z = S.z + Math.sin(a) * 55;
      const gy = this.game.terrain.getHeight(x, z);
      const y = gy + 26 + i * 6;
      const sh = this.place('floatingShrine', x, z, a, { y, seed: 40 + i, noCollide: true });
      const plat = { x, z, r: 8.6, y: y + 1.3, group: sh.group };
      W.platforms.push(plat);
      sh.platform = plat;
      W.interactables.push({ pos: new THREE.Vector3(x, gy, z), r: 5, label: 'Ascend to Floating Shrine', kind: 'ascend', action: () => this.game.travel.teleportTo(x, z - 2, plat.y + 0.5) });
      W.interactables.push({ pos: new THREE.Vector3(x, y + 1.3, z - 2), r: 5, label: 'Pray at Spirit Shrine (blessing) / Descend', kind: 'shrine', action: () => this.shrineBlessing(x, z) });
      this.anims.push({ kind: 'beam', x, z, y0: gy, y1: y });
    }
    ['house', 'tower', 'house', 'alchemyLab', 'house', 'manor'].forEach((t, i) => { const a = i / 6 * TAU + 0.6; this.place(t, S.x + Math.cos(a) * 38, S.z + 10 + Math.sin(a) * 38, -a, { seed: 200 + i }); });
    // ================================================================ VALKORATH
    const V = REGIONS.valkorath;
    this.place('dwarfHall', V.x, V.z - 70, 0, { seed: 2 });
    this.place('forge', V.x - 40, V.z - 20, Math.PI / 2, { seed: 2 });
    this.place('forge', V.x + 42, V.z - 30, -Math.PI / 2, { seed: 6 });
    this.place('fortress', V.x + 10, V.z + 55, 0, { seed: 3 });
    this.addFortressColliders(V.x + 10, V.z + 55);
    this.place('blacksmith', V.x - 30, V.z + 20, Math.PI / 2, { seed: 8 });
    ['house', 'house', 'barracks', 'house'].forEach((t, i) => this.place(t, V.x + 30 + i * 3, V.z + 5 - i * 14, -Math.PI / 2, { seed: 300 + i }));
    for (let i = 0; i < 6; i++) this.place('campfire', V.x + rand(-30, 30), V.z + rand(-10, 30), 0, { noCollide: true, sink: 0 });
    // ================================================================ NETHERIS
    const N = REGIONS.netheris;
    this.place('citadel', N.x + 30, N.z + 40, -Math.PI / 4, { seed: 5 });
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; this.place('obsidianTower', N.x + Math.cos(a) * 80, N.z + Math.sin(a) * 80, a, { seed: 50 + i, h: 26 + (i % 3) * 8 }); }
    for (const [cx, cz] of [[N.x - 80, N.z + 40], [N.x + 70, N.z - 70], [N.x - 30, N.z + 110]]) {
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; this.place('demonTent', cx + Math.cos(a) * 14, cz + Math.sin(a) * 14, -a - Math.PI / 2, { seed: i }); }
      this.place('campfire', cx, cz, 0, { noCollide: true, sink: 0 });
    }
    // ================================================================ FRONTIER (player's future kingdom)
    const F = REGIONS.frontier;
    this.game.kingdom.setupFrontier(F);
    // ================================================================ VILLAGES
    VILLAGES.forEach((Vg, vi) => {
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + vi; this.place(i === 5 ? 'stall' : 'house', Vg.x + Math.cos(a) * 20, Vg.z + Math.sin(a) * 20, -a - Math.PI / 2, { seed: 500 + vi * 10 + i }); }
      this.place('fountain', Vg.x, Vg.z, 0, { seed: vi });
    });
    for (const C of CIRCLES) this.circle(C);
    // ================================================================ DUNGEON GATES
    for (const D of DUNGEONS) {
      const p = this.place('dungeonGate', D.x, D.z, Math.atan2(-D.x, -D.z), { color: DUNGEON_COLORS[D.theme], noCollide: true });
      W.interactables.push({ pos: new THREE.Vector3(D.x, p.y, D.z), r: 6, label: `Enter Dungeon: ${D.name} (Lv.${D.level})`, kind: 'dungeon', id: D.id, action: () => this.game.dungeon.enter(D) });
    }
    this.spawnNPCs();
    this.buildNodes();
  }
  addHallColliders(p, w, d) {
    // walls of the throne hall (rotated by yaw = PI/2: local x->-z, local z->x)
    const c = this.world.colliders;
    const yaw = p.yaw, cs = Math.cos(yaw), sn = Math.sin(yaw);
    const toW = (lx, lz) => [p.x + lx * cs + lz * sn, p.z - lx * sn + lz * cs];
    const seg = (lx0, lz0, lx1, lz1) => { const [ax, az] = toW(lx0, lz0), [bx, bz] = toW(lx1, lz1); c.addBox(Math.min(ax, bx) - 0.5, Math.min(az, bz) - 0.5, Math.max(ax, bx) + 0.5, Math.max(az, bz) + 0.5); };
    seg(-w / 2, -d / 2, -w / 2, d / 2); seg(w / 2, -d / 2, w / 2, d / 2); seg(-w / 2, -d / 2, w / 2, -d / 2);
    seg(-w / 2, d / 2, -3.6, d / 2); seg(3.6, d / 2, w / 2, d / 2);   // front façade, doorway open in the middle
    this.world.platforms.push({ minX: Math.min(...[toW(-w / 2, -d / 2)[0], toW(w / 2, d / 2)[0]]), maxX: Math.max(...[toW(-w / 2, -d / 2)[0], toW(w / 2, d / 2)[0]]), minZ: Math.min(...[toW(-w / 2, -d / 2)[1], toW(w / 2, d / 2)[1]]), maxZ: Math.max(...[toW(-w / 2, -d / 2)[1], toW(w / 2, d / 2)[1]]), y: p.y + 1 });
    const [tx, tz] = toW(0, -15);
    this.throne = { x: tx, z: tz, y: p.y + 3.4 };
  }
  addColosseumColliders(cx, cz) {
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU;
      if (Math.abs(Math.sin(a)) < 0.12) continue;
      const x = cx + Math.cos(a) * 44, z = cz + Math.sin(a) * 44;
      this.world.colliders.addCircle(x, z, 5);
    }
    this.colosseum = { x: cx, z: cz };
    this.world.interactables.push({ pos: new THREE.Vector3(cx, this.game.terrain.getHeight(cx, cz), cz), r: 8, label: 'Royal Colosseum: Tournament & Gauntlet', kind: 'arena', action: () => this.game.ui.openTournament() });
  }
  addFortressColliders(cx, cz) {
    const c = this.world.colliders, W = 20;
    c.addBox(cx - W, cz - W - 1.5, cx + W, cz - W + 1.5);
    c.addBox(cx - W - 1.5, cz - W, cx - W + 1.5, cz + W);
    c.addBox(cx + W - 1.5, cz - W, cx + W + 1.5, cz + W);
    c.addBox(cx - W, cz + W - 1.5, cx - 4, cz + W + 1.5);
    c.addBox(cx + 4, cz + W - 1.5, cx + W, cz + W + 1.5);
    c.addBox(cx - 7, cz - 10, cx + 7, cz + 2);
  }
  shrineBlessing(x, z) {
    const g = this.game, pl = g.player;
    if ((this.blessT || 0) > performance.now()) { g.travel.teleportTo(x, z + 12); return; }
    this.blessT = performance.now() + 60000;
    g.inventory.buffs.might = 120; g.inventory.buffs.iron = 120; g.inventory.buffs.swift = 120;
    pl.heal(pl.maxHp); pl.gainMana(pl.maxMp);
    g.fx.pillar(pl.pos, 0x60ffd8, 3, 40, 1.5);
    g.audio.play('levelup');
    bus.emit('toast', { text: '🌸 The Spirit Shrine blesses you: Might, Iron Skin & Swiftness (120s). Interact again to descend.', cls: 'levelup' });
  }
  spawnNPCs() {
    const S = REGIONS.sylvanor, V = REGIONS.valkorath, N = REGIONS.netheris;
    // Aurelia
    if (this.throne) this.npc(this.throne.x, this.throne.z, 'ruler', { region: 'aurelia', y: this.throne.y - 0.2, static: true });
    this.npc(0, 30, 'merchant', { shop: 'aurelia' });
    this.npc(52, -12, 'guild');
    this.npc(-34, 30, 'blacksmith');
    this.npc(-38, 6, 'alchemist');
    for (let i = 0; i < 10; i++) { const a = rand(0, TAU), r = rand(15, 90); this.npc(Math.cos(a) * r, Math.sin(a) * r, 'villager'); }
    // Sylvanor
    this.npc(S.x, S.z - 4, 'ruler', { region: 'sylvanor' });
    this.npc(S.x + 18, S.z + 12, 'merchant', { shop: 'sylvanor', app: { race: 'highelf' } });
    this.npc(S.x - 20, S.z + 26, 'alchemist', { app: { race: 'highelf' } });
    for (let i = 0; i < 5; i++) this.npc(S.x + rand(-40, 40), S.z + rand(-10, 40), 'villager', { app: { race: 'highelf' } });
    // Valkorath
    this.npc(V.x, V.z - 58, 'ruler', { region: 'valkorath' });
    this.npc(V.x + 12, V.z + 10, 'merchant', { shop: 'valkorath', app: { race: 'dwarf' } });
    this.npc(V.x - 34, V.z + 20, 'blacksmith', { app: { race: 'dwarf' } });
    for (let i = 0; i < 6; i++) this.npc(V.x + rand(-30, 30), V.z + rand(-20, 30), 'villager', { app: { race: pick(['dwarf', 'beastkin']) } });
    // Netheris
    this.npc(N.x - 40, N.z - 60, 'merchant', { shop: 'netheris', app: { race: 'demonkin', horns: 'ram' } });
    this.npc(N.x + 10, N.z + 14, 'ruler', { region: 'netheris' });
    // Villages
    VILLAGES.forEach((Vg) => { this.npc(Vg.x + 6, Vg.z + 4, 'merchant', { shop: 'village' }); for (let i = 0; i < 3; i++) this.npc(Vg.x + rand(-15, 15), Vg.z + rand(-15, 15), 'villager'); });
    // Companions waiting to be recruited
    for (const [k, C] of Object.entries(COMPANIONS)) if (!this.game.party.isRecruited(k)) this.npc(C.x, C.z, 'companion', { companion: k });
  }
  buildNodes() {
    const W = this.world, T = this.game.terrain;
    const geos = { plant: new THREE.ConeGeometry(0.35, 1.2, 5).translate(0, 0.6, 0), rock: new THREE.DodecahedronGeometry(1, 0), crystal: new THREE.OctahedronGeometry(0.5, 0) };
    const lists = {};
    for (const [kind, cx, cz, r, n] of NODE_FIELDS) {
      for (let i = 0; i < n; i++) {
        let x, z, h, tries = 0;
        do { const a = this.rng() * TAU, rr = Math.sqrt(this.rng()) * r; x = cx + Math.cos(a) * rr; z = cz + Math.sin(a) * rr; h = T.getHeight(x, z); tries++; } while ((h < 1.5 || T.isLava(x, z, h - 1)) && tries < 10);
        (lists[kind] ||= []).push({ x, z, h });
      }
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    for (const [kind, list] of Object.entries(lists)) {
      const D = NODE_DEF[kind];
      const base = new THREE.InstancedMesh(D.rock ? geos.rock : geos.plant, new THREE.MeshLambertMaterial({ color: D.rock ? 0x6a6470 : 0x3a8a3a }), list.length);
      const glow = new THREE.InstancedMesh(D.rock ? geos.crystal : new THREE.SphereGeometry(0.22, 6, 4), new THREE.MeshBasicMaterial({ color: D.color, toneMapped: false }), list.length * 3);
      list.forEach((n, i) => {
        q.identity(); p.set(n.x, n.h + (D.rock ? 0.4 : 0), n.z); s.set(D.rock ? 1.2 : 1, D.rock ? 0.8 : 1, D.rock ? 1.2 : 1);
        m4.compose(p, q, s); base.setMatrixAt(i, m4);
        for (let k = 0; k < 3; k++) {
          const a = k * 2.1;
          p.set(n.x + Math.cos(a) * 0.5, n.h + (D.rock ? 1.0 : 1.1 + k * 0.1), n.z + Math.sin(a) * 0.5);
          q.setFromEuler(new THREE.Euler(0.3 * Math.cos(a), 0, 0.3 * Math.sin(a))); s.setScalar(D.rock ? 0.8 : 1);
          m4.compose(p, q, s); glow.setMatrixAt(i * 3 + k, m4);
        }
        const node = { kind, x: n.x, z: n.z, h: n.h, i, base, glow, respawn: 0, D };
        this.nodes.push(node);
        W.interactables.push({ pos: new THREE.Vector3(n.x, n.h, n.z), r: 3.2, label: `Gather ${D.label}`, kind: 'node', node, cond: () => node.respawn <= 0, action: () => this.gather(node) });
      });
      col.set(D.color);
      base.castShadow = true;
      this.game.renderer.scene.add(base, glow);
    }
  }
  setNodeVisible(node, on) {
    const m4 = new THREE.Matrix4();
    for (let k = 0; k < 3; k++) {
      node.glow.getMatrixAt(node.i * 3 + k, m4);
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      m4.decompose(p, q, s); s.setScalar(on ? (node.D.rock ? 0.8 : 1) : 0.0001);
      m4.compose(p, q, s); node.glow.setMatrixAt(node.i * 3 + k, m4);
    }
    node.glow.instanceMatrix.needsUpdate = true;
  }
  gather(node) {
    const g = this.game;
    const roll = Math.random();
    let acc = 0, id = node.D.items[0][0];
    for (const [it, ch] of node.D.items) { acc += ch; if (roll <= acc) { id = it; break; } }
    const n = 1 + (Math.random() < 0.4 ? 1 : 0) + (g.kingdom.edictActive('tithe') && node.D.rock ? 1 : 0);
    g.inventory.add(id, n, true);
    bus.emit('toast', { text: `+${n} ${ITEMS[id].icon} ${ITEMS[id].name}` });
    g.particles.burst({ pos: new THREE.Vector3(node.x, node.h + 1, node.z), count: 14, color: node.D.color, speed: 4, up: 3, life: 0.6, size: 0.4, shape: 3 });
    g.audio.play(node.D.rock ? 'hit' : 'coin');
    g.player.forceAction(node.D.rock ? 'slash3' : 'castUp', 0.5);
    node.respawn = 90;
    this.setNodeVisible(node, false);
  }
  update(dt, t) {
    const pt = this.game.particles;
    for (const a of this.anims) {
      switch (a.kind) {
        case 'bob': a.obj.position.y = a.base + Math.sin(t * a.speed) * 0.3; break;
        case 'spin': a.obj.rotation.y += dt * (a.speed ?? 1.2); break;
        case 'spinZ': a.obj.rotation.z += dt * 1.5; break;
        case 'bobspin': a.obj.rotation.y += dt * 1.5; a.obj.position.y = a.base + Math.sin(t * 2) * 0.3; break;
        case 'smoke': if (Math.random() < 0.15) pt.burst({ pos: a.group.localToWorld(new THREE.Vector3(a.x, a.y, a.z)), count: 1, color: 0x302828, speed: 0.5, up: 3, life: 3, size: 3, sizeEnd: 6, additive: false, shape: 4, alpha: 0.5, gravity: -0.5 }); break;
        case 'fire': if (Math.random() < 0.35) pt.burst({ pos: a.group.localToWorld(new THREE.Vector3(0, a.y, 0)), count: 1, color: 0xff6020, color2: 0xffd040, speed: 0.5, up: 2.5, life: 0.8, size: 0.9, gravity: -1 }); break;
        case 'bubbles': if (Math.random() < 0.1) pt.burst({ pos: a.group.localToWorld(new THREE.Vector3(a.x, a.y, a.z)), count: 1, color: 0x70ff80, speed: 0.3, up: 1, life: 1, size: 0.4, shape: 2 }); break;
        case 'beam': if (Math.random() < 0.3) pt.burst({ pos: new THREE.Vector3(a.x + rand(-1, 1), a.y0 + rand(0, a.y1 - a.y0), a.z + rand(-1, 1)), count: 1, color: 0x80fff0, speed: 0.2, up: 3, life: 1.2, size: 0.5, shape: 1 }); break;
        default: break;
      }
    }
    for (const p of this.placed) if (p.platform) p.platform.y = p.group.position.y + (p.anim?.[0]?.obj?.position.y || 0) + 1.3;
    for (const n of this.nodes) if (n.respawn > 0) { n.respawn -= dt; if (n.respawn <= 0) this.setNodeVisible(n, true); }
  }
}
