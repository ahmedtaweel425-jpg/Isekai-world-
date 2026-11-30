import * as THREE from 'three';
import { MeshKit } from '../character/CharacterBuilder.js';
import { buildBuilding, BUILDINGS } from './Buildings.js';
import { mulberry32, TAU } from '../core/utils.js';

const { part, spike, bake, UNIT } = MeshKit;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const WHITE = 0xf2efe8, GOLD = 0xe8c060, ROYAL = 0x2a4ab0, DARK = 0x1a1420, OBS = 0x18101e, IRON = 0x4a4a54, WOOD = 0x8a5a3a;

function crenels(g, cx, cz, w, d, y, col, step = 2) {
  for (let x = -w / 2; x <= w / 2; x += step) for (const z of [-d / 2, d / 2]) part(g, UNIT.box, col, cx + x, y, cz + z, step * 0.5, 1.1, 0.8);
  for (let z = -d / 2; z <= d / 2; z += step) for (const x of [-w / 2, w / 2]) part(g, UNIT.box, col, cx + x, y, cz + z, 0.8, 1.1, step * 0.5);
}
function tower(g, x, z, r, h, col, roof, roofH = null) {
  part(g, UNIT.cyl, col, x, h / 2, z, r, h, r);
  part(g, UNIT.cyl, col, x, h + 0.4, z, r * 1.15, 0.8, r * 1.15);
  if (roof !== null) spike(g, UNIT.cone, roof, V(x, h + 0.8, z), V(0, 1, 0), roofH ?? r * 2.6, r * 1.25);
}

// Extra building metadata (structures usable in the player's kingdom have costs/effects in Kingdom.js)
export const STRUCTURES = {
  castle: { name: 'Grand Castle', w: 44, d: 36 }, throneHall: { name: 'Throne Hall', w: 26, d: 38 }, colosseum: { name: 'Colosseum', w: 84, d: 84, noCollide: true },
  guildhq: { name: 'Guild HQ', w: 20, d: 14 }, spiritTree: { name: 'Spirit World-Tree', w: 14, d: 14 }, floatingShrine: { name: 'Floating Shrine', w: 0, d: 0, noCollide: true },
  forge: { name: 'Iron Forge', w: 16, d: 12 }, fortress: { name: 'Warrior Fortress', w: 40, d: 40, noCollide: true }, dwarfHall: { name: 'Dwarven Hall Gate', w: 30, d: 8 },
  obsidianTower: { name: 'Obsidian Spire', w: 10, d: 10 }, citadel: { name: 'Obsidian Citadel', w: 30, d: 30 }, demonTent: { name: 'War Tent', w: 7, d: 7 },
  archerTower: { name: 'Archer Tower', w: 6, d: 6 }, arcaneTower: { name: 'Arcane Tower', w: 6, d: 6 }, blacksmith: { name: 'Blacksmith Forge', w: 10, d: 8 },
  alchemyLab: { name: 'Alchemy Lab', w: 9, d: 9 }, mine: { name: 'Mine', w: 10, d: 8 }, farm: { name: 'Farm', w: 18, d: 14, noCollide: true }, market: { name: 'Market', w: 16, d: 12 },
  teleportCircle: { name: 'Teleport Circle', w: 0, d: 0, noCollide: true }, dungeonGate: { name: 'Dungeon Gate', w: 10, d: 4 }, banner: { name: 'Sovereign Banner', w: 1, d: 1 },
  goddessStatue: { name: 'Goddess Statue', w: 5, d: 5 },
  lamp: { name: 'Lamp', w: 0.6, d: 0.6 }, campfire: { name: 'Bonfire', w: 2, d: 2 }, wallSeg: { name: 'Stone Wall', w: 12, d: 2.4 }, gate: { name: 'Gatehouse', w: 14, d: 6 },
};

export function buildStructure(type, seed = 1, level = 1, opts = {}) {
  if (BUILDINGS[type]) return buildBuilding(type, seed);
  const rng = mulberry32(seed);
  const g = MeshKit.root();
  const anim = [];
  const L = level;
  switch (type) {
    case 'castle': {
      part(g, UNIT.box, 0xd8d4cc, 0, 1, 0, 44, 2, 36);
      part(g, UNIT.box, WHITE, 0, 9, -4, 30, 16, 22);
      crenels(g, 0, -4, 30, 22, 17.5, WHITE);
      part(g, UNIT.box, WHITE, 0, 22, -6, 14, 12, 12);
      crenels(g, 0, -6, 14, 12, 28.5, WHITE);
      spike(g, UNIT.cone, ROYAL, V(0, 29, -6), V(0, 1, 0), 14, 8);
      part(g, UNIT.oct, GOLD, 0, 44, -6, 1.2, 2, 1.2, { glow: true, boost: 1.4 });
      for (const [x, z] of [[-20, -16], [20, -16], [-20, 14], [20, 14]]) { tower(g, x, z, 4, 26, WHITE, ROYAL, 12); part(g, UNIT.box, GOLD, x, 39.5, z, 0.2, 3, 0.2); part(g, UNIT.box, 0xd02a4a, x + 1.1, 40, z, 2, 1.2, 0.05); }
      for (const [x, z] of [[-11, 7], [11, 7]]) tower(g, x, z, 2.6, 22, WHITE, GOLD, 8);
      part(g, UNIT.box, 0x3a2418, 0, 5, 7.05, 6, 10, 0.4);
      part(g, UNIT.box, GOLD, 0, 10.3, 7.1, 6.6, 0.5, 0.4);
      for (let i = 0; i < 6; i++) part(g, UNIT.box, 0xffe0a0, -12.5 + i * 5, 12, 7.05, 1.2, 2.4, 0.1, { glow: true });
      for (const s of [-1, 1]) { part(g, UNIT.box, 0xd02a4a, s * 6, 11, 7.12, 2.6, 6, 0.05); part(g, UNIT.oct, GOLD, s * 6, 12, 7.18, 0.8, 1, 0.05, { glow: true }); }
      // grand stairs
      for (let i = 0; i < 5; i++) part(g, UNIT.box, 0xe8e4dc, 0, 0.2 + i * 0.4, 9 + (4 - i) * 1.2, 12, 0.4, 1.2);
      break;
    }
    case 'throneHall': {
      part(g, UNIT.box, 0xe8e4dc, 0, 0.5, 0, 26, 1, 38);
      part(g, UNIT.box, 0xa01830, 0, 1.03, 2, 4, 0.06, 32);
      for (const s of [-1, 1]) {
        part(g, UNIT.box, WHITE, s * 12.6, 6, 0, 0.8, 11, 38);
        for (let i = 0; i < 6; i++) {
          part(g, UNIT.cyl, WHITE, s * 8, 6, -15 + i * 6, 0.7, 10, 0.7);
          part(g, UNIT.box, GOLD, s * 8, 11.2, -15 + i * 6, 1.8, 0.4, 1.8);
          part(g, UNIT.box, 0xd02a4a, s * 12.15, 6.5, -15 + i * 6, 0.05, 5, 2.4);
          part(g, UNIT.oct, GOLD, s * 12.1, 7.5, -15 + i * 6, 0.05, 0.8, 0.6, { glow: true });
        }
      }
      part(g, UNIT.box, WHITE, 0, 6, -18.6, 26, 11, 0.8);
      part(g, UNIT.box, WHITE, 0, 11.8, 0, 26.4, 0.6, 38.4);
      // enclosed royal hall: front façade with a grand arched doorway, buttresses and a pitched tiled roof
      for (const s of [-1, 1]) {
        part(g, UNIT.box, WHITE, s * 8.25, 6, 18.6, 9.5, 11, 0.8);
        for (let i = 0; i < 4; i++) part(g, UNIT.box, 0xe8e4dc, s * 13.3, 4, -15 + i * 10, 1.2, 8, 1.6);
        part(g, UNIT.box, 0xe8e4dc, s * 4, 5, 19.3, 1.4, 10, 1.2); part(g, UNIT.oct, GOLD, s * 4, 10.6, 19.3, 0.5, 0.8, 0.5, { glow: true });
        for (const z of [-9, 3]) { part(g, UNIT.box, 0x3a2a3a, s * 13.05, 7, z, 0.1, 4.2, 2.2); part(g, UNIT.box, 0x6aa0ff, s * 13.1, 7, z, 0.05, 3.8, 1.8, { glow: true }); }
      }
      part(g, UNIT.box, WHITE, 0, 10.2, 18.6, 7, 2.4, 0.8);
      part(g, UNIT.cyl, GOLD, 0, 8.6, 18.95, 3.6, 0.5, 3.6, { rx: Math.PI / 2 });
      part(g, UNIT.box, 0x3a1a1a, 0, 4.4, 18.9, 0.12, 7.6, 0.1);
      for (const s of [-1, 1]) part(g, UNIT.box, 0x5a2a1a, s * 1.6, 4.3, 19.1, 3.1, 7.6, 0.2, { ry: s * 1.2 });   // great doors, swung open
      part(g, UNIT.tri, WHITE, 0, 12.05, 0, 26.4, 7, 38.4);
      { const half = 13.9, h = 7.2, slope = Math.atan2(h, half), len = Math.hypot(h, half);
        for (const s of [-1, 1]) part(g, UNIT.box, ROYAL, s * half / 2, 12.1 + h / 2, 0, len, 0.4, 39.6, { rz: -s * slope });
        part(g, UNIT.box, GOLD, 0, 12.15 + h, 0, 0.5, 0.5, 40); }
      part(g, UNIT.oct, GOLD, 0, 15.5, 19.25, 1.4, 1.8, 0.2, { glow: true });
      for (const s of [-1, 1]) { part(g, UNIT.box, 0xd02a4a, s * 6, 7, 19.1, 2, 5, 0.06); part(g, UNIT.oct, GOLD, s * 6, 8, 19.15, 0.5, 0.65, 0.05, { glow: true }); }
      // dais & throne
      for (let i = 0; i < 3; i++) part(g, UNIT.box, 0xd8d0c4, 0, 1.2 + i * 0.4, -15 + i * 0.8, 10 - i * 2, 0.4, 5 - i * 1.4);
      part(g, UNIT.box, GOLD, 0, 3.2, -16, 2.4, 1, 2);
      part(g, UNIT.box, GOLD, 0, 5.2, -16.9, 2.4, 4.2, 0.4);
      part(g, UNIT.box, 0xa01830, 0, 3.75, -15.9, 1.9, 0.15, 1.7);
      for (const s of [-1, 1]) { part(g, UNIT.box, GOLD, s * 1.2, 4, -16, 0.3, 0.8, 2); part(g, UNIT.oct, 0xff3050, s * 1.2, 7.6, -16.9, 0.25, 0.35, 0.1, { glow: true }); }
      part(g, UNIT.oct, GOLD, 0, 8, -16.9, 0.6, 0.9, 0.15, { glow: true, boost: 1.5 });
      part(g, UNIT.box, 0xa01830, 0, 7, -18.15, 6, 8, 0.05);
      for (let i = 0; i < 3; i++) { const c = MeshKit.joint(g, 0, 10, -10 + i * 10); part(c, UNIT.torus, GOLD, 0, 0, 0, 2.2, 2.2, 2.2, { rx: Math.PI / 2 }); for (let k = 0; k < 6; k++) part(c, UNIT.sphere, 0xfff0c0, Math.cos(k) * 2.2, -0.2, Math.sin(k) * 2.2, 0.25, 0.35, 0.25, { glow: true, boost: 1.6 }); }
      break;
    }
    case 'colosseum': {
      const R = 38;
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * TAU;
        if (Math.abs(Math.sin(a)) < 0.12 && Math.cos(a) > 0) continue;
        if (Math.abs(Math.sin(a)) < 0.12 && Math.cos(a) < 0) continue;
        const x = Math.cos(a) * R, z = Math.sin(a) * R;
        const seg = MeshKit.joint(g, x, 0, z); seg.rotation.y = -a + Math.PI / 2;
        for (let t = 0; t < 4; t++) part(seg, UNIT.box, t % 2 ? 0xd8cbb4 : 0xc8bca4, 0, 1 + t * 2, t * 2.2, 8.8, 2, 2.4);
        part(seg, UNIT.box, 0xe0d4bc, 0, 6, 9.5, 8.8, 12, 1.2);
        for (let k = 0; k < 2; k++) part(seg, UNIT.box, 0x3a2a22, -2 + k * 4, 5, 10.15, 1.6, 3, 0.1);
        if (i % 4 === 0) { part(seg, UNIT.box, WOOD, 0, 15, 9.5, 0.2, 6, 0.2); part(seg, UNIT.box, i % 8 ? 0xd02a4a : ROYAL, 1, 16.5, 9.5, 2, 1.4, 0.05); }
      }
      part(g, new THREE.CylinderGeometry(30, 30, 0.3, 48), 0xe8d8a8, 0, 0.1, 0);
      part(g, UNIT.torus, 0xa08060, 0, 0.3, 0, 30, 30, 4, { rx: Math.PI / 2 });
      break;
    }
    case 'guildhq': {
      const b = buildBuilding('guild', seed); b.group.scale.setScalar(1.4); g.add(b.group);
      part(g, UNIT.box, 0x3a2a5a, 0, 9.5, 8, 6, 2, 0.2);
      part(g, UNIT.oct, 0xffd36a, 0, 9.5, 8.15, 0.8, 0.8, 0.1, { glow: true, boost: 1.4 });
      bake(g, false);
      return { group: g, type, anim };
    }
    case 'spiritTree': {
      const s = opts.scale || 1;
      part(g, UNIT.cyl, 0xd0d8e0, 0, 30 * s, 0, 4.5 * s, 60 * s, 4.5 * s);
      part(g, UNIT.cyl, 0xb8c4d0, 0, 6 * s, 0, 7 * s, 12 * s, 7 * s);
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; spike(g, UNIT.cone, 0xb8c4d0, V(Math.cos(a) * 4 * s, 4 * s, Math.sin(a) * 4 * s), V(Math.cos(a), -0.35, Math.sin(a)), 14 * s, 2.5 * s); }
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; spike(g, UNIT.cyl, 0xc8d0dc, V(0, (34 + i * 3) * s, 0), V(Math.cos(a), 0.7, Math.sin(a)), 22 * s, 1.4 * s); }
      const glow = [0x60ffd8, 0x90d8ff, 0xc0a0ff, 0x70ffb0];
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; const r = (i % 3 === 0 ? 0 : 16) * s; part(g, UNIT.sphere, glow[i % 4], Math.cos(a) * r, (52 + (i % 3) * 8) * s, Math.sin(a) * r, 14 * s, 9 * s, 14 * s, { glow: true }); }
      for (let i = 0; i < 20; i++) part(g, UNIT.sphere, 0xffffff, (rng() - 0.5) * 50 * s, (20 + rng() * 40) * s, (rng() - 0.5) * 50 * s, 0.4, 0.4, 0.4, { glow: true, boost: 2 });
      break;
    }
    case 'floatingShrine': {
      const isl = MeshKit.joint(g, 0, 0, 0);
      part(isl, new THREE.ConeGeometry(9, 14, 7), 0x6a7060, 0, -7, 0, 1, 1, 1, { rx: Math.PI });
      part(isl, new THREE.CylinderGeometry(9.2, 9, 1.4, 7), 0x5ab070, 0, 0.6, 0);
      for (const s2 of [-1, 1]) part(isl, UNIT.cyl, 0xe8f0ff, s2 * 2.4, 3.6, 4, 0.25, 4.4, 0.25);
      part(isl, UNIT.box, 0x60d0c0, 0, 6, 4, 6.4, 0.4, 0.5); part(isl, UNIT.box, 0x60d0c0, 0, 5.3, 4, 5, 0.25, 0.35);
      part(isl, UNIT.box, 0xf0f4ff, 0, 2.6, -2, 5, 3.2, 4);
      spike(isl, UNIT.cone4, 0x40a090, V(0, 4.2, -2), V(0, 1, 0), 3.2, 4.2);
      part(isl, UNIT.oct, 0x80fff0, 0, 3, 0.3, 0.6, 1, 0.2, { glow: true, boost: 1.8 });
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; part(isl, UNIT.oct, 0x90e0ff, Math.cos(a) * 7, -2 - rng() * 4, Math.sin(a) * 7, 0.6, 2, 0.6, { glow: true }); }
      anim.push({ obj: isl, kind: 'bob', amp: 1.2, speed: 0.4 + rng() * 0.3, base: 0 });
      break;
    }
    case 'forge': case 'blacksmith': {
      const s = type === 'forge' ? 1.5 : 1;
      part(g, UNIT.box, 0x4a3a34, 0, 3 * s, 0, 12 * s, 6 * s, 9 * s);
      part(g, UNIT.box, 0x2a2224, 0, 6.6 * s, 0, 12.6 * s, 1.2 * s, 9.6 * s);
      for (const x of [-3.5, 3.5]) { part(g, UNIT.cyl, 0x3a302c, x * s, 10 * s, -2 * s, 1.2 * s, 8 * s, 1.2 * s); part(g, UNIT.cyl, 0xff6020, x * s, 14.1 * s, -2 * s, 0.9 * s, 0.2, 0.9 * s, { glow: true }); anim.push({ kind: 'smoke', x: x * s, y: 14.5 * s, z: -2 * s }); }
      part(g, UNIT.box, 0xff7020, 0, 2.2 * s, 4.52 * s, 4 * s, 2.6 * s, 0.1, { glow: true, boost: 1.4 });
      part(g, UNIT.box, 0x1a1414, 0, 3.8 * s, 4.55 * s, 4.6 * s, 0.4, 0.2);
      for (let i = 0; i < 2; i++) { part(g, UNIT.box, IRON, (-3 + i * 6) * s, 0.8, 7 * s, 1.4, 0.6, 0.7); part(g, UNIT.box, IRON, (-3 + i * 6) * s, 0.3, 7 * s, 0.5, 0.6, 0.5); }
      part(g, UNIT.cyl, 0x2a2224, 5 * s, 0.8, 6.5 * s, 1, 1.6, 1);
      part(g, UNIT.cyl, 0xff8030, 5 * s, 1.62, 6.5 * s, 0.85, 0.05, 0.85, { glow: true });
      break;
    }
    case 'fortress': {
      const W = 40, wc = 0x5a4a44;
      for (const [x, z, w, d] of [[0, -W / 2, W, 3], [-W / 2, 0, 3, W], [W / 2, 0, 3, W], [-12, W / 2, 16, 3], [12, W / 2, 16, 3]]) { part(g, UNIT.box, wc, x, 4, z, w, 8, d); crenels(g, x, z, w - 1, d - 1, 8.5, 0x4a3a34, 2.5); }
      for (const [x, z] of [[-20, -20], [20, -20], [-20, 20], [20, 20]]) { tower(g, x, z, 3.5, 14, 0x4a3a34, 0x8a2a1a, 6); for (let k = 0; k < 4; k++) spike(g, UNIT.cone, 0xcfc8c0, V(x + Math.cos(k * 1.57) * 3.6, 10, z + Math.sin(k * 1.57) * 3.6), V(Math.cos(k * 1.57), 0.3, Math.sin(k * 1.57)), 2, 0.3); }
      part(g, UNIT.box, 0x6a5040, 0, 7, -4, 14, 14, 12);
      spike(g, UNIT.cone4, 0x8a2a1a, V(0, 14, -4), V(0, 1, 0), 7, 10, { ry: Math.PI / 4 });
      part(g, UNIT.box, 0xff6020, 0, 10, 2.05, 3, 2, 0.1, { glow: true });
      for (let i = 0; i < 3; i++) { part(g, UNIT.box, WOOD, -6 + i * 6, 3, 10, 0.2, 6, 0.2); part(g, UNIT.box, 0xc04020, -5.2 + i * 6, 5, 10, 1.6, 2.2, 0.05); }
      break;
    }
    case 'dwarfHall': {
      part(g, UNIT.box, 0x4a3a34, 0, 12, -2, 30, 24, 6);
      part(g, UNIT.box, 0x2a201c, 0, 7, 1.05, 10, 14, 0.3);
      part(g, UNIT.box, GOLD, 0, 14.3, 1.1, 11, 0.8, 0.4);
      part(g, UNIT.box, 0xff7020, 0, 7, 1.15, 8, 0.3, 0.1, { glow: true });
      for (const s2 of [-1, 1]) {
        part(g, UNIT.box, 0x6a5a50, s2 * 10, 3, 2, 3, 6, 3);
        part(g, UNIT.box, 0x6a5a50, s2 * 10, 10, 2, 3.4, 8, 2.6);
        part(g, UNIT.sphere, 0x6a5a50, s2 * 10, 15.5, 2, 1.6, 1.8, 1.6);
        part(g, UNIT.box, 0xb8a080, s2 * 10, 14.6, 3.4, 1.4, 1.6, 0.4);
        part(g, UNIT.box, IRON, s2 * 11.6, 10, 3, 0.5, 9, 0.5);
      }
      for (let i = 0; i < 5; i++) part(g, UNIT.box, 0x6a5a50, -12 + i * 6, 23.5, 1, 4, 2, 0.8);
      break;
    }
    case 'obsidianTower': {
      const h = opts.h || 34;
      part(g, new THREE.CylinderGeometry(2.5, 5, h, 6), OBS, 0, h / 2, 0);
      for (let i = 0; i < 4; i++) { const y = 6 + i * (h / 5); part(g, UNIT.box, 0xff2040, 0, y, 4.2 - i * 0.4, 1, 2, 0.1, { glow: true, boost: 1.4 }); spike(g, UNIT.cone4, OBS, V(0, y, 0), V(Math.cos(i * 1.7), 0.6, Math.sin(i * 1.7)), 7, 1.2); }
      spike(g, UNIT.cone, OBS, V(0, h, 0), V(0, 1, 0), 10, 2.6);
      part(g, UNIT.oct, 0xff2050, 0, h + 12, 0, 1.4, 2.4, 1.4, { glow: true, boost: 1.6 });
      anim.push({ kind: 'spinGlow', y: h + 12 });
      break;
    }
    case 'citadel': {
      part(g, UNIT.box, OBS, 0, 6, 0, 30, 12, 30);
      for (let i = -6; i <= 6; i += 3) for (const z of [-15, 15]) spike(g, UNIT.cone4, OBS, V(i * 2, 12, z), V(0, 1, 0), 4, 0.8);
      part(g, UNIT.box, 0xff2040, 0, 5, 15.05, 6, 8, 0.1, { glow: true });
      for (const [x, z, h] of [[-12, -12, 40], [12, -12, 36], [-12, 12, 30], [12, 12, 34], [0, 0, 58]]) {
        part(g, new THREE.CylinderGeometry(2, 4, h, 6), OBS, x, h / 2, z);
        spike(g, UNIT.cone, OBS, V(x, h, z), V(0, 1, 0), 8, 2.2);
        part(g, UNIT.box, 0xff2040, x, h * 0.7, z + 3.3, 0.8, 2, 0.1, { glow: true });
      }
      part(g, UNIT.oct, 0xff2050, 0, 72, 0, 2.5, 4, 2.5, { glow: true, boost: 1.8 });
      break;
    }
    case 'demonTent': {
      part(g, UNIT.cone, 0x3a1020, 0, 3, 0, 4, 6, 4);
      part(g, UNIT.box, 0x1a0810, 0, 1.4, 3, 1.6, 2.8, 0.2);
      for (let i = 0; i < 5; i++) spike(g, UNIT.cone, 0xd8c8b0, V(Math.cos(i * 1.25) * 2, 5, Math.sin(i * 1.25) * 2), V(Math.cos(i * 1.25), 1, Math.sin(i * 1.25)), 2.2, 0.2);
      part(g, UNIT.box, WOOD, 3.5, 4, 3, 0.2, 8, 0.2);
      part(g, UNIT.box, 0x8a1030, 4.5, 6.5, 3, 2, 3, 0.05);
      part(g, UNIT.oct, 0xff3050, 4.5, 6.5, 3.05, 0.5, 0.7, 0.05, { glow: true });
      break;
    }
    case 'campfire': {
      for (let i = 0; i < 6; i++) part(g, UNIT.box, 0x4a3020, Math.cos(i) * 0.3, 0.3, Math.sin(i) * 0.3, 0.2, 0.2, 1.6, { ry: i });
      part(g, UNIT.cone, 0xff7020, 0, 0.9, 0, 0.6, 1.4, 0.6, { glow: true, boost: 1.5 });
      part(g, UNIT.cone, 0xffd040, 0, 0.8, 0, 0.35, 0.9, 0.35, { glow: true, boost: 1.6 });
      anim.push({ kind: 'fire', y: 1.2 });
      break;
    }
    case 'archerTower': {
      const h = 9 + L * 3;
      part(g, UNIT.box, 0xa8a098, 0, h / 2, 0, 4.4, h, 4.4);
      part(g, UNIT.box, WOOD, 0, h + 0.3, 0, 6, 0.6, 6);
      crenels(g, 0, 0, 5.4, 5.4, h + 1.1, WOOD, 1.6);
      if (L >= 2) spike(g, UNIT.cone4, 0x3a5ab0, V(0, h + 1.8, 0), V(0, 1, 0), 3 + L, 4.2, { ry: Math.PI / 4 });
      if (L >= 3) part(g, UNIT.oct, GOLD, 0, h + 6.5, 0, 0.5, 0.8, 0.5, { glow: true });
      break;
    }
    case 'arcaneTower': {
      const h = 10 + L * 3;
      part(g, UNIT.cyl, 0x8a80a8, 0, h / 2, 0, 2.2, h, 2.2);
      for (let i = 0; i < L + 1; i++) part(g, UNIT.torus, 0xb090ff, 0, 3 + i * (h / (L + 2)), 0, 2.4, 2.4, 2.4, { rx: Math.PI / 2, glow: true });
      const orb = MeshKit.joint(g, 0, h + 3, 0);
      part(orb, UNIT.oct, 0xc080ff, 0, 0, 0, 1.2 + L * 0.2, 2 + L * 0.3, 1.2 + L * 0.2, { glow: true, boost: 1.6 });
      anim.push({ obj: orb, kind: 'spin' });
      break;
    }
    case 'alchemyLab': {
      part(g, UNIT.cyl, 0xe0d8c8, 0, 2.5, 0, 4, 5, 4);
      spike(g, UNIT.cone, 0x3a8a5a, V(0, 5, 0), V(0, 1, 0), 4, 4.8);
      part(g, UNIT.cyl, WOOD, 0, 1.5, 4.05, 0.9, 2.8, 0.1);
      part(g, UNIT.cyl, 0x2a2a2a, 3.5, 0.8, 3.5, 1.2, 1.2, 1.2);
      part(g, UNIT.cyl, 0x70ff80, 3.5, 1.42, 3.5, 1.0, 0.05, 1.0, { glow: true, boost: 1.4 });
      for (let i = 0; i < 4; i++) part(g, UNIT.sphere, [0xff5080, 0x50a0ff, 0xffd040, 0x80ff80][i], -2.5 + i * 0.6, 3.2, 3.6, 0.22, 0.3, 0.22, { glow: true });
      anim.push({ kind: 'bubbles', x: 3.5, y: 1.6, z: 3.5 });
      break;
    }
    case 'mine': {
      part(g, UNIT.sphere, 0x6a6058, 0, 0, -1, 7, 6, 5);
      part(g, UNIT.box, 0x0a0808, 0, 2, 3.4, 3.6, 4, 0.2);
      for (const s2 of [-1, 1]) part(g, UNIT.box, WOOD, s2 * 2, 2, 3.6, 0.5, 4.4, 0.5);
      part(g, UNIT.box, WOOD, 0, 4.2, 3.6, 4.8, 0.5, 0.5);
      for (let i = 0; i < 4; i++) part(g, UNIT.box, IRON, 0, 0.1, 5 + i * 1.5, 2, 0.1, 0.2);
      part(g, UNIT.box, 0x5a4a3a, 0, 0.8, 6.5, 1.6, 1, 1.2);
      for (let i = 0; i < L * 2; i++) part(g, UNIT.oct, [0x80d0ff, 0xffd060, 0xc080ff][i % 3], -0.4 + (i % 3) * 0.4, 1.5, 6.5, 0.25, 0.3, 0.25, { glow: true });
      break;
    }
    case 'farm': {
      for (let r = 0; r < 4 + L; r++) for (let c = 0; c < 8; c++) part(g, UNIT.cone, r % 2 ? 0xe0c040 : 0x60c040, -7 + c * 2, 0.6, -5 + r * 2, 0.4, 1.2, 0.4);
      part(g, UNIT.box, 0x8a3020, 7, 2.5, 4, 5, 5, 5);
      for (const s2 of [-1, 1]) part(g, UNIT.box, 0x5a3020, 7 + s2 * 1.25, 5.8, 4, 3, 0.2, 5.6, { rz: -s2 * 0.6 });
      for (let i = 0; i < 9; i++) part(g, UNIT.box, WOOD, -9 + i * 2.2, 0.6, 7.5, 0.15, 1.2, 0.15);
      break;
    }
    case 'market': {
      for (let i = 0; i < 4; i++) { const b = buildBuilding('stall', seed + i); b.group.position.set((i % 2) * 7 - 3.5, 0, Math.floor(i / 2) * 6 - 3); b.group.rotation.y = i % 2 ? -0.3 : 0.3; g.add(b.group); }
      bake(g, false);
      return { group: g, type, anim };
    }
    case 'teleportCircle': {
      const rune = MeshKit.joint(g, 0, 0.15, 0);
      part(rune, new THREE.RingGeometry(3.2, 3.6, 40).rotateX(-Math.PI / 2), 0x80e0ff, 0, 0, 0, 1, 1, 1, { glow: true, boost: 1.4 });
      part(rune, new THREE.RingGeometry(1.8, 2.0, 6).rotateX(-Math.PI / 2), 0xc0a0ff, 0, 0.01, 0, 1, 1, 1, { glow: true, boost: 1.4 });
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; part(rune, UNIT.box, 0xa0f0ff, Math.cos(a) * 2.7, 0.02, Math.sin(a) * 2.7, 0.15, 0.02, 0.6, { ry: -a, glow: true }); }
      part(g, new THREE.CylinderGeometry(4, 4.2, 0.3, 24), 0xd8d4e8, 0, 0.05, 0);
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.78; part(g, UNIT.box, 0xd8d4e8, Math.cos(a) * 4.6, 2, Math.sin(a) * 4.6, 0.7, 4, 0.7); part(g, UNIT.oct, 0x80e0ff, Math.cos(a) * 4.6, 4.6, Math.sin(a) * 4.6, 0.4, 0.7, 0.4, { glow: true, boost: 1.5 }); }
      const crys = MeshKit.joint(g, 0, 4, 0);
      part(crys, UNIT.oct, 0xa0f0ff, 0, 0, 0, 0.6, 1.1, 0.6, { glow: true, boost: 1.6 });
      anim.push({ obj: rune, kind: 'spin', speed: 0.4 }, { obj: crys, kind: 'bobspin', base: 4 });
      break;
    }
    case 'dungeonGate': {
      const tc = opts.color || 0x9040ff;
      part(g, UNIT.box, 0x4a4450, -4.5, 4, 0, 2.5, 8, 3);
      part(g, UNIT.box, 0x4a4450, 4.5, 4, 0, 2.5, 8, 3);
      part(g, UNIT.box, 0x3a3440, 0, 8.6, 0, 12, 2, 3.4);
      spike(g, UNIT.cone4, 0x2a2430, V(0, 9.6, 0), V(0, 1, 0), 3, 2.5);
      for (const s2 of [-1, 1]) part(g, UNIT.sphere, 0xd8d0c0, s2 * 4.5, 8.5, 1.6, 0.7, 0.8, 0.7);
      const portal = MeshKit.joint(g, 0, 4, 0.1);
      part(portal, new THREE.CircleGeometry(3.4, 32), tc, 0, 0, 0, 1, 1.15, 1, { glow: true });
      part(portal, new THREE.RingGeometry(1.2, 2.2, 5), 0xffffff, 0, 0, 0.02, 1, 1.15, 1, { glow: true });
      anim.push({ obj: portal, kind: 'spinZ' });
      break;
    }
    case 'banner': {
      part(g, UNIT.cyl, GOLD, 0, 5, 0, 0.18, 10, 0.18);
      part(g, UNIT.oct, GOLD, 0, 10.3, 0, 0.4, 0.6, 0.4, { glow: true });
      part(g, UNIT.box, opts.color || 0x6a2aa0, 1.6, 8, 0, 3, 3.6, 0.06);
      part(g, UNIT.oct, 0xffd36a, 1.6, 8, 0.05, 0.6, 0.8, 0.05, { glow: true });
      part(g, UNIT.cyl, 0xd8d0c0, 0, 0.3, 0, 1.2, 0.6, 1.2);
      break;
    }
    case 'goddessStatue': {
      part(g, new THREE.CylinderGeometry(2.6, 3, 1.2, 8), 0xd8d4cc, 0, 0.6, 0);
      part(g, new THREE.CylinderGeometry(1.6, 2, 1.6, 8), 0xe8e4dc, 0, 2, 0);
      part(g, new THREE.CylinderGeometry(0.55, 1.4, 4.2, 10), 0xf4f0ff, 0, 4.9, 0);
      part(g, UNIT.sphere, 0xf4f0ff, 0, 7.4, 0, 0.55, 0.62, 0.55);
      part(g, UNIT.sphere, 0xf0e0a0, 0, 7.55, -0.15, 0.6, 0.75, 0.5);
      for (const s2 of [-1, 1]) { spike(g, UNIT.sphereLo, 0xffffff, V(s2 * 0.4, 6.4, -0.3), V(s2 * 1, 0.8, -0.4), 2.6, 0.35, { flat: 0.3 }); spike(g, UNIT.cyl, 0xf4f0ff, V(s2 * 0.5, 6.4, 0), V(s2 * 0.4, 1, 0.5), 1.5, 0.14); }
      part(g, new THREE.TorusGeometry(0.6, 0.05, 6, 24), 0xffe680, 0, 8.4, -0.1, 1, 1, 1, { rx: Math.PI / 2, glow: true, boost: 1.6 });
      part(g, UNIT.oct, 0xfff0c0, 0, 9.2, 0.6, 0.35, 0.5, 0.35, { glow: true, boost: 1.8 });
      break;
    }
    case 'lamp': {
      const IRON = 0x24242a, HEXG = new THREE.CylinderGeometry(1, 1, 1, 6);
      part(g, UNIT.box, 0xb8b0a4, 0, 0.3, 0, 0.7, 0.6, 0.7); part(g, UNIT.box, 0x9a9288, 0, 0.65, 0, 0.5, 0.1, 0.5);
      part(g, UNIT.cyl, IRON, 0, 2.3, 0, 0.07, 3.3, 0.07);
      for (let i = 0; i < 4; i++) part(g, UNIT.cyl, IRON, 0, 1 + i * 0.12, 0, 0.12 - i * 0.015, 0.06, 0.12 - i * 0.015);
      // curved arm (shepherd's crook) built from short tilted segments
      for (let i = 0; i < 6; i++) { const a = i / 5 * Math.PI * 0.75, r = 0.45; part(g, UNIT.cyl, IRON, Math.sin(a) * r, 3.95 + Math.cos(a) * r - r + 0.45, 0, 0.05, 0.28, 0.05, { rz: -a }); }
      part(g, UNIT.oct, IRON, 0, 4.5, 0, 0.09, 0.14, 0.09);
      part(g, UNIT.cyl, IRON, 0.62, 3.55, 0, 0.015, 0.45, 0.015);
      part(g, HEXG, IRON, 0.62, 3.3, 0, 0.24, 0.07, 0.24); spike(g, UNIT.cone, IRON, V(0.62, 3.33, 0), V(0, 1, 0), 0.22, 0.22);
      part(g, HEXG, 0x9ae8ff, 0.62, 3.0, 0, 0.17, 0.48, 0.17, { glow: true, boost: 1.3 });
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; part(g, UNIT.box, IRON, 0.62 + Math.cos(a) * 0.19, 3.0, Math.sin(a) * 0.19, 0.025, 0.52, 0.025); }
      part(g, HEXG, IRON, 0.62, 2.72, 0, 0.19, 0.06, 0.19); part(g, UNIT.oct, 0x9ae8ff, 0.62, 2.6, 0, 0.06, 0.1, 0.06, { glow: true });
      break;
    }
    case 'wallSeg': {
      part(g, UNIT.box, opts.color || 0xd8d4cc, 0, 3.5, 0, 12, 7, 2.4);
      crenels(g, 0, 0, 11, 1.6, 7.5, opts.color || 0xd8d4cc, 2);
      break;
    }
    case 'gate': {
      const c = opts.color || 0xd8d4cc;
      for (const s2 of [-1, 1]) tower(g, s2 * 6, 0, 3, 12, c, opts.roof ?? ROYAL, 5);
      part(g, UNIT.box, c, 0, 10, 0, 9, 4, 4);
      crenels(g, 0, 0, 8, 3, 12.5, c, 2);
      part(g, UNIT.box, GOLD, 0, 8.2, 2.05, 9, 0.4, 0.2);
      break;
    }
    default: break;
  }
  bake(g, false);
  g.traverse((o) => { if (o.isMesh && o.material?.isMeshToonMaterial) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, type, anim };
}
