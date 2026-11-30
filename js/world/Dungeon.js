import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { mulberry32, pick, rand, randInt, hashString } from '../core/utils.js';
import { randomGear } from '../economy/Items.js';
import { ENEMY_TYPES } from './Enemy.js';
import { ELEMENTS } from '../skills/Elements.js';

const THEMES = {
  cave: { floor: 0x7a9a5a, wall: 0x6a6a58, torch: 0x80ff90, fog: 0x0a1a0e, el: 'nature' },
  crypt: { floor: 0x6a6a7a, wall: 0x4a4a5a, torch: 0x80a0ff, fog: 0x0a0a18, el: 'soul' },
  root: { floor: 0x4a8a70, wall: 0x4a6a4a, torch: 0x40ffd0, fog: 0x06201a, el: 'nature' },
  ice: { floor: 0x9ac0d8, wall: 0x7aa0c0, torch: 0xa0f0ff, fog: 0x102030, el: 'ice' },
  magma: { floor: 0x6a4a3a, wall: 0x5a3a2e, torch: 0xff6020, fog: 0x200804, el: 'fire' },
  abyss: { floor: 0x4a3060, wall: 0x3a2448, torch: 0xb040ff, fog: 0x0a0414, el: 'void' },
};
const TRAP = {
  spike: { color: 0x8a8a90, warn: 0xff3040, dmg: 0.14, status: 'bleed' },
  fire: { color: 0x6a2a10, warn: 0xff8020, dmg: 0.12, status: 'burn' },
  frost: { color: 0x4a6a8a, warn: 0x80e0ff, dmg: 0.08, status: 'chill' },
};
export const DUNGEON_ORIGIN = { x: 0, z: 2600 };
const TILE = 4, N = 56;

// Multi-floor procedural labyrinths in the Rift Realm: traps, treasure vaults, floor guardians, final guardian.
export class DungeonSystem {
  constructor(game) {
    this.game = game;
    this.active = null;
    this.group = null;
    this.colliders = [];
    this.ints = [];
    this.traps = [];
    if (!game.state.dungeons) game.state.dungeons = { cleared: {} };
  }
  contains(x, z) { return !!this.active && Math.abs(x - DUNGEON_ORIGIN.x) < N * TILE / 2 + 10 && Math.abs(z - DUNGEON_ORIGIN.z) < N * TILE / 2 + 10; }
  enter(D) {
    const g = this.game;
    if (this.active) this.exit(true);
    this.active = D; this.floor = 0;
    this.returnPos = g.player.pos.clone();
    this.theme = THEMES[D.theme] || THEMES.cave;
    this.buildFloor(1);
    bus.emit('bossIntro', { name: D.name, title: `LABYRINTH · ${D.floors} FLOORS · LV ${D.level}`, color: '#' + this.theme.torch.toString(16).padStart(6, '0') });
    g.audio.play('domain', { element: 'void', dur: 2 });
  }
  clearFloor() {
    const g = this.game;
    for (const e of g.world.entities) if (e.team === 'enemy' && this.contains(e.pos.x, e.pos.z)) { e.alive = false; e.removeMe = true; }
    if (this.group) { g.renderer.scene.remove(this.group); this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); this.group = null; }
    for (const c of this.colliders) c.minX = c.maxX = 1e9;
    this.colliders = [];
    g.world.interactables = g.world.interactables.filter((i) => !this.ints.includes(i));
    this.ints = []; this.traps = [];
    this.guardian = null; this.cleared = false;
  }
  addInt(it) { this.ints.push(it); this.game.world.interactables.push(it); return it; }
  buildFloor(f) {
    const g = this.game, D = this.active, T = this.theme;
    this.clearFloor();
    this.floor = f;
    const rng = mulberry32(hashString(D.id + f) + Math.floor(Date.now() / 3.6e6));
    const grid = new Uint8Array(N * N);
    const carve = (x0, z0, w, h, v = 1) => { for (let x = x0; x < x0 + w; x++) for (let z = z0; z < z0 + h; z++) if (x > 0 && z > 0 && x < N - 1 && z < N - 1) grid[z * N + x] = v; };
    const corridor = (ax, az, bx, bz) => {
      for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) for (let k = 0; k < 2; k++) if (grid[(az + k) * N + x] === 0) grid[(az + k) * N + x] = 2;
      for (let z = Math.min(az, bz); z <= Math.max(az, bz); z++) for (let k = 0; k < 2; k++) if (grid[z * N + bx + k] === 0) grid[z * N + bx + k] = 2;
    };
    // main labyrinth path: serpentine through a 4x4 cell grid
    const rooms = [];
    const nRooms = 6 + Math.min(4, Math.floor(D.level / 8)) + f;
    let cx = 2, cz = Math.floor(rng() * 4), dir = 1;
    const used = new Set();
    for (let r = 0; r < nRooms; r++) {
      used.add(cx + ',' + cz);
      const w = 6 + Math.floor(rng() * 4), h = 6 + Math.floor(rng() * 4);
      const bx = 3 + cx * 13, bz = 3 + cz * 13;
      const x0 = bx + Math.floor(rng() * (11 - w)), z0 = bz + Math.floor(rng() * (11 - h));
      carve(x0, z0, w, h);
      rooms.push({ x0, z0, w, h, cx: x0 + Math.floor(w / 2), cz: z0 + Math.floor(h / 2), gx: cx, gz: cz });
      // next cell (labyrinth walk, avoid revisits)
      const opts = [[cx + dir, cz], [cx, cz + 1], [cx, cz - 1], [cx - dir, cz]].filter(([x, z]) => x >= 0 && z >= 0 && x < 4 && z < 4 && !used.has(x + ',' + z));
      if (!opts.length) break;
      const [nx, nz] = opts[Math.floor(rng() * Math.min(opts.length, 2))];
      if (nx === cx) dir = -dir;
      cx = nx; cz = nz;
    }
    for (let i = 0; i < rooms.length - 1; i++) corridor(rooms[i].cx, rooms[i].cz, rooms[i + 1].cx, rooms[i + 1].cz);
    // treasure vault: a branch off a middle room into an unused cell
    let vault = null;
    for (let tries = 0; tries < 20 && !vault; tries++) {
      const base = rooms[1 + Math.floor(rng() * Math.max(1, rooms.length - 2))];
      const cands = [[base.gx + 1, base.gz], [base.gx - 1, base.gz], [base.gx, base.gz + 1], [base.gx, base.gz - 1]].filter(([x, z]) => x >= 0 && z >= 0 && x < 4 && z < 4 && !used.has(x + ',' + z));
      if (cands.length) { const [vx, vz] = cands[0]; const x0 = 5 + vx * 13, z0 = 5 + vz * 13; carve(x0, z0, 7, 7); vault = { x0, z0, w: 7, h: 7, cx: x0 + 3, cz: z0 + 3 }; corridor(base.cx, base.cz, vault.cx, vault.cz); }
    }
    // ---- geometry
    const group = new THREE.Group();
    const floors = [], walls = [];
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      if (grid[z * N + x]) floors.push([x, z, grid[z * N + x]]);
      else {
        let adj = false;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const xx = x + dx, zz = z + dz; if (xx >= 0 && zz >= 0 && xx < N && zz < N && grid[zz * N + xx]) adj = true; }
        if (adj) walls.push([x, z]);
      }
    }
    const wp = (x, z) => [DUNGEON_ORIGIN.x + (x - N / 2) * TILE + TILE / 2, DUNGEON_ORIGIN.z + (z - N / 2) * TILE + TILE / 2];
    this.wp = wp;
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    const fl = new THREE.InstancedMesh(new THREE.BoxGeometry(TILE, 0.5, TILE), new THREE.MeshLambertMaterial({ color: 0xffffff }), floors.length);
    floors.forEach(([x, z, v], i) => { const [px, pz] = wp(x, z); m4.makeTranslation(px, -0.25, pz); fl.setMatrixAt(i, m4); col.set(T.floor).multiplyScalar((v === 2 ? 0.75 : 0.85) + ((x * 7 + z * 13) % 5) * 0.06); fl.setColorAt(i, col); });
    fl.receiveShadow = true;
    const wl = new THREE.InstancedMesh(new THREE.BoxGeometry(TILE, 9, TILE), new THREE.MeshLambertMaterial({ color: 0xffffff }), walls.length);
    walls.forEach(([x, z], i) => { const [px, pz] = wp(x, z); m4.makeTranslation(px, 4.5, pz); wl.setMatrixAt(i, m4); col.set(T.wall).multiplyScalar(0.8 + ((x * 3 + z * 5) % 4) * 0.1); wl.setColorAt(i, col); this.colliders.push(g.world.colliders.addBox(px - TILE / 2, pz - TILE / 2, px + TILE / 2, pz + TILE / 2)); });
    wl.castShadow = true;
    const torches = walls.filter((_, i) => i % 8 === 0);
    const tm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: T.torch, toneMapped: false }), torches.length);
    torches.forEach(([x, z], i) => { const [px, pz] = wp(x, z); m4.makeTranslation(px, 4, pz); tm.setMatrixAt(i, m4); });
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(N * TILE, N * TILE), new THREE.MeshBasicMaterial({ color: 0x050308, side: THREE.DoubleSide }));
    ce.rotation.x = Math.PI / 2; ce.position.set(DUNGEON_ORIGIN.x, 9, DUNGEON_ORIGIN.z);
    group.add(fl, wl, tm, ce);
    // ---- traps (not in the first room or the vault)
    const startR = rooms[0];
    const trapTiles = floors.filter(([x, z]) => Math.abs(x - startR.cx) + Math.abs(z - startR.cz) > 8 && !(vault && Math.abs(x - vault.cx) < 4 && Math.abs(z - vault.cz) < 4) && rng() < 0.05 + f * 0.012);
    const tp = new THREE.InstancedMesh(new THREE.BoxGeometry(TILE * 0.9, 0.12, TILE * 0.9), new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, trapTiles.length));
    const sp = new THREE.InstancedMesh(new THREE.ConeGeometry(0.25, 1.4, 5), new THREE.MeshLambertMaterial({ color: 0xc8c8d0 }), Math.max(1, trapTiles.length * 4));
    trapTiles.forEach(([x, z], i) => {
      const [px, pz] = wp(x, z);
      const type = pick(D.traps);
      m4.makeTranslation(px, 0.06, pz); tp.setMatrixAt(i, m4); tp.setColorAt(i, col.set(TRAP[type].color));
      this.traps.push({ i, x: px, z: pz, type, t: rng() * 3, period: 2.6 + rng() * 1.4, hit: new Set() });
      for (let k = 0; k < 4; k++) { m4.makeScale(0.001, 0.001, 0.001); sp.setMatrixAt(i * 4 + k, m4); }
    });
    if (!trapTiles.length) { m4.makeScale(0, 0, 0); tp.setMatrixAt(0, m4); for (let k = 0; k < 4; k++) sp.setMatrixAt(k, m4); }
    this.trapMesh = tp; this.spikeMesh = sp;
    group.add(tp, sp);
    g.renderer.scene.add(group);
    this.group = group; this.rooms = rooms; this.torches = torches.map(([x, z]) => wp(x, z));
    // ---- portals
    const [sx, sz] = wp(startR.cx, startR.cz);
    const ring = (x, z, color) => { const m = new THREE.Mesh(new THREE.TorusGeometry(2, 0.3, 8, 24), new THREE.MeshBasicMaterial({ color, toneMapped: false })); m.position.set(x, 2.5, z); group.add(m); return m; };
    this.portal = ring(sx - 6, sz, T.torch);
    this.addInt({ pos: new THREE.Vector3(sx - 6, 0, sz), r: 4, label: 'Leave Dungeon', kind: 'exit', action: () => this.exit() });
    // ---- monsters
    const lvl = D.level + (f - 1) * 2;
    rooms.forEach((r, i) => {
      if (i === 0 || i === rooms.length - 1) return;
      const n = randInt(2, 4) + Math.floor(D.level / 12) + Math.floor(f / 2);
      for (let k = 0; k < n; k++) { const [px, pz] = wp(r.x0 + 1 + Math.floor(rng() * (r.w - 2)), r.z0 + 1 + Math.floor(rng() * (r.h - 2))); g.spawner.spawnEnemy(pick(D.mobs), new THREE.Vector3(px, 0, pz), lvl); }
    });
    // ---- treasure vault: chests guarded by a vault keeper
    if (vault) {
      const [vx, vz] = wp(vault.cx, vault.cz);
      const keeper = { id: 'vault', name: `Vault Keeper of ${D.name.split(' ').slice(-1)}`, title: 'Treasure Guardian', type: pick(D.mobs), scale: 1.5, hp: 4, element: T.el, skills: [`${T.el}:nova:shatter`, `${T.el}:barrage:homing`] };
      g.spawner.spawnEnemy(keeper.type, new THREE.Vector3(vx, 0, vz + 4), lvl + 2, { elite: keeper, element: T.el });
      for (let k = 0; k < 3; k++) this.chest(vx - 4 + k * 4, vz - 4, 'vault');
    }
    // ---- floor / dungeon guardian
    const last = rooms[rooms.length - 1];
    const [bx, bz] = wp(last.cx, last.cz);
    this.bossPos = new THREE.Vector3(bx, 0, bz);
    if (f < D.floors) {
      const ty = pick(D.mobs);
      const def = { id: 'fg', name: `Floor ${f} Guardian: ${ENEMY_TYPES[ty].name}`, title: `${D.name} · B${f}F`, type: ty, scale: 1.8, hp: 6, element: T.el, skills: [`${T.el}:meteor:multicast`, `${T.el}:nova:colossal`, `${T.el}:chain:multicast`] };
      this.guardian = g.spawner.spawnEnemy(ty, this.bossPos, lvl + 3, { elite: def, element: T.el });
    } else {
      const BT = ENEMY_TYPES[D.boss];
      const sk = BT.skills || [`${T.el}:meteor:multicast`, `${T.el}:nova:colossal`];
      const def = { id: 'dg_' + D.id, type: D.boss, name: `Dungeon Guardian: ${BT.name}`, title: `MASTER OF ${D.name.toUpperCase()}`, scale: 1.1, hp: 2.6, phaseNames: ['Awakened', 'Unbound Fury'], patterns: ['scatter', 'rings', 'barrage', 'line'], phaseSkills: [sk.slice(0, 2), sk], transform: T.el };
      this.guardian = g.spawner.spawnEnemy(D.boss, this.bossPos, lvl + 4, { worldBoss: def });
    }
    g.travel.teleportTo(sx, sz, 0.5, true);
    bus.emit('toast', { text: `⛩ ${D.name} — Floor ${f}/${D.floors}. ${f < D.floors ? 'Defeat the Floor Guardian to open the stairs.' : 'The Dungeon Guardian awaits in the deepest chamber!'} Beware of traps!`, cls: 'levelup' });
  }
  chest(x, z, kind) {
    const g = this.game;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.1), new THREE.MeshToonMaterial({ color: kind === 'final' ? 0xffd040 : 0xc89020 }));
    mesh.position.set(x, 0.6, z);
    this.group.add(mesh);
    const c = { mesh, opened: false, kind };
    this.addInt({ pos: new THREE.Vector3(x, 0, z), r: 3, label: kind === 'final' ? 'Open the Guardian\'s Hoard' : 'Open Treasure Chest', kind: 'chest', cond: () => !c.opened, action: () => this.openChest(c) });
    return c;
  }
  openChest(c) {
    const g = this.game, D = this.active;
    if (c.opened) return;
    c.opened = true;
    const tierB = g.divine?.d.tier || 0;
    const gold = Math.round((120 + D.level * 30) * (c.kind === 'final' ? 4 : 1) * (1 + tierB * 0.3));
    g.player.addGold(gold);
    const tier = Math.min(4, Math.floor(D.level / 6) + (c.kind === 'final' ? 1 : 0));
    if (c.kind === 'final' || Math.random() < 0.5) g.inventory.addGear(randomGear(tier));
    g.inventory.add(pick(['elixir', 'phoenix', 'hi_potion', 'taming_charm', 'return_scroll']), 1);
    g.inventory.add(pick(['mithril_ore', 'spirit_essence', 'adamantite', 'abyss_shard', 'golem_heart']), randInt(1, 3) + (c.kind === 'final' ? 3 : 0));
    g.fx.pillar(c.mesh.position, 0xffd36a, 1.5, 15, 0.8);
    g.audio.play('coin'); g.audio.play('levelup');
    bus.emit('toast', { text: `💰 Treasure! +${gold} gold and loot.` });
    c.mesh.scale.y = 0.5;
  }
  exit(silent = false) {
    const g = this.game;
    if (!this.active) return;
    const D = this.active;
    this.clearFloor();
    this.active = null;
    g.sky.ambientBoost = 0;
    const f = g.renderer.scene.fog; f.near = 60; f.far = g.renderer.q.fogFar;
    if (!silent) {
      const back = this.returnPos || new THREE.Vector3(D.x, 0, D.z);
      g.travel.teleportTo(back.x + 6, back.z + 6, undefined, true);
      bus.emit('toast', { text: `Returned from ${D.name}.` });
    }
  }
  update(dt) {
    const g = this.game;
    if (!this.active) return;
    const D = this.active, T = this.theme;
    const f = g.renderer.scene.fog;
    f.color.setHex(T.fog); f.near = 14; f.far = 95;
    g.sky.ambientBoost = 1.1;
    if (this.portal) this.portal.rotation.y += dt;
    if (this.stairs) this.stairs.rotation.z += dt * 2;
    if (Math.random() < 0.3 && this.torches.length) { const [x, z] = pick(this.torches); g.particles.burst({ pos: new THREE.Vector3(x, 4.3, z), count: 1, color: T.torch, speed: 0.3, up: 1.5, life: 0.7, size: 0.6 }); }
    // traps
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    let dirty = false;
    const pl = g.player;
    for (const tr of this.traps) {
      tr.t += dt;
      const ph = tr.t % tr.period;
      const warn = ph > tr.period - 0.8, active = ph < 0.6;
      const near = Math.abs(pl.pos.x - tr.x) < 40 && Math.abs(pl.pos.z - tr.z) < 40;
      if (!near) continue;
      const R = TRAP[tr.type];
      const state = active ? 2 : warn ? 1 : 0;
      if (state !== tr.state) {
        tr.state = state; dirty = true;
        this.trapMesh.setColorAt(tr.i, col.set(state === 1 ? R.warn : state === 2 ? 0xffffff : R.color));
        for (let k = 0; k < 4; k++) {
          if (tr.type === 'spike' && state === 2) m4.makeTranslation(tr.x + (k % 2 - 0.5) * 1.6, 0.7, tr.z + (Math.floor(k / 2) - 0.5) * 1.6); else m4.makeScale(0.001, 0.001, 0.001);
          this.spikeMesh.setMatrixAt(tr.i * 4 + k, m4);
        }
        if (state === 2) { tr.hit.clear(); if (tr.type !== 'spike') g.particles.burst({ pos: new THREE.Vector3(tr.x, 0.5, tr.z), count: 14, color: R.warn, color2: 0xffffff, speed: 2, up: 9, gravity: tr.type === 'fire' ? -2 : 4, life: 0.7, size: 1, radius: 1.4 }); }
      }
      if (state === 2) {
        for (const e of g.world.alliesOf('player')) {
          if (tr.hit.has(e) || Math.abs(e.pos.x - tr.x) > TILE / 2 || Math.abs(e.pos.z - tr.z) > TILE / 2 || e.pos.y > 2) continue;
          tr.hit.add(e);
          g.world.damage(e, e.maxHp * R.dmg, { status: R.status, color: '#' + R.warn.toString(16).padStart(6, '0'), noKnock: true });
          if (e === pl) { g.rig.addShake(0.2); g.audio.play('hit'); }
        }
      }
    }
    if (dirty) { this.trapMesh.instanceColor.needsUpdate = true; this.spikeMesh.instanceMatrix.needsUpdate = true; }
    // guardian defeated
    if (this.guardian && !this.guardian.alive && !this.cleared) {
      this.cleared = true;
      if (this.floor < D.floors) {
        bus.emit('toast', { text: `🏆 Floor ${this.floor} cleared! The stairs to Floor ${this.floor + 1} have opened.`, cls: 'levelup' });
        this.chest(this.bossPos.x - 4, this.bossPos.z, 'floor');
        this.stairs = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.35, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffd36a, toneMapped: false }));
        this.stairs.position.set(this.bossPos.x + 5, 2.5, this.bossPos.z); this.group.add(this.stairs);
        const next = this.floor + 1;
        this.addInt({ pos: new THREE.Vector3(this.bossPos.x + 5, 0, this.bossPos.z), r: 4, label: `Descend to Floor ${next}`, kind: 'stairs', action: () => { this.stairs = null; this.buildFloor(next); } });
      } else {
        g.state.dungeons.cleared[D.id] = (g.state.dungeons.cleared[D.id] || 0) + 1;
        g.guild.onDungeonCleared(D.id);
        bus.emit('bossIntro', { name: `${D.name} CONQUERED`, title: 'THE GUARDIAN\'S HOARD AWAITS', color: '#ffd36a' });
        this.chest(this.bossPos.x, this.bossPos.z, 'final');
        this.portal.position.set(this.bossPos.x + 5, 2.5, this.bossPos.z);
        this.addInt({ pos: new THREE.Vector3(this.bossPos.x + 5, 0, this.bossPos.z), r: 4, label: 'Leave Dungeon', kind: 'exit', action: () => this.exit() });
      }
    }
    void rand; void ELEMENTS;
  }
}
