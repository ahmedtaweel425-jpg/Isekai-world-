import * as THREE from 'three';
import { MeshKit, SHARED } from '../character/CharacterBuilder.js';
import { REGIONS } from './Regions.js';
import { roadDist } from './Terrain.js';
import { straitMask, riverMask } from './Geography.js';
import { mulberry32 } from '../core/utils.js';

// ================================================================================================
// Dense, class-stratified kingdom cities. Each kingdom has its own architecture (5 styles) and
// 8 base templates in 3 social tiers (2 Royal · 3 Noble · 3 Commoner); every template has
// 3 procedural variations (roof colour, balcony, banner, chimneys, glass) → 120 distinct looks.
// Lots are laid out along ring streets with a No-Twin rule (neighbours never share a template),
// and every variant is drawn with one InstancedMesh, so a whole district costs a few draw calls.
// ================================================================================================
const { part, spike, bake, UNIT } = MeshKit;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const HEX = new THREE.CylinderGeometry(1, 1, 1, 6);

export const STYLES = {
  aurelia: { name: 'Aurelian marble & timber', walls: [0xf2efe8, 0xece2d0, 0xe6d8c4], roofs: [0x3a5ab0, 0xb84030, 0x2f6a9a, 0x7a3050], roof: 'gable', beam: 0x5a3a28, trim: 0xe8c060, stone: 0xc8c0b4, glass: [0xffd890, 0x9ad8ff, 0xffe0b0], banner: [0xd02a4a, 0x2a4ab0, 0xe8c060] },
  sylvanor: { name: 'Eldertree living wood', walls: [0x8a6a48, 0x7a5a3a, 0x9a7a52], roofs: [0x2f8a5a, 0x3a9a6a, 0x4aa070, 0x2a7a60], roof: 'canopy', beam: 0x4a3220, trim: 0x60ffd0, stone: 0xb8c8b0, glass: [0x60ffd0, 0xc0ff90, 0x90e0ff], banner: [0x2f8a5a, 0x60ffd0, 0xf0f0e0] },
  valkorath: { name: 'volcanic stone & brass', walls: [0x4a3a34, 0x5a463c, 0x3e322e], roofs: [0x2a2220, 0x3a2a24, 0x4a2a1a], roof: 'flat', beam: 0x2a2220, trim: 0xc89040, stone: 0x5a4a40, glass: [0xff8030, 0xffb040, 0xff6020], banner: [0x8a2a14, 0xc89040, 0x3a2a24] },
  netheris: { name: 'obsidian gothic', walls: [0x2a2030, 0x221a2a, 0x342838], roofs: [0x14101c, 0x2a1030, 0x3a1028], roof: 'spire', beam: 0x140c18, trim: 0xff2040, stone: 0x2a2430, glass: [0xff2040, 0x8020ff, 0xff60a0], banner: [0x4a0a1a, 0x3a1060, 0xff2040] },
  frontier: { name: 'maritime keeps', walls: [0xf4f4f0, 0xe8eef0, 0xf0ece0], roofs: [0x2a6ab0, 0x3a7ac0, 0xb84030, 0x2a8a9a], roof: 'gable', beam: 0x6a5a48, trim: 0x2a6ab0, stone: 0xa8a8a0, glass: [0xffd890, 0x9ad8ff], banner: [0x2a6ab0, 0xf4f4f0, 0xb84030], sea: true },
};
// tier → templates (footprint w × d)
export const TEMPLATES = {
  commoner: [{ id: 'cottage', w: 6.5, d: 6.5, type: 'citizen_home' }, { id: 'rowhouse', w: 5.5, d: 8, type: 'citizen_home' }, { id: 'workshop', w: 8.5, d: 7, type: 'workshop' }],
  noble: [{ id: 'townhouse', w: 8.5, d: 8.5, type: 'noble_house' }, { id: 'villa', w: 13, d: 10, type: 'noble_house' }, { id: 'towerhouse', w: 8, d: 8, type: 'noble_house' }],
  royal: [{ id: 'royalhall', w: 15, d: 13, type: 'royal_hall' }, { id: 'keep', w: 10, d: 10, type: 'royal_keep' }],
};
// city plans: rings of lots between r0 and r1; royal & noble wards are angular sectors (degrees)
export const CITY_PLANS = [
  { key: 'aurelia', town: 'Aurelia', x: 0, z: 0, r0: 36, r1: 116, target: 85, royal: [205, 295], noble: [300, 345], ward: [45, 118] },
  { key: 'sylvanor', town: 'Sylvanor', x: REGIONS.sylvanor.x, z: REGIONS.sylvanor.z, r0: 26, r1: 96, target: 40, royal: [200, 250], noble: [250, 320], ward: [30, 96] },
  { key: 'valkorath', town: 'Valkorath', x: REGIONS.valkorath.x, z: REGIONS.valkorath.z, r0: 26, r1: 100, target: 40, royal: [200, 250], noble: [250, 320], ward: [30, 100] },
  { key: 'netheris', town: 'Netheris', x: REGIONS.netheris.x, z: REGIONS.netheris.z, r0: 26, r1: 100, target: 40, royal: [20, 80], noble: [80, 140], ward: [30, 100] },
  { key: 'frontier', town: 'Frontier Isle Harbor', x: -430, z: 660, r0: 10, r1: 82, target: 40, royal: [200, 250], noble: [250, 320], ward: [16, 82], alt: [[-700, 420], [-640, 720]] },
];
const angOf = (x, z, P) => ((Math.atan2(z - P.z, x - P.x) * 180 / Math.PI) + 360) % 360;
export const inSector = (a, [s, e]) => (s <= e ? a >= s && a <= e : a >= s || a <= e);
export function tierAt(P, x, z) {
  const a = angOf(x, z, P), r = Math.hypot(x - P.x, z - P.z);
  if (r < P.ward[0] || r > P.ward[1]) return 'commoner';
  return inSector(a, P.royal) ? 'royal' : inSector(a, P.noble) ? 'noble' : 'commoner';
}

// ------------------------------------------------------------------------------------------------
function gable(g, S, w, d, h, y, color, wall) {
  part(g, UNIT.tri, wall, 0, y - 0.02, 0, w, h * 0.97, d);
  const half = w / 2 + 0.5, slope = Math.atan2(h, half), len = Math.hypot(h, half);
  for (const s of [-1, 1]) part(g, UNIT.box, color, s * half / 2, y + h / 2, 0, len, 0.26, d + 1, { rz: -s * slope });
  part(g, UNIT.box, S.beam, 0, y + h + 0.1, 0, 0.32, 0.32, d + 1.1);
}
function roofOf(g, S, w, d, h, y, color, wall, tall = false) {
  switch (S.roof) {
    case 'canopy': {   // Sylvanor: living leaf canopy over a glowing Eldertree walkway
      part(g, UNIT.sphereLo, color, 0, y + h * 0.35, 0, w * 0.72, h * 0.75, d * 0.72);
      part(g, UNIT.sphereLo, color, w * 0.2, y + h * 0.75, -d * 0.1, w * 0.42, h * 0.5, d * 0.42);
      part(g, UNIT.cyl, S.beam, 0, y - 0.1, 0, w * 0.62, 0.25, d * 0.62);
      part(g, UNIT.torus, S.trim, 0, y - 0.05, 0, w * 0.62, 1, d * 0.62, { glow: true, rx: Math.PI / 2 });
      break;
    }
    case 'flat': {     // Valkorath: crenellated stone roof with brass band
      part(g, UNIT.box, S.stone, 0, y + 0.3, 0, w + 0.4, 0.6, d + 0.4);
      part(g, UNIT.box, S.trim, 0, y - 0.1, 0, w + 0.5, 0.25, d + 0.5);
      for (let x = -w / 2; x <= w / 2 + 0.01; x += 1.6) for (const z of [-d / 2, d / 2]) part(g, UNIT.box, S.stone, x, y + 0.95, z, 0.8, 0.7, 0.5);
      for (let z = -d / 2 + 1.6; z < d / 2; z += 1.6) for (const x of [-w / 2, w / 2]) part(g, UNIT.box, S.stone, x, y + 0.95, z, 0.5, 0.7, 0.8);
      break;
    }
    case 'spire': {    // Netheris: steep obsidian pyramid with corner spikes
      spike(g, UNIT.cone4, color, V3(0, y, 0), V3(0, 1, 0), h * (tall ? 2.4 : 1.8), Math.max(w, d) * 0.74, { ry: Math.PI / 4 });
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) spike(g, UNIT.cone4, S.walls[0], V3(sx * w / 2, y, sz * d / 2), V3(0, 1, 0), h * 0.8, 0.35);
      part(g, UNIT.oct, S.trim, 0, y + h * (tall ? 2.4 : 1.8) + 0.4, 0, 0.3, 0.6, 0.3, { glow: true });
      break;
    }
    default: gable(g, S, w, d, h, y, color, wall);
  }
}
function windowRow(g, S, w, d, y, n, glass) {
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (w / n);
    part(g, UNIT.box, S.beam, x, y, d / 2 + 0.04, 1.0, 1.25, 0.08);
    part(g, UNIT.box, glass, x, y, d / 2 + 0.09, 0.78, 1.02, 0.05, { glow: true });
    part(g, UNIT.box, S.beam, x, y, d / 2 + 0.12, 0.08, 1.02, 0.04);
  }
  for (const s of [-1, 1]) for (let i = 0; i < Math.max(1, n - 1); i++) { const z = (i - (Math.max(1, n - 1) - 1) / 2) * (d / Math.max(1, n - 1)); part(g, UNIT.box, S.beam, s * (w / 2 + 0.04), y, z, 0.08, 1.25, 1.0); part(g, UNIT.box, glass, s * (w / 2 + 0.09), y, z, 0.05, 1.02, 0.78, { glow: true }); }
}
function door(g, S, d, wd = 1.3, h = 2.3) {
  part(g, UNIT.box, S.trim, 0, h / 2 + 0.4, d / 2 + 0.05, wd + 0.4, h + 0.3, 0.12);
  part(g, UNIT.box, 0x3a2418, 0, h / 2 + 0.35, d / 2 + 0.1, wd, h, 0.1);
  part(g, UNIT.box, S.stone, 0, 0.2, d / 2 + 0.6, wd + 1, 0.3, 1);
}
function hexLantern(g, x, y, z, color = 0x9ae8ff) {
  part(g, UNIT.cyl, 0x2a2a30, x, y + 0.55, z, 0.03, 0.5, 0.03);
  part(g, HEX, 0x2a2a30, x, y + 0.25, z, 0.24, 0.08, 0.24); part(g, HEX, 0x2a2a30, x, y - 0.25, z, 0.2, 0.06, 0.2);
  part(g, HEX, color, x, y, z, 0.18, 0.44, 0.18, { glow: true });
}
function walls(g, S, w, d, h, wall, timber) {
  part(g, UNIT.box, S.stone, 0, 0.4, 0, w + 0.3, 0.8, d + 0.3);
  part(g, UNIT.box, wall, 0, 0.8 + h / 2, 0, w, h, d);
  if (timber) { for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) part(g, UNIT.box, S.beam, x, 0.8 + h / 2, z, 0.3, h, 0.3); part(g, UNIT.box, S.beam, 0, 0.8 + h, 0, w + 0.2, 0.25, d + 0.2); if (h > 4) part(g, UNIT.box, S.beam, 0, 0.8 + h / 2, d / 2 + 0.02, w, 0.2, 0.06); }
  if (S.roof === 'flat') part(g, UNIT.box, S.trim, 0, 0.9, 0, w + 0.06, 0.15, d + 0.06);
  if (S.roof === 'spire') for (const x of [-w / 2 + 0.4, w / 2 - 0.4]) part(g, UNIT.box, S.trim, x, 0.8 + h / 2, d / 2 + 0.02, 0.08, h * 0.8, 0.05, { glow: true });
}

// Build one template variant (key, tier template, variation 0..2).
export function buildVariant(key, T, v) {
  const S = STYLES[key], rng = mulberry32((key.length * 97 + T.id.length * 31 + v * 7919) | 0);
  const g = MeshKit.root(), pick = (a) => a[(v + Math.floor(rng() * a.length)) % a.length];
  const wall = S.walls[v % S.walls.length], roof = S.roofs[(v * 2 + T.id.length) % S.roofs.length], glass = pick(S.glass), ban = S.banner[v % S.banner.length];
  const timber = S.roof === 'gable' && !S.sea, w = T.w, d = T.d;
  switch (T.id) {
    case 'cottage': walls(g, S, w, d, 3, wall, timber); roofOf(g, S, w, d, 2.4, 3.8, roof, wall); door(g, S, d); windowRow(g, S, w, d, 2.3, 2, glass); break;
    case 'rowhouse': walls(g, S, w, d, 6, wall, timber); roofOf(g, S, w, d, 2.6, 6.8, roof, wall); door(g, S, d, 1.1); windowRow(g, S, w, d, 2.3, 1, glass); windowRow(g, S, w, d, 5.2, 2, glass); break;
    case 'workshop': {
      walls(g, S, w, d, 3.4, wall, timber); roofOf(g, S, w, d, 2.2, 4.2, roof, wall); door(g, S, d, 2.2, 2.5); windowRow(g, S, w, d, 2.6, 2, glass);
      for (let i = 0; i < 5; i++) part(g, UNIT.box, i % 2 ? 0xf0e8d8 : ban, -w / 2 + 0.8 + i * (w - 1.6) / 4, 3.4, d / 2 + 1.1, (w - 1.6) / 4, 0.1, 2, { rx: 0.35 });
      if (key === 'valkorath') { part(g, UNIT.box, 0x2a2a30, w / 2 - 1.2, 0.9, d / 2 + 1.4, 1.2, 0.8, 0.6); part(g, UNIT.box, 0xff6020, w / 2 - 1.2, 1.35, d / 2 + 1.4, 0.8, 0.1, 0.4, { glow: true }); }
      else if (S.sea) { for (let i = 0; i < 3; i++) part(g, UNIT.cyl, 0xd8c8a0, -w / 2 + 0.8 + i * 0.6, 0.6, d / 2 + 1.5, 0.28, 1.2, 0.28); part(g, UNIT.box, 0x8a7a5a, w / 2 - 1.5, 1.6, d / 2 + 0.3, 2, 2, 0.05); }
      else { for (let i = 0; i < 2; i++) { part(g, UNIT.cyl, 0x8a5a3a, w / 2 - 1 - i, 0.55, d / 2 + 1.4, 0.38, 1.1, 0.38); part(g, UNIT.cyl, 0x3a3a40, w / 2 - 1 - i, 0.9, d / 2 + 1.4, 0.4, 0.07, 0.4); } part(g, UNIT.box, 0x8a5a3a, -w / 2 + 1.2, 0.45, d / 2 + 1.4, 1, 0.9, 0.8); }
      break;
    }
    case 'townhouse': {
      walls(g, S, w, d, 7, wall, timber); roofOf(g, S, w, d, 3.2, 7.8, roof, wall); door(g, S, d, 1.5, 2.6);
      windowRow(g, S, w, d, 2.6, 2, glass); windowRow(g, S, w, d, 5.6, 3, glass);
      if (v !== 1) { part(g, UNIT.box, S.stone, 0, 4.3, d / 2 + 0.7, w * 0.6, 0.2, 1.4); for (let i = 0; i < 7; i++) part(g, UNIT.cyl, S.beam, -w * 0.28 + i * w * 0.093, 4.8, d / 2 + 1.35, 0.04, 0.9, 0.04); part(g, UNIT.box, S.beam, 0, 5.25, d / 2 + 1.35, w * 0.6, 0.08, 0.08); }
      part(g, UNIT.box, ban, w / 2 - 0.6, 5.5, d / 2 + 0.2, 0.9, 2, 0.05); part(g, UNIT.oct, S.trim, w / 2 - 0.6, 5.8, d / 2 + 0.25, 0.25, 0.32, 0.04, { glow: true });
      break;
    }
    case 'villa': {
      walls(g, S, 9, d, 5, wall, timber); roofOf(g, S, 9, d, 3, 5.8, roof, wall); door(g, S, d, 1.6, 2.6); windowRow(g, S, 9, d, 2.6, 3, glass);
      const wing = new THREE.Group(); wing.position.set(6.2, 0, -1); g.add(wing); walls(wing, S, 4, 6, 3.6, wall, timber); roofOf(wing, S, 4, 6, 2, 4.4, roof, wall); windowRow(wing, S, 4, 6, 2.4, 1, glass);
      for (let i = 0; i < 5; i++) part(g, UNIT.box, 0x2f6a34, -w / 2 + 1 + i * 2.2, 0.55, d / 2 + 2.2, 1.6, 1.1, 0.9);
      if (v === 2) { part(g, UNIT.cyl, S.stone, -3, 0.4, d / 2 + 4, 1.2, 0.8, 1.2); part(g, UNIT.cyl, 0x4aa0e0, -3, 0.82, d / 2 + 4, 1, 0.06, 1, { glow: true }); }
      break;
    }
    case 'towerhouse': {
      walls(g, S, w, d, 6, wall, timber); roofOf(g, S, w, d, 2.8, 6.8, roof, wall); door(g, S, d, 1.4, 2.5); windowRow(g, S, w, d, 2.6, 2, glass); windowRow(g, S, w, d, 5.2, 2, glass);
      part(g, UNIT.cyl, wall, -w / 2, 5, d / 2, 1.6, 10, 1.6); part(g, UNIT.cyl, S.stone, -w / 2, 10.1, d / 2, 1.8, 0.4, 1.8);
      if (S.roof === 'flat') for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; part(g, UNIT.box, S.stone, -w / 2 + Math.cos(a) * 1.6, 10.6, d / 2 + Math.sin(a) * 1.6, 0.5, 0.6, 0.5); }
      else spike(g, S.roof === 'spire' ? UNIT.cone4 : UNIT.cone, roof, V3(-w / 2, 10.3, d / 2), V3(0, 1, 0), S.roof === 'spire' ? 6 : 3.4, 2);
      part(g, UNIT.box, glass, -w / 2 + 1.2, 8, d / 2 + 1.1, 0.4, 1.2, 0.1, { glow: true, ry: 0.8 });
      break;
    }
    case 'royalhall': {
      walls(g, S, w, d, 9, wall, false); roofOf(g, S, w, d, 4.5, 9.8, roof, wall, true);
      for (let i = 0; i < 4; i++) { const x = -w / 2 + 2 + i * (w - 4) / 3; part(g, UNIT.cyl, S.stone, x, 4.6, d / 2 + 1.6, 0.5, 8, 0.5); part(g, UNIT.box, S.trim, x, 8.7, d / 2 + 1.6, 1.2, 0.3, 1.2); }
      part(g, UNIT.box, S.stone, 0, 9, d / 2 + 1.6, w - 2, 0.6, 1.6); door(g, S, d, 2.6, 4);
      windowRow(g, S, w, d, 3.2, 4, glass); windowRow(g, S, w, d, 6.8, 4, glass);
      for (const s of [-1, 1]) { part(g, UNIT.box, ban, s * (w / 2 - 1.5), 6, d / 2 + 0.5, 1.4, 4, 0.06); part(g, UNIT.oct, S.trim, s * (w / 2 - 1.5), 6.6, d / 2 + 0.55, 0.4, 0.5, 0.05, { glow: true }); }
      break;
    }
    case 'keep': {
      walls(g, S, w, d, 12, wall, false); door(g, S, d, 2, 3.2); windowRow(g, S, w, d, 3, 2, glass); windowRow(g, S, w, d, 6.5, 3, glass); windowRow(g, S, w, d, 10, 3, glass);
      part(g, UNIT.box, S.stone, 0, 13.1, 0, w + 0.6, 0.6, d + 0.6);
      for (let x = -w / 2; x <= w / 2 + 0.01; x += 1.5) for (const z of [-d / 2, d / 2]) part(g, UNIT.box, S.stone, x, 13.8, z, 0.7, 0.9, 0.5);
      for (let z = -d / 2 + 1.5; z < d / 2; z += 1.5) for (const x of [-w / 2, w / 2]) part(g, UNIT.box, S.stone, x, 13.8, z, 0.5, 0.9, 0.7);
      if (S.roof !== 'flat') spike(g, S.roof === 'spire' ? UNIT.cone4 : UNIT.cone, roof, V3(0, 13.4, 0), V3(0, 1, 0), S.roof === 'spire' ? 13 : 7, w * 0.42);
      part(g, UNIT.cyl, 0x3a2a20, 0, 16, 0, 0.08, 6, 0.08); part(g, UNIT.box, ban, 1.1, 18, 0, 2, 1.3, 0.05);
      break;
    }
    default: break;
  }
  // procedural extras: chimneys, mana lantern by the door
  if (S.roof !== 'canopy' && T.id !== 'keep' && T.id !== 'royalhall') for (let i = 0; i <= v % 2; i++) { const x = (i ? -1 : 1) * w * 0.22, y = { cottage: 5.6, rowhouse: 8.6, workshop: 5.6, townhouse: 10, villa: 8, towerhouse: 9 }[T.id] || 6; part(g, UNIT.box, S.stone, x, y, -d * 0.2, 0.8, 2, 0.8); if (key === 'valkorath') part(g, UNIT.box, 0xff6020, x, y + 1.05, -d * 0.2, 0.5, 0.1, 0.5, { glow: true }); }
  hexLantern(g, 1.4, 2.6, d / 2 + 0.45, key === 'netheris' ? 0xff4060 : key === 'valkorath' ? 0xffb040 : 0x9ae8ff);
  bake(g, false);
  let toon = null, glow = null;
  g.traverse((o) => { if (o.isMesh && o.material === SHARED.toon) toon = o.geometry; else if (o.isMesh && o.material === SHARED.glow) glow = o.geometry; });
  return { toon, glow };
}

export class Cities {
  constructor(game) {
    this.game = game;
    this.lots = []; this.meshes = [];
    this.plans = CITY_PLANS.map((P) => this.resolveCenter({ ...P }));
    for (const P of this.plans) this.layout(P);
    this.render();
    this.braziers();
  }
  resolveCenter(P) {
    const T = this.game.terrain;
    for (const [x, z] of [[P.x, P.z], ...(P.alt || [])]) if (T.getHeight(x, z) > 2 && straitMask(x, z) < 0.01) { P.x = x; P.z = z; return P; }
    return P;
  }
  ok(x, z, w, d, yaw) {
    const T = this.game.terrain, rad = Math.max(w, d) / 2 + 1.2;
    const h = T.getHeight(x, z); if (h < 1.8) return false;
    if (straitMask(x, z) > 0.01 || riverMask(x, z) > 0.01) return false;
    if (roadDist(x, z) < rad + 1.5) return false;
    for (const p of this.game.builder.placed) { const pr = Math.max(p.def?.w || 3, p.def?.d || 3) / 2 * (p.scale || 1); if (Math.hypot(p.x - x, p.z - z) < pr + rad - 0.5) return false; }
    const c = Math.cos(yaw), s = Math.sin(yaw); let mn = h, mx = h;
    for (const [ox, oz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) { const hh = T.getHeight(x + ox * c + oz * s, z - ox * s + oz * c); mn = Math.min(mn, hh); mx = Math.max(mx, hh); }
    return mx - mn < 3 && mn > 1.4;
  }
  layout(P) {
    const B = this.game.builder, rng = mulberry32(P.key.length * 1013 + 7);
    const existing = B.placed.filter((p) => Math.hypot(p.x - P.x, p.z - P.z) < P.r1 + 10 && !['wallSeg', 'gate', 'lamp', 'fountain', 'teleportCircle'].includes(p.type)).length;
    let need = Math.max(0, P.target - existing);
    for (let r = P.r0; r <= P.r1 && need > 0; r += 15) {
      let prev = null, a = rng() * Math.PI * 2;
      const end = a + Math.PI * 2;
      while (a < end && need > 0) {
        const x0 = P.x + Math.cos(a) * r, z0 = P.z + Math.sin(a) * r, tier = tierAt(P, x0, z0), list = TEMPLATES[tier];
        let ti = Math.floor(rng() * list.length); if (prev && list[ti].id === prev.id) ti = (ti + 1) % list.length;   // No-Twin rule
        const T = list[ti], v = Math.floor(rng() * 3);
        const yaw = Math.atan2(P.x - x0, P.z - z0);      // doors face the street toward the centre
        const step = (Math.max(T.w, T.d) + 3.2) / r;
        if (this.ok(x0, z0, T.w, T.d, yaw)) {
          const y = B.ground(x0, z0, T.w, T.d, yaw) - 0.25;
          const lot = { x: x0, z: z0, y, yaw, T, v, key: P.key, tier, town: P.town, region: P.key === 'frontier' ? 'frontier' : P.key };
          this.lots.push(lot); prev = T; need--;
          B.placed.push({ group: null, def: { w: T.w, d: T.d, name: T.id }, type: T.type, x: x0, z: z0, y, yaw, newType: true, town: P.town, region: lot.region, tier });
          const c = Math.cos(yaw), s = Math.sin(yaw), pts = [[-T.w / 2, -T.d / 2], [T.w / 2, -T.d / 2], [-T.w / 2, T.d / 2], [T.w / 2, T.d / 2]].map(([a1, b1]) => [x0 + a1 * c + b1 * s, z0 - a1 * s + b1 * c]);
          this.game.world.colliders.addBox(Math.min(...pts.map((p) => p[0])) + 0.3, Math.min(...pts.map((p) => p[1])) + 0.3, Math.max(...pts.map((p) => p[0])) - 0.3, Math.max(...pts.map((p) => p[1])) - 0.3);
        } else prev = null;
        a += step;
      }
    }
    P.built = this.lots.filter((l) => l.key === P.key).length;
  }
  // one InstancedMesh (plus one for glowing windows) per variant actually used
  render() {
    const groups = new Map();
    for (const L of this.lots) { const k = `${L.key}|${L.T.id}|${L.v}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(L); }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V3(1, 1, 1), up = V3(0, 1, 0);
    for (const [k, list] of groups) {
      const [key, id, v] = k.split('|'), T = Object.values(TEMPLATES).flat().find((t) => t.id === id);
      const { toon, glow } = buildVariant(key, T, +v);
      for (const [geo, mat] of [[toon, SHARED.struct], [glow, SHARED.glow]]) {
        if (!geo) continue;
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((L, i) => im.setMatrixAt(i, m4.compose(V3(L.x, L.y, L.z), q.setFromAxisAngle(up, L.yaw), one)));
        im.castShadow = mat === SHARED.struct; im.receiveShadow = true;
        im.computeBoundingSphere();
        this.game.renderer.scene.add(im); this.meshes.push(im);
      }
    }
    this.variants = groups.size;
  }
  // stone fire braziers flanking the palace gates
  braziers() {
    const g = this.game, B = g.builder, spots = [];
    const castle = B.placed.find((p) => p.type === 'castle'), hall = B.placed.find((p) => p.type === 'throneHall');
    const at = (p, lx, lz) => { const c = Math.cos(p.yaw || 0), s = Math.sin(p.yaw || 0); return V3(p.x + lx * c + lz * s, 0, p.z - lx * s + lz * c); };
    if (castle) for (const s of [-1, 1]) spots.push(at(castle, s * 9, 24));
    if (hall) for (const s of [-1, 1]) spots.push(at(hall, s * 6, 22));
    this.fires = [];
    for (const p of spots) {
      p.y = g.terrain.getHeight(p.x, p.z);
      const root = MeshKit.root();
      part(root, UNIT.box, 0xb8b0a4, 0, 0.6, 0, 1.2, 1.2, 1.2); part(root, UNIT.cyl, 0x8a8278, 0, 1.6, 0, 0.35, 1, 0.35);
      part(root, UNIT.cyl, 0x4a4a50, 0, 2.25, 0, 0.9, 0.4, 0.9); part(root, UNIT.cyl, 0x2a2a30, 0, 2.05, 0, 0.6, 0.15, 0.6);
      bake(root, false); MeshKit.texturize(root);
      root.position.copy(p); g.renderer.scene.add(root);
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.6, 7), new THREE.MeshBasicMaterial({ color: 0xff8a30, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      fire.position.set(p.x, p.y + 3.2, p.z); g.renderer.scene.add(fire);
      this.fires.push({ fire, p });
    }
  }
  update(dt, t) {
    for (const [i, F] of (this.fires || []).entries()) {
      F.fire.scale.set(1 + Math.sin(t * 9 + i) * 0.1, 1 + Math.sin(t * 13 + i * 2) * 0.18, 1 + Math.cos(t * 11 + i) * 0.1);
      if (Math.random() < dt * 6 && F.p.distanceToSquared(this.game.player.pos) < 80 * 80) this.game.particles.burst({ pos: F.fire.position, count: 2, color: 0xffb040, color2: 0xff4010, speed: 1, up: 3, life: 0.8, size: 0.4 });
    }
  }
}
