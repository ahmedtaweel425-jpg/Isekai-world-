import * as THREE from 'three';
import { CORE_HALF, PLANET_HALF, SEA_FLOOR, CONTINENTS, SPIRES, CALAMITY, outerHeight, outerColor, outerBiome } from './Geography.js';
import { HALF, WORLD_SIZE } from './Terrain.js';
import { getMaterialFamily, patchGradeMaterial } from '../engine/Textures.js';
import { SHARED, MeshKit } from '../character/CharacterBuilder.js';
import { buildDragon } from './MonsterModels.js';
import { mulberry32 } from '../core/utils.js';
import { bus } from '../core/EventBus.js';

// ================================================================================================
// Planet streaming. The detailed original map stays as one high-resolution mesh; everything
// beyond it (open ocean, the Dragon Archipelago, the Calamity Continent) is generated in
// 256 m chunks around the player and freed again when far away. Coordinates stay within
// ±2.8 km, where 32-bit floats are still sub-millimetre precise, so no origin shifting is needed.
// ================================================================================================
const CH = 256;
const NCH = Math.ceil((PLANET_HALF * 2) / CH);
const DRAGON_COLORS = [[0xe8b040, 0xfff0b0], [0xc8302a, 0xffb080], [0x3a80d8, 0xc0e8ff], [0xe8c040, 0xffffff], [0x7a40c8, 0xe0c0ff], [0x1a1420, 0x6a40a0]];

export class Planet {
  constructor(game) {
    this.game = game;
    this.chunks = new Map();
    this.group = new THREE.Group(); game.renderer.scene.add(this.group);
    this.treeGeo = { trunk: new THREE.CylinderGeometry(0.35, 0.55, 1, 6).translate(0, 0.5, 0), crown: new THREE.IcosahedronGeometry(1, 0), palm: new THREE.ConeGeometry(1, 0.6, 7) };
    this.trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a3e2a });
    this.leafMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    patchGradeMaterial(this.trunkMat); patchGradeMaterial(this.leafMat, true);
    const T = game.terrain, core = T.getHeight.bind(T);
    T.coreHeight = core;
    T.getHeight = (x, z) => (Math.abs(x) < HALF && Math.abs(z) < HALF ? core(x, z) : this.height(x, z));
    const W = game.world;
    W.clampToWorld = (p) => { if (game.dungeon?.contains(p.x, p.z)) return; const m = PLANET_HALF - 10; p.x = Math.max(-m, Math.min(m, p.x)); p.z = Math.max(-m, Math.min(m, p.z)); };
    this.buildRoosts();
    this.buildMapCanvas();
    this.patchWorldMap();
    this.spawnT = 4; this.flashT = 6; this.lastBiome = 'core';
  }
  // ----------------------------------------------------------------------------------------------
  height(x, z) {
    const ix = Math.floor((x + PLANET_HALF) / CH), iz = Math.floor((z + PLANET_HALF) / CH);
    const c = this.chunks.get(ix + iz * NCH);
    if (!c) return outerHeight(x, z);
    const S = c.seg, step = CH / S, fx = Math.min(S - 1e-4, Math.max(0, (x - c.x0) / step)), fz = Math.min(S - 1e-4, Math.max(0, (z - c.z0) / step));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, n = S + 1, H = c.h;
    const ha = H[j * n + i], hb = H[(j + 1) * n + i], hc = H[(j + 1) * n + i + 1], hd = H[j * n + i + 1];
    return u + v <= 1 ? ha + (hd - ha) * u + (hb - ha) * v : hc + (hb - hc) * (1 - u) + (hd - hc) * (1 - v);
  }
  inCore(x, z, m = 0) { return Math.abs(x) < CORE_HALF - m && Math.abs(z) < CORE_HALF - m; }
  biomeAt(x, z) { return this.inCore(x, z) ? 'core' : outerBiome(x, z); }
  continentAt(x, z) { let best = null, bd = Infinity; for (const C of CONTINENTS) { const d = Math.hypot(x - C.x, z - C.z); if (d < bd) { bd = d; best = C; } } return bd < 750 ? best : null; }

  buildChunk(ix, iz) {
    const q = this.game.renderer.q, S = Math.max(20, Math.min(48, Math.round(q.terrainRes / 9)));
    const x0 = -PLANET_HALF + ix * CH, z0 = -PLANET_HALF + iz * CH, n = S + 1, step = CH / S;
    const h = new Float32Array(n * n), pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3);
    let land = false;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = x0 + i * step, z = z0 + j * step;
      let y = outerHeight(x, z);
      if (this.inCore(x, z, -2)) y = SEA_FLOOR - 12;      // tuck under the detailed core map
      h[j * n + i] = y; if (y > 0) land = true;
    }
    const out = [0, 0, 0];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, x = x0 + i * step, z = z0 + j * step, y = h[k];
      const sx = h[j * n + Math.min(n - 1, i + 1)] - h[j * n + Math.max(0, i - 1)], sz = h[Math.min(n - 1, j + 1) * n + i] - h[Math.max(0, j - 1) * n + i];
      outerColor(x, z, y, Math.hypot(sx, sz) / (2 * step), out);
      pos.set([x, y, z], k * 3); col.set(out, k * 3);
    }
    const idx = new Uint32Array(S * S * 6); let t = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const a = j * n + i, b = a + n, c = b + 1, d = a + 1; idx[t++] = a; idx[t++] = b; idx[t++] = d; idx[t++] = b; idx[t++] = c; idx[t++] = d; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, getMaterialFamily(SHARED.family || 'toon').terrain);
    mesh.receiveShadow = true; mesh.userData.planetChunk = true;
    const grp = new THREE.Group(); grp.add(mesh);
    if (land) this.decorate(grp, ix, iz, x0, z0, q);
    this.group.add(grp);
    this.chunks.set(ix + iz * NCH, { ix, iz, x0, z0, seg: S, h, grp });
  }
  decorate(grp, ix, iz, x0, z0, q) {
    const rng = mulberry32(ix * 7919 + iz * 104729);
    const pts = [];
    const dens = q.props;
    const tries = Math.round(260 * dens);
    for (let i = 0; i < tries; i++) {
      const x = x0 + rng() * CH, z = z0 + rng() * CH, y = this.height(x, z);
      if (y < 2.5 || y > 140) continue;
      const b = outerBiome(x, z);
      if (b === 'dragon' && rng() > 0.45) continue;
      pts.push([x, y, z, rng(), b]);
    }
    if (pts.length) {
      const trunks = new THREE.InstancedMesh(this.treeGeo.trunk, this.trunkMat, pts.length);
      const crowns = new THREE.InstancedMesh(this.treeGeo.crown, this.leafMat, pts.length * 2);
      const m4 = new THREE.Matrix4(), qn = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
      pts.forEach(([x, y, z, r, b], i) => {
        const jungle = b === 'calamity', hgt = jungle ? 14 + r * 22 : 7 + r * 7;   // towering jungle mega-trees
        m4.compose(p.set(x, y - 0.3, z), qn, sc.set(1 + r * (jungle ? 1.4 : 0.4), hgt, 1 + r * (jungle ? 1.4 : 0.4))); trunks.setMatrixAt(i, m4);
        for (let k = 0; k < 2; k++) {
          const s = (jungle ? 5 + r * 6 : 2.6 + r * 1.6) * (k ? 0.7 : 1);
          m4.compose(p.set(x + (k ? 1.2 : 0), y + hgt * (k ? 0.8 : 0.98), z), qn.setFromEuler(new THREE.Euler(0, r * 6 + k, 0)), sc.set(s, s * (jungle ? 0.55 : 1.25), s)); crowns.setMatrixAt(i * 2 + k, m4);
          crowns.setColorAt(i * 2 + k, c.setHex(jungle ? [0x1f6a28, 0x2a8a30, 0x3a7a20][Math.floor(r * 3)] : [0x2a6a4a, 0x3a7a50, 0x4a8a3a][Math.floor(r * 3)]));
        }
      });
      trunks.castShadow = crowns.castShadow = q.shadows;
      grp.add(trunks, crowns);
    }
    // ancient ruins scattered through the Calamity jungle
    if (outerBiome(x0 + CH / 2, z0 + CH / 2) === 'calamity' && rng() < 0.55) {
      const x = x0 + 40 + rng() * (CH - 80), z = z0 + 40 + rng() * (CH - 80), y = this.height(x, z);
      if (y > 3) { const r = this.ruin(rng); r.position.set(x, y - 0.5, z); r.rotation.y = rng() * 6; grp.add(r); }
    }
  }
  ruin(rng) {
    const { part, UNIT, bake } = MeshKit, g = MeshKit.root(), stone = 0x8a8a78, moss = 0x4a6a3a;
    part(g, UNIT.box, stone, 0, 0.4, 0, 18, 0.8, 14);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, hh = 3 + rng() * 7; part(g, UNIT.cyl, i % 3 ? stone : moss, Math.cos(a) * 7, hh / 2, Math.sin(a) * 5.5, 0.7, hh, 0.7); }
    part(g, UNIT.box, stone, 0, 6.5, -5.5, 8, 1, 1.2); for (const s of [-1, 1]) part(g, UNIT.box, stone, s * 3.6, 3, -5.5, 1.2, 6, 1.2);
    part(g, UNIT.box, moss, -3, 1.2, 3, 3, 1.6, 2, { ry: 0.5 }); part(g, UNIT.oct, 0x60ffd0, 0, 2.2, 0, 0.6, 1.1, 0.6, { glow: true });
    bake(g, false); MeshKit.texturize(g);
    return g;
  }
  // Dragons roosting on the archipelago spires, one per colour tier.
  buildRoosts() {
    this.roosts = SPIRES.map(([x, z, r, h], i) => {
      const [col, belly] = DRAGON_COLORS[i % DRAGON_COLORS.length];
      const d = buildDragon(col, belly, 2.2 + (i === 1 ? 1.2 : 0), 0xffd040);
      d.root.position.set(x, outerHeight(x, z) + 1, z);
      d.root.rotation.y = i * 1.7;
      d.root.visible = false;
      this.game.renderer.scene.add(d.root);
      return { d, x, z, t: i };
    });
  }
  // ----------------------------------------------------------------------------------------------
  update(dt) {
    const g = this.game, p = g.player.pos;
    if (g.dungeon.active) return;
    const R = Math.min(1400, g.renderer.q.fogFar * 1.35 + 200);
    const cx = Math.floor((p.x + PLANET_HALF) / CH), cz = Math.floor((p.z + PLANET_HALF) / CH), rr = Math.ceil(R / CH);
    let built = 0, budget = g.touchActive ? 1 : 2;
    const want = [];
    for (let j = cz - rr; j <= cz + rr; j++) for (let i = cx - rr; i <= cx + rr; i++) {
      if (i < 0 || j < 0 || i >= NCH || j >= NCH) continue;
      const x0 = -PLANET_HALF + i * CH, z0 = -PLANET_HALF + j * CH;
      if (x0 > -CORE_HALF + 2 && x0 + CH < CORE_HALF - 2 && z0 > -CORE_HALF + 2 && z0 + CH < CORE_HALF - 2) continue; // fully inside the core map
      const d = Math.hypot(x0 + CH / 2 - p.x, z0 + CH / 2 - p.z);
      if (d < R && !this.chunks.has(i + j * NCH)) want.push([d, i, j]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of want) { if (built++ >= budget) break; this.buildChunk(i, j); }
    for (const [k, c] of this.chunks) {
      if (Math.hypot(c.x0 + CH / 2 - p.x, c.z0 + CH / 2 - p.z) > R + 400) {
        c.grp.removeFromParent(); c.grp.traverse((o) => { if (o.geometry && o.geometry !== this.treeGeo.trunk && o.geometry !== this.treeGeo.crown) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
        this.chunks.delete(k);
      }
    }
    // roosting dragons
    for (const r of this.roosts) { const near = Math.hypot(r.x - p.x, r.z - p.z) < 900; r.d.root.visible = near; if (near) r.d.animate(dt, { move: 0, speed: 0, flying: false, action: Math.sin(g.elapsed * 0.3 + r.t) > 0.97 ? 'roar' : null }); }
    // region entry banners + Dragon Archipelago storms
    const b = this.biomeAt(p.x, p.z);
    if (b !== this.lastBiome) {
      this.lastBiome = b;
      const C = this.continentAt(p.x, p.z);
      if (b !== 'core' && C) g.expansion?.banner(C.name.toUpperCase(), b === 'calamity' ? 'HIGH-LEVEL MONSTER TERRITORY · LV 45+' : b === 'dragon' ? 'STORMY SEAS · DRAGON ROOSTS · LV 35+' : '', C.color);
    }
    if (b === 'dragon') {
      g.renderer.scene.fog.color.multiplyScalar(0.55);
      g.sky.sun.intensity *= 0.55;
      this.flashT -= dt;
      if (this.flashT <= 0) { this.flashT = 3 + Math.random() * 7; g.sky.hemi.intensity += 3; g.audio?.play('zap'); g.rig.addShake(0.05); }
      if (Math.random() < dt * 30) g.particles.burst({ pos: p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 40, 18, (Math.random() - 0.5) * 40)), count: 3, color: 0xa0c8ff, color2: 0xffffff, speed: 1, up: -25, life: 0.8, size: 0.25 });
    }
    // outer-continent monsters
    if (b !== 'core' && b !== 'ocean') {
      this.spawnT -= dt;
      if (this.spawnT <= 0) { this.spawnT = 5; this.spawnOuter(b); }
    }
  }
  spawnOuter(b) {
    const g = this.game, pl = g.player;
    let n = 0; for (const e of g.world.hostilesOf('player')) if (e.pos.distanceToSquared(pl.pos) < 120 * 120) n++;
    if (n >= (g.renderer.q.maxEnemies || 20) * 0.6) return;
    const types = b === 'calamity' ? ['orc', 'golem', 'wyvern', 'griffin', 'darkmage', 'demon_soldier', 'wolf'] : ['wyvern', 'griffin', 'golem'];
    const base = b === 'calamity' ? 45 : 35;
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * Math.PI * 2, d = 45 + Math.random() * 40, x = pl.pos.x + Math.cos(a) * d, z = pl.pos.z + Math.sin(a) * d, y = this.height(x, z);
      if (y < 2) continue;
      const t = types[Math.floor(Math.random() * types.length)];
      const cnt = t === 'wolf' || t === 'orc' ? 3 : 1;
      for (let i = 0; i < cnt; i++) g.spawner.spawnEnemy(t, new THREE.Vector3(x + i * 2, y, z + i), base + Math.floor(Math.random() * 30) + Math.max(0, pl.level - base) * 0.5 | 0);
      return;
    }
  }
  // ----------------------------------------------------------------------------------------------
  buildMapCanvas() {
    const N = 400, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N), step = (PLANET_HALF * 2) / N, out = [0, 0, 0];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -PLANET_HALF + (i + 0.5) * step, z = -PLANET_HALF + (j + 0.5) * step, k = (j * N + i) * 4;
      let r = 22, gg = 78, bb = 150;
      if (!this.inCore(x, z) && outerBiome(x, z) !== 'ocean') {
        const y = outerHeight(x, z);
        if (y > 0) { outerColor(x, z, y, 0, out); r = Math.pow(out[0], 0.4545) * 255; gg = Math.pow(out[1], 0.4545) * 255; bb = Math.pow(out[2], 0.4545) * 255; }
        else if (y > -6) { r = 40; gg = 120; bb = 180; }
      }
      img.data[k] = r; img.data[k + 1] = gg; img.data[k + 2] = bb; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const core = this.game.terrain.colorCanvas, a = (-CORE_HALF + PLANET_HALF) / step, s = (CORE_HALF * 2) / step;
    ctx.drawImage(core, a, a, s, s);
    this.canvas = cv;
  }
  // minimap source: the detailed core map near the kingdoms, the planet map elsewhere
  mapInfo(x, z, range) {
    if (Math.abs(x) + range < HALF && Math.abs(z) + range < HALF) return { canvas: this.game.terrain.colorCanvas, size: WORLD_SIZE, half: HALF };
    return { canvas: this.canvas, size: PLANET_HALF * 2, half: PLANET_HALF };
  }
  patchWorldMap() {
    const M = this.game.ui.map, draw = M.draw.bind(M), toMap = M.toMap.bind(M);
    const head = M.root.querySelector('.row');
    const btn = document.createElement('button'); btn.className = 'btn small'; btn.textContent = '🌍 Planet';
    btn.onclick = () => { M.planet = !M.planet; btn.textContent = M.planet ? '🗺 Kingdoms' : '🌍 Planet'; M.draw(); };
    head.insertBefore(btn, head.lastElementChild);
    M.toMap = (x, z) => { if (!M.planet) return toMap(x, z); const W = M.cv.width; return [(x + PLANET_HALF) / (PLANET_HALF * 2) * W, (z + PLANET_HALF) / (PLANET_HALF * 2) * W]; };
    M.draw = () => {
      if (!M.planet) return draw();
      const g = this.game, c = M.cv.getContext('2d'), W = M.cv.width;
      c.drawImage(this.canvas, 0, 0, W, W); M.hits = [];
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const C of CONTINENTS) { const [x, y] = M.toMap(C.x, C.z); c.font = '900 15px sans-serif'; c.fillStyle = '#000'; c.fillText(C.name, x + 1, y + 1); c.fillStyle = C.color; c.fillText(C.name, x, y); }
      for (const H of g.expansion?.voyage?.harbors || []) { const [x, y] = M.toMap(H.x, H.z); c.font = '16px sans-serif'; c.fillText(H.air ? '🎈' : '⚓', x, y); }
      const p = g.player.pos, [px, py] = M.toMap(p.x, p.z);
      c.fillStyle = '#fff'; c.beginPath(); c.arc(px, py, 6, 0, 7); c.fill(); c.strokeStyle = '#000'; c.stroke();
    };
  }
}
void bus;
