import { fbm, ridged, valueNoise, smoothstep, lerp, clamp } from '../core/utils.js';
import { ROADS } from './Regions.js';

// ================================================================================================
// Planet geography: the original map becomes FIVE landmasses split by sea straits (Aurelia's
// diamond-shaped central continent + Sylvanor, Valkorath, Netheris and the Frontier), with a
// river valley through Aurelia. Two new continents lie across the open ocean.
// Roads keep narrow land causeways across the straits so walking routes still work.
// ================================================================================================
export const CORE_HALF = 900;
export const PLANET_HALF = 2800;
export const SEA_FLOOR = -22;

export const CONTINENTS = [
  { key: 'aurelia', name: 'Aurelia Central Continent', x: 0, z: 0, color: '#ffd36a' },
  { key: 'sylvanor', name: 'Sylvanor Eternal Forest', x: -600, z: -560, color: '#60ffb0' },
  { key: 'valkorath', name: 'Valkorath Volcanic Peaks', x: 600, z: -560, color: '#ff8040' },
  { key: 'netheris', name: 'Netheris Dark Continent', x: 590, z: 590, color: '#c060ff' },
  { key: 'frontier', name: 'Sovereign Frontier Isle', x: -580, z: 580, color: '#7affc8' },
  { key: 'dragon', name: 'Dragon Archipelago', x: 1900, z: -300, color: '#9ae8ff' },
  { key: 'calamity', name: 'Uncharted Calamity Continent', x: -120, z: 1950, color: '#ff5070' },
];
// Dragon Archipelago islands [x, z, radius] and roost spires [x, z, radius, height]
export const ISLANDS = [[1700, -420, 190], [1980, -560, 150], [2150, -260, 210], [1880, -120, 160], [1620, 40, 140], [2120, 120, 170], [2380, -480, 120], [1820, 260, 110]];
export const SPIRES = [[1720, -440, 55, 210], [2160, -280, 70, 260], [1990, -560, 45, 170], [2130, 120, 50, 190], [1890, -120, 40, 150], [2390, -480, 35, 140]];
export const CALAMITY = { x: -120, z: 1950, rx: 640, rz: 430 };

function roadDistance(x, z) {
  let best = Infinity;
  for (const [ax, az, bx, bz] of ROADS) {
    const abx = bx - ax, abz = bz - az;
    const t = clamp(((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz), 0, 1);
    const d = Math.hypot(x - (ax + abx * t), z - (az + abz * t));
    if (d < best) best = d;
  }
  return best;
}
export const riverX = (z) => 200 + Math.sin(z / 60) * 25 + Math.sin(z / 23) * 6;
// 0..1 how much of a strait (open water) a point is in the original map
export function straitMask(x, z) {
  // organic coastlines: a rounded (not diamond) channel, warped by layered noise, with bays and capes
  const ang = Math.atan2(z, x);
  const L1 = Math.abs(x) + Math.abs(z), L2 = Math.hypot(x, z);
  const shape = L1 * 0.62 + L2 * 0.38 * 1.32;                              // blend diamond → circle
  const wob = (fbm(x * 0.006 + 3, z * 0.006 - 7, 3, 404) - 0.5) * 70 + Math.sin(ang * 7 + 1.3) * 14;
  const width = 18 + fbm(x * 0.01, z * 0.01, 2, 77) * 16;                 // channels widen and narrow
  let m = 1 - smoothstep(width * 0.6, width * 1.6, Math.abs(shape - 650 + wob));
  const w2 = (fbm(x * 0.008, z * 0.008, 3, 505) - 0.5) * 60;
  if (Math.abs(z) > 540) m = Math.max(m, 1 - smoothstep(width * 0.6, width * 1.6, Math.abs(x + w2)));   // N & S straits
  if (Math.abs(x) > 540) m = Math.max(m, 1 - smoothstep(width * 0.6, width * 1.6, Math.abs(z + w2)));   // E & W straits
  return m;
}
export function riverMask(x, z) {
  if (z < -270 || z > 440) return 0;
  const d = Math.abs(x - riverX(z));
  const spring = smoothstep(-270, -200, z);
  return (1 - smoothstep(6, 13, d)) * spring;
}
// Applied at the end of the original terrain height function.
export function coreShape(x, z, h) {
  const road = smoothstep(7, 15, roadDistance(x, z));                    // land causeways along roads
  const s = straitMask(x, z) * road;
  if (s > 0) h = lerp(h, -7 - s * 3, s);
  // river valley through Aurelia
  if (z > -300 && z < 470) {
    const d = Math.abs(x - riverX(z)), sp = smoothstep(-300, -200, z);
    h -= (1 - smoothstep(10, 60, d)) * 5 * sp;
    const r = riverMask(x, z) * road;
    if (r > 0) h = lerp(h, -2.5, r);
  }
  // coastline into the open ocean
  const e = Math.max(Math.abs(x), Math.abs(z)) / CORE_HALF;
  h = lerp(h, SEA_FLOOR + 4, smoothstep(0.86, 0.99, e));
  return h;
}

// Height outside the original map: open ocean, the Dragon Archipelago and the Calamity Continent.
export function outerHeight(x, z) {
  let h = SEA_FLOOR + fbm(x * 0.002, z * 0.002, 3, 91) * 8;
  // Dragon Archipelago
  if (x > 1350 && x < 2650 && z > -800 && z < 500) {
    for (const [ix, iz, ir] of ISLANDS) {
      const d = Math.hypot(x - ix, z - iz) / ir * (1 + (fbm(x * 0.006, z * 0.006, 2, 12) - 0.5) * 0.5);
      if (d > 1.3) continue;
      const land = smoothstep(1.1, 0.6, d);
      h = Math.max(h, lerp(SEA_FLOOR, 3 + fbm(x * 0.012, z * 0.012, 3, 5) * 26 + ridged(x * 0.01, z * 0.01, 3, 8) * 18, land));
    }
    for (const [sx, sz, sr, sh] of SPIRES) {
      const d = Math.hypot(x - sx, z - sz) / sr;
      if (d < 1) h = Math.max(h, 10 + sh * Math.pow(1 - d, 1.7) * (0.85 + ridged(x * 0.05, z * 0.05, 2, 3) * 0.3));
    }
  }
  // Uncharted Calamity Continent
  const C = CALAMITY;
  const dc = Math.hypot((x - C.x) / C.rx, (z - C.z) / C.rz) * (1 + (fbm(x * 0.0025, z * 0.0025, 3, 33) - 0.5) * 0.6);
  if (dc < 1.25) {
    const land = smoothstep(1.05, 0.82, dc);
    const hills = 5 + fbm(x * 0.004, z * 0.004, 4, 71) * 38 + ridged(x * 0.007, z * 0.007, 4, 2) * 55 * smoothstep(0.55, 0.75, fbm(x * 0.002, z * 0.002, 2, 9));
    h = lerp(h, hills, land);
  }
  return h;
}
export function outerBiome(x, z) {
  if (x > 1300 && z < 600) return 'dragon';
  if (z > 1300) return 'calamity';
  return 'ocean';
}
// Vertex colour for outer terrain (linear rgb written to out[])
const hex = (c) => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255].map((v) => Math.pow(v, 2.2));
const P = { sand: hex(0xe2d29a), jungle: hex(0x2a7a30), jungle2: hex(0x3f9a3a), mud: hex(0x6a5a3a), rock: hex(0x6e6a72), rock2: hex(0x4e4a56), snow: hex(0xf2f6ff), drag: hex(0x4a8a5a), drag2: hex(0x6aa86a), seabed: hex(0x5a6a6a), moss: hex(0x3a6a3a) };
export function outerColor(x, z, h, slope, out) {
  const b = outerBiome(x, z), nn = valueNoise(x * 0.04, z * 0.04, 5);
  const mix = (a, c, t) => { for (let i = 0; i < 3; i++) out[i] = a[i] + (c[i] - a[i]) * t; };
  if (h < 1.5) { mix(P.seabed, P.sand, smoothstep(-6, 1.2, h)); return out; }
  if (b === 'calamity') { mix(P.jungle, P.jungle2, nn); if (valueNoise(x * 0.02, z * 0.02, 8) > 0.7) mix(out, P.mud, 0.5); }
  else { mix(P.drag, P.drag2, nn); }
  const rk = smoothstep(0.5, 0.95, slope) + (b === 'dragon' ? smoothstep(60, 120, h) : 0);
  if (rk > 0) mix(out, nn > 0.5 ? P.rock : P.rock2, Math.min(1, rk));
  const sn = smoothstep(150, 190, h + nn * 10);
  if (sn > 0) mix(out, P.snow, sn);
  if (h < 3) mix(out, P.sand, smoothstep(3, 1.5, h));
  return out;
}
