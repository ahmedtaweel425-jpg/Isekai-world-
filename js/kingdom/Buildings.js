import * as THREE from 'three';
import { MeshKit } from '../character/CharacterBuilder.js';
import { mulberry32 } from '../core/utils.js';

const { part, spike, bake, UNIT } = MeshKit;

// Procedural kingdom architecture. Each building is baked into a couple of draw calls.
export const BUILDINGS = {
  house:     { name: 'Cottage',        w: 7,  d: 6,  income: 4,  pop: 4,  cost: 120 },
  manor:     { name: 'Manor',          w: 10, d: 8,  income: 8,  pop: 8,  cost: 300 },
  tower:     { name: 'Mage Tower',     w: 6,  d: 6,  income: 6,  pop: 2,  cost: 400 },
  keep:      { name: 'Castle Keep',    w: 22, d: 20, income: 20, pop: 12, cost: 2000 },
  shrine:    { name: 'Spirit Shrine',  w: 8,  d: 3,  income: 2,  pop: 0,  cost: 150 },
  windmill:  { name: 'Windmill',       w: 6,  d: 6,  income: 10, pop: 2,  cost: 260 },
  stall:     { name: 'Market Stall',   w: 4,  d: 3,  income: 6,  pop: 1,  cost: 80 },
  fountain:  { name: 'Fountain',       w: 6,  d: 6,  income: 1,  pop: 0,  cost: 100 },
  barracks:  { name: 'Barracks',       w: 12, d: 7,  income: 0,  pop: 10, cost: 500 },
  wall:      { name: 'Stone Wall',     w: 12, d: 2,  income: 0,  pop: 0,  cost: 60 },
  guild:     { name: 'Adventurer Guild', w: 14, d: 10, income: 15, pop: 6, cost: 900 },
};

const STONE = [0xb8b0a8, 0xa8a098, 0xc8c0b8], WOOD = 0x8a5a3a, DARKWOOD = 0x5a3a28;
const ROOFS = [0xc04a3a, 0x3a5ab0, 0x3a8a5a, 0x8a3a8a, 0xd8a040, 0x2a3a5a];

function roof(g, w, d, h, y, color, overhang = 0.6, wall = 0xf0e4d0) {
  // gabled roof from two slanted boxes, with solid triangular gable walls underneath (no gaps)
  part(g, UNIT.tri, wall, 0, y - 0.02, 0, w, h * 0.97, d);
  const half = w / 2 + overhang;
  const slope = Math.atan2(h, half);
  const len = Math.hypot(h, half);
  for (const s of [-1, 1]) part(g, UNIT.box, color, s * half / 2, y + h / 2, 0, len, 0.25, d + overhang * 2, { rz: -s * slope });
  part(g, UNIT.box, color, 0, y + h + 0.05, 0, 0.35, 0.3, d + overhang * 2 + 0.1);
}
function windows(g, w, d, y, count, glow) {
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * (w / count);
    part(g, UNIT.box, glow, x, y, d / 2 + 0.02, 0.8, 1.0, 0.05, { glow: true });
    part(g, UNIT.box, DARKWOOD, x, y, d / 2 + 0.05, 1.0, 0.12, 0.08);
  }
}

export function buildBuilding(type, seed = 1) {
  const def = BUILDINGS[type] || BUILDINGS.house;
  const rng = mulberry32(seed);
  const g = MeshKit.root();
  const roofC = ROOFS[Math.floor(rng() * ROOFS.length)];
  const stone = STONE[Math.floor(rng() * 3)];
  const glow = 0xffd890;
  switch (type) {
    case 'house': {
      part(g, UNIT.box, stone, 0, 0.5, 0, 7, 1, 6);
      part(g, UNIT.box, 0xf0e4d0, 0, 2.5, 0, 6.6, 3, 5.6);
      for (const x of [-3.2, 3.2]) for (const z of [-2.7, 2.7]) part(g, UNIT.box, DARKWOOD, x, 2.5, z, 0.3, 3, 0.3);
      part(g, UNIT.box, DARKWOOD, 0, 4, 0, 6.8, 0.25, 5.8);
      roof(g, 6.6, 5.6, 2.6, 4, roofC);
      part(g, UNIT.box, WOOD, 0, 1.6, 2.82, 1.3, 2.2, 0.1);
      windows(g, 6, 5.6, 2.6, 2, glow);
      part(g, UNIT.box, stone, 2, 5.5, -1, 0.8, 2.2, 0.8);
      break;
    }
    case 'manor': {
      part(g, UNIT.box, stone, 0, 0.6, 0, 10, 1.2, 8);
      part(g, UNIT.box, 0xe8dcc8, 0, 3.4, 0, 9.4, 4.4, 7.4);
      part(g, UNIT.box, DARKWOOD, 0, 5.7, 0, 9.8, 0.3, 7.8);
      roof(g, 9.4, 7.4, 3.4, 5.7, roofC, 0.6, 0xe8dcc8);
      windows(g, 9, 7.4, 2.4, 3, glow); windows(g, 9, 7.4, 4.4, 3, glow);
      part(g, UNIT.box, WOOD, 0, 1.9, 3.76, 1.6, 2.6, 0.1);
      for (const s of [-1, 1]) { part(g, UNIT.cyl, stone, s * 5, 4, 4, 0.9, 8, 0.9); spike(g, UNIT.cone, roofC, new THREE.Vector3(s * 5, 8, 4), new THREE.Vector3(0, 1, 0), 2.5, 1.2); }
      break;
    }
    case 'tower': {
      part(g, UNIT.cyl, stone, 0, 6, 0, 2.6, 12, 2.6);
      part(g, UNIT.cyl, 0x6a5aa0, 0, 12.3, 0, 3.0, 0.6, 3.0);
      spike(g, UNIT.cone, 0x4a3a8a, new THREE.Vector3(0, 12.6, 0), new THREE.Vector3(0, 1, 0), 6, 3.2);
      part(g, UNIT.oct, 0x9a7aff, 0, 20, 0, 0.8, 1.4, 0.8, { glow: true, boost: 1.5 });
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; part(g, UNIT.box, 0xb090ff, Math.sin(a) * 2.62, 5 + i * 1.8, Math.cos(a) * 2.62, 0.6, 1.2, 0.6, { glow: true, ry: a }); }
      part(g, UNIT.box, WOOD, 0, 1.4, 2.6, 1.4, 2.6, 0.3);
      break;
    }
    case 'keep': {
      part(g, UNIT.box, stone, 0, 6, 0, 16, 12, 14);
      for (let i = -3; i <= 3; i++) for (const z of [-7.2, 7.2]) part(g, UNIT.box, stone, i * 2.3, 12.6, z, 1.2, 1.2, 0.8);
      for (let i = -3; i <= 3; i++) for (const x of [-8.2, 8.2]) part(g, UNIT.box, stone, x, 12.6, i * 2, 0.8, 1.2, 1.2);
      for (const x of [-9, 9]) for (const z of [-8, 8]) {
        part(g, UNIT.cyl, stone, x, 8, z, 2.4, 16, 2.4);
        spike(g, UNIT.cone, 0x2a4ab0, new THREE.Vector3(x, 16, z), new THREE.Vector3(0, 1, 0), 6, 2.9);
        part(g, UNIT.box, 0xe8c060, x, 22.6, z, 0.12, 1.4, 0.12);
        part(g, UNIT.box, 0xd02a4a, x + 0.6, 22.8, z, 1.2, 0.7, 0.05);
      }
      part(g, UNIT.box, stone, 0, 15, 0, 7, 6, 7);
      spike(g, UNIT.cone, 0x2a4ab0, new THREE.Vector3(0, 18, 0), new THREE.Vector3(0, 1, 0), 8, 5);
      part(g, UNIT.box, 0x3a2418, 0, 3, 7.05, 4.4, 6, 0.3);
      part(g, UNIT.box, 0xe8c060, 0, 6.3, 7.1, 4.8, 0.35, 0.3);
      for (let i = 0; i < 4; i++) part(g, UNIT.box, glow, (i - 1.5) * 3.5, 9, 7.05, 0.8, 1.6, 0.1, { glow: true });
      part(g, UNIT.box, 0xd02a4a, 0, 11, 7.12, 2.6, 3.4, 0.05);
      part(g, UNIT.oct, 0xffd36a, 0, 11, 7.18, 0.6, 0.8, 0.05, { glow: true });
      break;
    }
    case 'shrine': {
      const red = 0xd8302a;
      for (const s of [-1, 1]) part(g, UNIT.cyl, red, s * 3, 2.6, 0, 0.35, 5.2, 0.35);
      part(g, UNIT.box, 0x1a1a1a, 0, 5.4, 0, 8.6, 0.5, 0.7, {});
      part(g, UNIT.box, red, 0, 4.5, 0, 7.2, 0.35, 0.5);
      part(g, UNIT.box, red, 0, 5.0, 0, 0.4, 0.8, 0.4);
      for (const s of [-1, 1]) { part(g, UNIT.box, stone, s * 3, 0.2, 0, 1, 0.4, 1); part(g, UNIT.sphere, glow, s * 4.6, 1.3, 0.8, 0.35, 0.45, 0.35, { glow: true }); part(g, UNIT.box, stone, s * 4.6, 0.6, 0.8, 0.5, 1.2, 0.5); }
      break;
    }
    case 'windmill': {
      part(g, new THREE.CylinderGeometry(2, 3, 9, 8), 0xe8dcc8, 0, 4.5, 0);
      spike(g, UNIT.cone, roofC, new THREE.Vector3(0, 9, 0), new THREE.Vector3(0, 1, 0), 3, 2.4);
      part(g, UNIT.box, WOOD, 0, 1.3, 2.75, 1.2, 2.4, 0.2);
      const hub = MeshKit.joint(g, 0, 8, 2.6); hub.userData.spin = true;
      part(hub, UNIT.cyl, DARKWOOD, 0, 0, 0, 0.4, 0.6, 0.4, { rx: Math.PI / 2 });
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        part(hub, UNIT.box, WOOD, Math.cos(a) * 3, Math.sin(a) * 3, 0.3, 6, 0.25, 0.1, { rz: a });
        part(hub, UNIT.box, 0xf4f0e8, Math.cos(a) * 3.4 + Math.cos(a + Math.PI / 2) * 0.55, Math.sin(a) * 3.4 + Math.sin(a + Math.PI / 2) * 0.55, 0.35, 4.6, 1.0, 0.05, { rz: a });
      }
      break;
    }
    case 'stall': {
      part(g, UNIT.box, WOOD, 0, 0.6, 0, 3.6, 1.2, 2.2);
      for (const x of [-1.7, 1.7]) for (const z of [-1, 1]) part(g, UNIT.box, DARKWOOD, x, 1.6, z, 0.15, 3.2, 0.15);
      for (let i = 0; i < 5; i++) part(g, UNIT.box, i % 2 ? 0xffffff : roofC, -1.6 + i * 0.8, 3.25, 0, 0.8, 0.12, 2.8, { rx: 0.15 });
      // wares: open crates of produce, a barrel and grain sacks (no plain spheres)
      for (let i = 0; i < 3; i++) {
        const x = -1.1 + i * 1.1, c = [0xd84030, 0xe8c040, 0x60a040, 0xe88030, 0x8a50c0][Math.floor(rng() * 5)];
        part(g, UNIT.box, WOOD, x, 1.42, 0.35, 0.9, 0.36, 0.7); part(g, UNIT.box, DARKWOOD, x, 1.42, 0.35, 0.94, 0.08, 0.74);
        for (let k = 0; k < 4; k++) part(g, UNIT.oct, c, x - 0.22 + (k % 2) * 0.44, 1.66, 0.2 + Math.floor(k / 2) * 0.3, 0.17, 0.14, 0.17);
      }
      part(g, UNIT.cyl, WOOD, 2.3, 0.6, 0.9, 0.42, 1.2, 0.42); for (const y of [0.25, 0.95]) part(g, UNIT.cyl, 0x3a3a40, 2.3, y, 0.9, 0.44, 0.08, 0.44);
      for (const x of [-2.2, -2.5]) part(g, UNIT.cyl, 0xd8c8a0, x, 0.45, 1.3 - (x + 2.2) * 2, 0.34, 0.9, 0.28);
      part(g, UNIT.box, 0xe8dcc0, 0, 2.6, 1.15, 1.6, 0.5, 0.06); part(g, UNIT.box, roofC, 0, 2.6, 1.17, 1.4, 0.32, 0.04);
      break;
    }
    case 'fountain': {
      part(g, UNIT.cyl, stone, 0, 0.4, 0, 3, 0.8, 3);
      part(g, UNIT.cyl, 0x3aa0ff, 0, 0.72, 0, 2.7, 0.1, 2.7, { glow: true });
      part(g, UNIT.cyl, stone, 0, 1.6, 0, 0.5, 2.4, 0.5);
      part(g, UNIT.cyl, stone, 0, 2.8, 0, 1.4, 0.3, 1.4);
      part(g, UNIT.sphere, 0x80d0ff, 0, 3.2, 0, 0.28, 0.45, 0.28, { glow: true });
      break;
    }
    case 'barracks': {
      part(g, UNIT.box, stone, 0, 2.2, 0, 12, 4.4, 7);
      roof(g, 12, 7, 2.4, 4.4, 0x5a4a40, 0.5, stone);
      for (let i = 0; i < 4; i++) part(g, UNIT.box, 0xd02a4a, -4.5 + i * 3, 3, 3.55, 1.0, 1.8, 0.05);
      part(g, UNIT.box, WOOD, 0, 1.4, 3.55, 1.8, 2.8, 0.1);
      for (let i = 0; i < 3; i++) { part(g, UNIT.cyl, WOOD, -4 + i * 4, 1, 5.5, 0.12, 2, 0.12); part(g, UNIT.sphere, 0xe8d8a8, -4 + i * 4, 1.6, 5.5, 0.4, 0.6, 0.4); }
      break;
    }
    case 'wall': {
      part(g, UNIT.box, stone, 0, 2.5, 0, 12, 5, 1.6);
      for (let i = -5; i <= 5; i += 2) part(g, UNIT.box, stone, i, 5.4, 0, 1.1, 0.8, 1.6);
      break;
    }
    case 'guild': {
      part(g, UNIT.box, stone, 0, 0.6, 0, 14, 1.2, 10);
      part(g, UNIT.box, 0xe8d8c0, 0, 4.2, 0, 13, 6, 9);
      for (const x of [-6.4, -2.1, 2.1, 6.4]) part(g, UNIT.box, DARKWOOD, x, 4.2, 4.55, 0.35, 6, 0.35);
      part(g, UNIT.box, DARKWOOD, 0, 7.3, 0, 13.6, 0.35, 9.6);
      roof(g, 13, 9, 4, 7.3, roofC);
      windows(g, 12, 9, 5, 4, glow);
      part(g, UNIT.box, WOOD, 0, 2.2, 4.55, 2.4, 3.2, 0.12);
      part(g, UNIT.box, 0x3a2a5a, 0, 4.6, 4.7, 3.2, 1.0, 0.1);
      part(g, UNIT.oct, 0xffd36a, 0, 4.6, 4.78, 0.4, 0.4, 0.05, { glow: true });
      part(g, UNIT.cyl, DARKWOOD, 6, 9.5, 0, 0.12, 5, 0.12);
      part(g, UNIT.box, 0x6a2aa0, 6.9, 11.3, 0, 1.8, 1.1, 0.05);
      break;
    }
    default: break;
  }
  bake(g, false);
  g.traverse((o) => { if (o.isMesh && o.material?.isMeshToonMaterial) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, def, type };
}
