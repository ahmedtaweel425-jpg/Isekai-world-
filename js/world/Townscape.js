import * as THREE from 'three';
import { MeshKit } from '../character/CharacterBuilder.js';
import { REGIONS, VILLAGES } from './Regions.js';
import { roadDist } from './Terrain.js';
import { straitMask, riverMask } from './Geography.js';
import { mulberry32 } from '../core/utils.js';

// ================================================================================================
// New town architecture: shops, inns, an auction house, stables with airship moorings and noble
// estates. Every building is a multi-part model (stone relief, arches, tiled roofs, stained glass,
// beams, banners, chimneys, lanterns) baked into a couple of draw calls.
// ================================================================================================
const { part, spike, bake, UNIT } = MeshKit;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const WOOD = 0x8a5a3a, DARK = 0x4a3024, STONE = 0xb8b0a4, GLOW = 0xffd890;

function gable(g, w, d, h, y, color, over = 0.5, wall = 0xf0e4d0, cx = 0, cz = 0) {
  const half = w / 2 + over, slope = Math.atan2(h, half), len = Math.hypot(h, half);
  part(g, UNIT.tri, wall, cx, y - 0.02, cz, w, h * 0.97, d);          // solid gable ends — no triangular gaps
  for (const s of [-1, 1]) {
    part(g, UNIT.box, color, cx + s * half / 2, y + h / 2, cz, len, 0.28, d + over * 2, { rz: -s * slope });
    for (let i = 1; i < 5; i++) part(g, UNIT.box, 0x3a2a2a, cx + s * half / 2, y + h / 2 + 0.16, cz - d / 2 - over + i * (d + over * 2) / 5, len, 0.05, 0.06, { rz: -s * slope });
  }
  part(g, UNIT.box, DARK, cx, y + h + 0.1, cz, 0.35, 0.35, d + over * 2 + 0.2);
}
function arch(g, x, y, z, w, h, col, faceZ = true) {
  part(g, UNIT.box, 0x2a1c14, x, y + h / 2, z, w, h, 0.12);
  part(g, UNIT.cyl, col, x, y + h, z, w / 2 + 0.2, 0.35, w / 2 + 0.2, { rx: Math.PI / 2 });
  for (const s of [-1, 1]) part(g, UNIT.box, col, x + s * (w / 2 + 0.15), y + h / 2, z, 0.3, h, 0.3);
  void faceZ;
}
function glass(g, x, y, z, w, h, colors, ry = 0) {
  part(g, UNIT.box, DARK, x, y, z, w + 0.2, h + 0.2, 0.1, { ry });
  const n = colors.length;
  for (let i = 0; i < n; i++) part(g, UNIT.box, colors[i], x + (i - (n - 1) / 2) * (w / n) * Math.cos(ry), y, z - (i - (n - 1) / 2) * (w / n) * Math.sin(ry), w / n - 0.06, h, 0.12, { glow: true, ry });
}
const HEXG = new THREE.CylinderGeometry(1, 1, 1, 6);
// wall-mounted bracket with a hanging hexagonal mana-crystal lantern
function lantern(g, x, y, z) {
  part(g, UNIT.box, 0x24242a, x, y + 0.35, z - 0.25, 0.05, 0.05, 0.55); part(g, UNIT.cyl, 0x24242a, x, y + 0.2, z, 0.015, 0.3, 0.015);
  part(g, HEXG, 0x24242a, x, y + 0.05, z, 0.2, 0.06, 0.2); part(g, HEXG, 0x9ae8ff, x, y - 0.2, z, 0.14, 0.4, 0.14, { glow: true }); part(g, HEXG, 0x24242a, x, y - 0.43, z, 0.16, 0.05, 0.16);
}
function chimney(g, x, y, z, anim, smoke) { part(g, UNIT.box, STONE, x, y, z, 0.9, 2.2, 0.9); part(g, UNIT.box, 0x6a6058, x, y + 1.15, z, 1.05, 0.2, 1.05); if (smoke) smoke.push(V3(x, y + 1.4, z)); void anim; }
function banner(g, x, y, z, col, crest) { part(g, UNIT.cyl, 0x3a2a20, x, y, z, 0.06, 3.2, 0.06); part(g, UNIT.box, col, x + 0.6, y + 0.6, z, 1.1, 1.8, 0.05); part(g, UNIT.oct, crest, x + 0.6, y + 0.8, z + 0.05, 0.3, 0.38, 0.05, { glow: true }); }

export const NEW_TYPES = {
  scrollShop: { name: 'Scroll & Staff Shop', w: 9, d: 9 }, tailor: { name: 'Armor & Tailor Boutique', w: 10, d: 8 },
  auction: { name: 'Grand Auction House', w: 20, d: 16 }, stables: { name: 'Stables & Airship Dock', w: 18, d: 14 },
  inn: { name: 'Inn & Tavern', w: 12, d: 10 }, estate: { name: 'Noble Estate', w: 34, d: 30 }, cottage: { name: 'Cottage', w: 8, d: 7 },
};

export function buildTown(type, seed = 1, opts = {}) {
  const rng = mulberry32(seed), g = MeshKit.root(), smoke = [];
  const roofs = [0xb84030, 0x3a5ab0, 0x2f7a50, 0x7a3a8a, 0xc89040];
  const roof = opts.roof ?? roofs[Math.floor(rng() * roofs.length)];
  switch (type) {
    case 'scrollShop': {
      part(g, UNIT.cyl, STONE, 0, 1, 0, 4.2, 2, 4.2); part(g, UNIT.cyl, 0xe8e0d0, 0, 4.4, 0, 3.8, 4.8, 3.8);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; part(g, UNIT.box, 0x9a9088, Math.cos(a) * 4.15, 1, Math.sin(a) * 4.15, 0.5, 1.9, 0.3, { ry: -a }); }
      spike(g, UNIT.cone, 0x5a3a9a, V3(0, 6.8, 0), V3(0, 1, 0), 6, 4.6); part(g, UNIT.oct, 0x9ae8ff, 0, 13.4, 0, 0.5, 0.9, 0.5, { glow: true });
      arch(g, 0, 0, 3.9, 1.8, 2.6, 0x9a9088);
      for (const a of [0.9, -0.9, 2.3, -2.3]) glass(g, Math.sin(a) * 3.85, 4.6, Math.cos(a) * 3.85, 1.1, 1.8, [0x6a40ff, 0x40c0ff, 0xff60c0], a);
      for (let i = 0; i < 5; i++) { part(g, UNIT.cyl, WOOD, -3 + i * 0.5, 1.2, 4.9, 0.05, 2.4, 0.05); part(g, UNIT.oct, [0x9ae8ff, 0xff70c0, 0xffd040, 0x80ff90, 0xc080ff][i], -3 + i * 0.5, 2.55, 4.9, 0.14, 0.24, 0.14, { glow: true }); }
      part(g, UNIT.box, WOOD, 3, 0.4, 4.9, 1.6, 0.8, 0.9); for (let i = 0; i < 4; i++) part(g, UNIT.cyl, 0xf0e4c0, 2.5 + i * 0.32, 0.92, 4.9, 0.11, 0.7, 0.11, { rz: Math.PI / 2 });
      lantern(g, -1.6, 3.2, 4.6); lantern(g, 1.6, 3.2, 4.6);
      break;
    }
    case 'tailor': {
      part(g, UNIT.box, STONE, 0, 0.5, 0, 10, 1, 8); part(g, UNIT.box, 0xf4e8dc, 0, 3, 0, 9.4, 4, 7.4); part(g, UNIT.box, 0xf0e0d0, 0, 6.6, 0, 9.8, 3.2, 7.8);
      for (const x of [-4.6, -1.5, 1.5, 4.6]) part(g, UNIT.box, DARK, x, 4.8, 3.95, 0.3, 7.6, 0.3);
      part(g, UNIT.box, DARK, 0, 5.05, 3.95, 9.8, 0.3, 0.3); gable(g, 9.8, 7.8, 3.2, 8.2, roof, 0.5, 0xf0e0d0);
      for (let i = 0; i < 6; i++) part(g, UNIT.box, i % 2 ? 0xffffff : 0xd04070, -4 + i * 1.6, 3.9, 4.6, 1.6, 0.12, 1.6, { rx: 0.35 });
      for (const x of [-3, 3]) { part(g, UNIT.box, 0x9ad8ff, x, 2.6, 3.72, 2.2, 2, 0.1, { glow: true }); part(g, UNIT.cyl, 0xe8d8c8, x, 2.4, 3.4, 0.25, 1.4, 0.2); part(g, UNIT.box, [0x8a1c3c, 0x2a4ab0][x > 0 ? 1 : 0], x, 2.6, 3.4, 0.7, 0.9, 0.4); part(g, UNIT.sphereLo, 0xe8d8c8, x, 3.35, 3.4, 0.2, 0.24, 0.2); }
      arch(g, 0, 1, 3.75, 1.6, 2.6, STONE);
      for (let i = 0; i < 4; i++) part(g, UNIT.cyl, [0x8a1c3c, 0x2a6ab0, 0xd8a040, 0x3a8a5a][i], 4.2, 1.3 + i * 0.32, 4.6, 0.16, 1.2, 0.16, { rz: Math.PI / 2 });
      for (const x of [-2.5, 2.5]) glass(g, x, 6.6, 3.95, 1.4, 1.5, [GLOW]);
      chimney(g, -3, 10, -2, null, smoke); lantern(g, 0, 4.4, 4.4);
      break;
    }
    case 'auction': {
      for (let i = 0; i < 4; i++) part(g, UNIT.box, 0xe8e4dc, 0, 0.2 + i * 0.4, 9 - i * 0.6, 14 - i, 0.4, 1.2);
      part(g, UNIT.box, 0xf2efe8, 0, 1.6, -1, 20, 3.2, 15); part(g, UNIT.box, 0xf2efe8, 0, 6.5, -1.5, 18, 7, 13);
      for (let i = 0; i < 6; i++) { const x = -7.5 + i * 3; part(g, UNIT.cyl, 0xffffff, x, 6.6, 6.2, 0.55, 7.2, 0.55); part(g, UNIT.box, 0xe8e0d0, x, 10.3, 6.2, 1.3, 0.4, 1.3); part(g, UNIT.box, 0xe8e0d0, x, 3.1, 6.2, 1.3, 0.4, 1.3); }
      part(g, UNIT.box, 0xf2efe8, 0, 10.9, 4, 19, 0.8, 5);
      for (const s of [-1, 1]) part(g, UNIT.box, 0xf2efe8, s * 4.8, 12.6, 6, 10.6, 0.6, 1.2, { rz: s * 0.33 });
      part(g, UNIT.oct, 0xffd36a, 0, 13, 6.4, 0.7, 0.9, 0.2, { glow: true });
      part(g, UNIT.cyl, 0xe8e0d0, 0, 11, -2, 5.5, 1.2, 5.5); part(g, UNIT.sphere, 0xd8a840, 0, 12, -2, 5.2, 4.2, 5.2); part(g, UNIT.oct, 0xffd36a, 0, 17, -2, 0.6, 1.2, 0.6, { glow: true });
      arch(g, 0, 1.8, 5.05, 3, 4, 0xe8e0d0); for (const x of [-5, 5]) glass(g, x, 6, 5.05, 2, 3, [0xffd36a, 0xff6080, 0x60a0ff]);
      for (const x of [-9, 9]) banner(g, x, 4.4, 7.2, 0xa01830, 0xffd36a);
      break;
    }
    case 'stables': {
      part(g, UNIT.box, 0xa03a2a, 0, 3, 0, 12, 6, 9); gable(g, 12, 9, 3.6, 6, 0x4a3a30, 0.5, 0xa03a2a);
      for (const x of [-5.8, 5.8]) part(g, UNIT.box, 0xf0e8d8, x, 3, 4.55, 0.3, 6, 0.3);
      part(g, UNIT.box, 0x3a2418, 0, 2, 4.56, 4, 4, 0.12); for (const r of [0.6, -0.6]) part(g, UNIT.box, 0xf0e8d8, 0, 2, 4.62, 5.2, 0.25, 0.08, { rz: r });
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI; part(g, UNIT.cyl, WOOD, -12 + Math.cos(a) * 5, 0.7, 2 + Math.sin(a) * 5, 0.12, 1.4, 0.12); }
      part(g, UNIT.box, WOOD, -12, 1.2, 4.5, 0.1, 0.12, 10, { ry: 0 });
      for (let i = 0; i < 3; i++) part(g, UNIT.cyl, 0xe8c860, 4 + i * 1.3, 0.6, 6, 0.6, 1.1, 0.6, { rz: Math.PI / 2 });
      // airship mooring mast
      part(g, UNIT.cyl, 0x6a6a74, 10, 9, -2, 0.5, 18, 0.5); part(g, UNIT.cyl, WOOD, 10, 17, -2, 3.2, 0.4, 3.2); lantern(g, 12.8, 18.2, -2); lantern(g, 7.2, 18.2, -2);
      part(g, UNIT.sphere, 0xc8a070, 10, 24, -2, 3, 2.6, 7); part(g, UNIT.box, 0x8a5a3a, 10, 20.4, -2, 2.4, 1, 5);
      chimney(g, -3, 8.5, -2, null, smoke);
      break;
    }
    case 'inn': {
      part(g, UNIT.box, STONE, 0, 1.5, 0, 12, 3, 10); part(g, UNIT.box, 0xf0e4d0, 0, 5, 0, 12.4, 4, 10.4);
      for (const x of [-6, -2, 2, 6]) part(g, UNIT.box, DARK, x, 5, 5.22, 0.3, 4, 0.3);
      for (const x of [-6, 6]) part(g, UNIT.box, DARK, x, 5, -5.2, 0.3, 4, 0.3);
      part(g, UNIT.box, DARK, 0, 7, 5.22, 12.6, 0.3, 0.3); gable(g, 12.4, 10.4, 4, 7, roof, 0.5, 0xf0e4d0);
      part(g, UNIT.box, WOOD, 0, 3.2, 6.2, 8, 0.25, 2); for (let i = 0; i < 9; i++) part(g, UNIT.cyl, DARK, -4 + i, 3.7, 7.1, 0.05, 1, 0.05);
      arch(g, 0, 0, 5.05, 2, 2.8, STONE); for (const x of [-4, 4]) glass(g, x, 1.8, 5.05, 2, 1.2, [GLOW, GLOW]); for (const x of [-4, 0, 4]) glass(g, x, 5.2, 5.25, 1.2, 1.4, [GLOW]);
      part(g, UNIT.cyl, 0x3a2a20, 3.5, 3.1, 7.6, 0.05, 1.6, 0.05, { rz: Math.PI / 2 }); part(g, UNIT.box, WOOD, 4.1, 2.5, 7.6, 1.2, 0.9, 0.08); part(g, UNIT.cyl, 0xffd36a, 4.1, 2.5, 7.66, 0.22, 0.4, 0.05, { glow: true });
      for (let i = 0; i < 3; i++) { part(g, UNIT.cyl, WOOD, -5 + i * 0.95, 0.55, 6.5, 0.42, 1.1, 0.42); part(g, UNIT.cyl, 0x3a3a40, -5 + i * 0.95, 0.85, 6.5, 0.44, 0.07, 0.44); }
      chimney(g, 4, 11, -2, null, smoke); chimney(g, -4, 11, 1.5, null, smoke); lantern(g, -1.8, 3.2, 5.6); lantern(g, 1.8, 3.2, 5.6);
      break;
    }
    case 'cottage': {
      part(g, UNIT.box, STONE, 0, 0.5, 0, 8, 1, 7); part(g, UNIT.box, 0xf0e4d0, 0, 2.6, 0, 7.4, 3.2, 6.4);
      for (const x of [-3.6, 3.6]) for (const z of [-3.1, 3.1]) part(g, UNIT.box, DARK, x, 2.6, z, 0.3, 3.2, 0.3);
      gable(g, 7.4, 6.4, 2.8, 4.2, roof, 0.5, 0xf0e4d0); arch(g, 0, 1, 3.25, 1.3, 2.2, STONE); for (const x of [-2.2, 2.2]) glass(g, x, 2.8, 3.25, 1, 1, [GLOW]);
      chimney(g, 2.2, 7, -1.4, null, smoke); for (let i = 0; i < 5; i++) part(g, UNIT.box, [0xff7ab0, 0xffe060, 0xffffff, 0xff6060][i % 4], -3.4 + i * 0.5, 1.15, 3.9, 0.3, 0.3, 0.3, { glow: false });
      part(g, UNIT.box, WOOD, 0, 1.0, 3.9, 3.4, 0.3, 0.5);
      break;
    }
    case 'estate': {
      const H = opts.house || { stone: 0xe8e4dc, roof: 0x2a4ab0, trim: 0xffd36a, banner: 0x2a4ab0, glass: [0x60a0ff, 0xffd36a], gothic: false };
      // grounds: hedged garden, gravel path, fountain, gate with crest pillars
      part(g, UNIT.box, 0xc8bca8, 0, 0.12, 4, 4, 0.2, 22);
      for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) part(g, UNIT.box, 0x2f6a34, s * 8, 0.7, -2 + i * 3, 3.2, 1.4, 1.4); part(g, UNIT.box, 0x2f6a34, s * 16, 0.8, 4, 1, 1.6, 26); for (let i = 0; i < 8; i++) part(g, UNIT.box, [0xff7ab0, 0xffe060, 0xd04050, 0xffffff][i % 4], s * 11.5, 0.35, -4 + i * 2, 0.4, 0.3, 0.4); }
      part(g, UNIT.cyl, H.stone, 0, 0.5, 10, 2.6, 1, 2.6); part(g, UNIT.cyl, 0x4aa0e0, 0, 0.95, 10, 2.3, 0.1, 2.3, { glow: true }); part(g, UNIT.cyl, H.stone, 0, 2, 10, 0.4, 3, 0.4); part(g, UNIT.cyl, H.stone, 0, 3.4, 10, 1.1, 0.3, 1.1);
      for (const s of [-1, 1]) { part(g, UNIT.box, H.stone, s * 3, 1.8, 16.5, 1.2, 3.6, 1.2); part(g, UNIT.oct, H.trim, s * 3, 4, 16.5, 0.5, 0.7, 0.5, { glow: true }); banner(g, s * 5, 2.4, 16.8, H.banner, H.trim); }
      for (let i = -15; i <= 15; i += 1.5) if (Math.abs(i) > 2.5) part(g, UNIT.cyl, 0x2a2a30, i, 1, 16.6, 0.06, 2, 0.06);
      // manor: central hall + two wings + towers
      part(g, UNIT.box, H.stone, 0, 4.5, -8, 14, 9, 10); gable(g, 14, 10, 5, 9, H.roof, 0.5, H.stone, 0, -8);
      for (const s of [-1, 1]) { part(g, UNIT.box, H.stone, s * 10.5, 3.2, -6, 7, 6.4, 8); gable(g, 7, 8, 3.4, 6.4, H.roof, 0.5, H.stone, s * 10.5, -6); part(g, UNIT.box, H.stone, s * 10.5, 3.2, -6, 7, 6.4, 8);
        part(g, UNIT.cyl, H.stone, s * 14.5, 6, -10, 1.8, 12, 1.8); spike(g, UNIT.cone, H.roof, V3(s * 14.5, 12, -10), V3(0, 1, 0), H.gothic ? 8 : 5, 2.2);
        for (const x of [s * 9, s * 12]) glass(g, x, 3.6, -1.95, 1.2, 2.4, H.glass); chimney(g, s * 11, 9.6, -8, null, smoke); }
      for (let i = 0; i < 4; i++) part(g, UNIT.box, H.stone, 0, 0.2 + i * 0.35, -1.6 + i * -0.6 + 1.8, 6 - i * 0.6, 0.35, 0.8);
      arch(g, 0, 0.9, -2.95, 2.4, 3.6, H.trim); glass(g, 0, 7, -2.95, 3, 2.6, H.glass); for (const x of [-4.5, 4.5]) glass(g, x, 4, -2.95, 1.4, 2.6, H.glass);
      part(g, UNIT.box, H.banner, 0, 9.6, -2.9, 3, 1.4, 0.1); part(g, UNIT.oct, H.trim, 0, 9.6, -2.8, 0.55, 0.65, 0.1, { glow: true });
      if (H.gothic) for (const x of [-6, -2, 2, 6]) spike(g, UNIT.cone4, H.stone, V3(x, 9, -3), V3(0, 1, 0), 2.6, 0.4);
      lantern(g, -2.6, 3, -2); lantern(g, 2.6, 3, -2);
      break;
    }
    default: break;
  }
  bake(g, false);
  MeshKit.texturize(g);
  return { group: g, smoke };
}

// Noble houses and regional lords (each estate gets unique architecture, crest and colours).
export const NOBLE_HOUSES = [
  { key: 'vane', name: 'House Vane', lord: 'Lord Cassius Vane', title: 'Count of the Black Rose', region: 'aurelia', house: { stone: 0x5a5460, roof: 0x2a1c34, trim: 0xc040a0, banner: 0x3a1a4a, glass: [0xc040ff, 0xff4080], gothic: true } },
  { key: 'lumina', name: 'House Lumina', lord: 'Lady Seraphine Lumina', title: 'Duchess of the Dawn', region: 'aurelia', house: { stone: 0xf4f0e8, roof: 0xe8c040, trim: 0xffd36a, banner: 0xf0e8d0, glass: [0xffd36a, 0x9ae8ff], gothic: false } },
  { key: 'draven', name: 'House Draven', lord: 'Lord Malric Draven', title: 'Marquis of the Crimson March', region: 'aurelia', house: { stone: 0x7a3a34, roof: 0x1a1414, trim: 0xff4030, banner: 0x8a1c1c, glass: [0xff4030, 0xffa040], gothic: true } },
  { key: 'silverleaf', name: 'House Silverleaf', lord: 'Lady Elowen Silverleaf', title: 'Warden of the Eternal Wood', region: 'sylvanor', house: { stone: 0xd8e8e0, roof: 0x2f8a6a, trim: 0x60ffd0, banner: 0x2f6a5a, glass: [0x60ffd0, 0xc0ff90], gothic: false } },
  { key: 'ironhelm', name: 'Clan Ironhelm', lord: 'Thane Borin Ironhelm', title: 'Lord of the Deep Forges', region: 'valkorath', house: { stone: 0x5a4a40, roof: 0x3a2a24, trim: 0xff8040, banner: 0x6a2a14, glass: [0xff8040, 0xffd040], gothic: false } },
  { key: 'nocturne', name: 'House Nocturne', lord: 'Countess Lilith Nocturne', title: 'Vampire Matriarch of the Crimson Citadel', region: 'netheris', house: { stone: 0x2a2030, roof: 0x14101c, trim: 0xff2040, banner: 0x4a0a1a, glass: [0xff2040, 0x8020ff], gothic: true } },
];

// Find free, flat, dry ground for a new building near a town centre.
export function findSpot(game, cx, cz, rmin, rmax, w, d, seed) {
  const rng = mulberry32(seed), T = game.terrain, placed = game.builder.placed;
  const rad = Math.max(w, d) / 2 + 3;
  for (let k = 0; k < 160; k++) {
    const a = rng() * Math.PI * 2, r = rmin + rng() * (rmax - rmin), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    const h = T.getHeight(x, z); if (h < 1.8) continue;
    if (straitMask(x, z) > 0.01 || riverMask(x, z) > 0.01) continue;
    if (Math.abs(x) < 880 && Math.abs(z) < 880 && roadDist(x, z) < rad + 2) continue;
    let ok = true;
    for (const p of placed) { const pr = Math.max(p.def?.w || 4, p.def?.d || 4) / 2 * (p.scale || 1); if (Math.hypot(p.x - x, p.z - z) < pr + rad) { ok = false; break; } }
    if (!ok) continue;
    let hmin = h, hmax = h; for (const [ox, oz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) { const hh = T.getHeight(x + ox, z + oz); hmin = Math.min(hmin, hh); hmax = Math.max(hmax, hh); }
    if (hmax - hmin > 3.5 || hmin < 1.2) continue;
    return { x, z, yaw: Math.atan2(cx - x, cz - z) };    // face the town centre
  }
  return null;
}

// Plan of new buildings per town.
export function townPlans() {
  const R = REGIONS;
  const plans = [
    { town: 'Aurelia', region: 'aurelia', x: R.aurelia.x, z: R.aurelia.z, rmin: 40, rmax: 115, list: ['scrollShop', 'tailor', 'auction', 'stables', 'inn', 'inn', 'cottage', 'cottage'] },
    { town: 'Sylvanor', region: 'sylvanor', x: R.sylvanor.x, z: R.sylvanor.z, rmin: 30, rmax: 95, list: ['inn', 'scrollShop', 'tailor', 'cottage'] },
    { town: 'Valkorath', region: 'valkorath', x: R.valkorath.x, z: R.valkorath.z, rmin: 30, rmax: 100, list: ['inn', 'tailor', 'scrollShop', 'cottage'] },
    { town: 'Netheris', region: 'netheris', x: R.netheris.x, z: R.netheris.z, rmin: 30, rmax: 100, list: ['inn', 'scrollShop', 'tailor'] },
    { town: 'Frontier Crossing', region: 'frontier', x: -540, z: 500, rmin: 25, rmax: 80, list: ['inn', 'cottage'] },
    ...VILLAGES.map((Vg) => ({ town: Vg.name, region: 'wilds', x: Vg.x, z: Vg.z, rmin: 28, rmax: 60, list: ['inn', 'cottage'] })),
    { town: 'Stormwatch', region: 'dragon', x: 1880, z: -120, rmin: 20, rmax: 90, list: ['inn', 'scrollShop', 'cottage', 'cottage'] },
    { town: 'Wreckers\' Landing', region: 'calamity', x: -120, z: 1640, rmin: 20, rmax: 120, list: ['inn', 'tailor', 'cottage'] },
  ];
  return plans;
}
