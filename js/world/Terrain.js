import { getMaterialFamily } from '../engine/Textures.js';
import * as THREE from 'three';
import { fbm, ridged, valueNoise, smoothstep, lerp, clamp } from '../core/utils.js';
import { REGIONS, VILLAGES, ROADS, regionWeight, regionAt } from './Regions.js';
import { coreShape, PLANET_HALF } from './Geography.js';

export const WORLD_SIZE = 1800;
export const HALF = WORLD_SIZE / 2;
export const WATER_LEVEL = 0;
export const LAVA_LEVEL = 9;
export { regionAt };

const RLIST = Object.values(REGIONS);

function wildHeight(x, z) {
  let h = (fbm(x * 0.0028, z * 0.0028, 5, 1) - 0.45) * 48;
  const m = smoothstep(0.56, 0.76, fbm(x * 0.0014 + 3.1, z * 0.0014 - 2.3, 3, 7));
  h += ridged(x * 0.005, z * 0.005, 4, 3) * 80 * m;
  return h;
}
function regionHeight(key, x, z, base) {
  switch (key) {
    case 'aurelia': return base * 0.3 + 6;
    case 'frontier': return base * 0.28 + 6 + fbm(x * 0.01, z * 0.01, 3, 5) * 6;
    case 'sylvanor': {
      const hills = fbm(x * 0.006, z * 0.006, 4, 11) * 28;
      const lake = smoothstep(0.44, 0.3, fbm(x * 0.0045 + 9, z * 0.0045 - 3, 3, 41));
      return 2 + hills - lake * 18;
    }
    case 'valkorath': {
      let h = 20 + ridged(x * 0.006, z * 0.006, 4, 3) * 50 * smoothstep(0.45, 0.7, fbm(x * 0.003, z * 0.003, 2, 17)) + fbm(x * 0.02, z * 0.02, 3, 4) * 6;
      const c = 1 - Math.abs(valueNoise(x * 0.011, z * 0.011, 77) * 2 - 1);
      h -= smoothstep(0.82, 0.96, c) * 19;
      return h;
    }
    case 'netheris': return 9 + ridged(x * 0.009, z * 0.009, 3, 9) * 24 + Math.pow(valueNoise(x * 0.07, z * 0.07, 3), 6) * 16;
    default: return base;
  }
}
// Analytic height used to build the grid; gameplay samples the grid so it matches the mesh.
export function rawHeight(x, z) {
  const base = wildHeight(x, z);
  let S = 0; const ws = [];
  for (const R of RLIST) { const w = regionWeight(R, x, z); ws.push(w); S += w; }
  let h;
  if (S <= 1e-4) h = base;
  else {
    const n = Math.max(1, S), wild = Math.max(0, 1 - S);
    h = base * wild;
    RLIST.forEach((R, i) => { if (ws[i] > 0) h += (ws[i] / n) * Math.min(1, S) * regionHeight(R.key, x, z, base); });
  }
  for (const R of RLIST) {
    const d = Math.hypot(x - R.x, z - R.z);
    if (d < R.cityR * 1.2) h = lerp(h, R.cityH, 1 - smoothstep(R.cityR * 0.6, R.cityR * 1.15, d));
  }
  for (const V of VILLAGES) {
    const d = Math.hypot(x - V.x, z - V.z);
    if (d < 55) h = lerp(h, Math.max(4, h * 0.3 + 3), 1 - smoothstep(28, 55, d));
  }
  h += (valueNoise(x * 0.05, z * 0.05, 9) - 0.5) * 1.0;
  return coreShape(x, z, h);   // sea straits, river valley and ocean coast (Geography.js)
}
export function roadDist(x, z) {
  let best = Infinity;
  for (const [ax, az, bx, bz] of ROADS) {
    const abx = bx - ax, abz = bz - az;
    const t = clamp(((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz), 0, 1);
    const d = Math.hypot(x - (ax + abx * t), z - (az + abz * t));
    if (d < best) best = d;
  }
  return best;
}
export function biomeAt(x, z) {
  const r = regionAt(x, z);
  if (r !== 'wilds') return r;
  const b = fbm(x * 0.0021 - 11, z * 0.0021 + 5, 3, 21);
  if (b > 0.6) return 'sakura';
  if (b < 0.38) return 'forest';
  return 'plains';
}

const C = (h) => new THREE.Color(h);
const PAL = {
  sand: C(0xe2d29a), grass: C(0x6cc24a), grass2: C(0x4aa83a), forest: C(0x2f7a34), sakura: C(0x9ad070), rock: C(0x7d7584), rock2: C(0x5a5466),
  snow: C(0xf2f6ff), dirt: C(0xa08060), road: C(0xb89a70),
  syl: C(0x2e9a72), syl2: C(0x48c0a0), sylGlow: C(0x6af0d0),
  valk: C(0x3a302e), valk2: C(0x5a4640), rust: C(0x8a4a2a), lavaRim: C(0xd0602a), ash: C(0x8a8080),
  neth: C(0x2a1830), neth2: C(0x3e2048), vein: C(0x9a2aa0),
  front: C(0x8ac84a), front2: C(0xa8d058), aur: C(0x70c850),
};
const _c = new THREE.Color(), _t = new THREE.Color();
function regionColor(key, h, slope, nn, x, z, out) {
  switch (key) {
    case 'sylvanor':
      out.copy(PAL.syl).lerp(PAL.syl2, nn);
      if (valueNoise(x * 0.08, z * 0.08, 31) > 0.82) out.lerp(PAL.sylGlow, 0.5);
      if (h < 1.5) out.lerp(PAL.sand, 0.6);
      break;
    case 'valkorath':
      out.copy(PAL.valk).lerp(PAL.valk2, nn);
      if (valueNoise(x * 0.03, z * 0.03, 12) > 0.65) out.lerp(PAL.rust, 0.5);
      if (h < LAVA_LEVEL + 3) out.lerp(PAL.lavaRim, smoothstep(LAVA_LEVEL + 3, LAVA_LEVEL, h));
      if (h > 55) out.lerp(PAL.ash, 0.6);
      return out;
    case 'netheris':
      out.copy(PAL.neth).lerp(PAL.neth2, nn);
      if (Math.abs(valueNoise(x * 0.025, z * 0.025, 66) - 0.5) < 0.03) out.lerp(PAL.vein, 0.8);
      return out;
    case 'frontier': out.copy(PAL.front).lerp(PAL.front2, nn); break;
    case 'aurelia': out.copy(PAL.aur).lerp(PAL.grass2, nn); break;
    default: {
      out.copy(PAL.grass).lerp(PAL.grass2, nn);
      const b = fbm(x * 0.0021 - 11, z * 0.0021 + 5, 3, 21);
      if (b < 0.38) out.lerp(PAL.forest, 0.7); else if (b > 0.6) out.lerp(PAL.sakura, 0.5);
      if (h < 1.3) out.copy(PAL.sand); else if (h < 2.2) out.lerp(PAL.sand, (2.2 - h) / 0.9);
    }
  }
  const rockK = smoothstep(0.55, 0.95, slope);
  if (rockK > 0) out.lerp(nn > 0.5 ? PAL.rock : PAL.rock2, rockK);
  const snowK = smoothstep(55, 70, h + nn * 6);
  if (snowK > 0) out.lerp(PAL.snow, snowK * (1 - rockK * 0.5));
  return out;
}

export class Terrain {
  constructor(scene, segments = 300) {
    this.seg = segments;
    this.step = WORLD_SIZE / segments;
    const n = segments + 1;
    this.n = n;
    this.heights = new Float32Array(n * n);
    for (let iy = 0; iy < n; iy++) for (let ix = 0; ix < n; ix++) this.heights[iy * n + ix] = rawHeight(-HALF + ix * this.step, -HALF + iy * this.step);
    const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3);
    for (let iy = 0; iy < n; iy++) for (let ix = 0; ix < n; ix++) {
      const i = iy * n + ix;
      const x = -HALF + ix * this.step, z = -HALF + iy * this.step, h = this.heights[i];
      pos[i * 3] = x; pos[i * 3 + 1] = h; pos[i * 3 + 2] = z;
      const hx = this.heights[iy * n + Math.min(n - 1, ix + 1)] - this.heights[iy * n + Math.max(0, ix - 1)];
      const hz = this.heights[Math.min(n - 1, iy + 1) * n + ix] - this.heights[Math.max(0, iy - 1) * n + ix];
      const slope = Math.hypot(hx, hz) / (2 * this.step);
      const nn = valueNoise(x * 0.04, z * 0.04, 5);
      // blend region palettes by weight
      let S = 0; _c.setRGB(0, 0, 0);
      for (const R of RLIST) {
        const w = regionWeight(R, x, z); if (w <= 0) continue;
        regionColor(R.key, h, slope, nn, x, z, _t); _c.r += _t.r * w; _c.g += _t.g * w; _c.b += _t.b * w; S += w;
      }
      if (S < 1) { regionColor('wilds', h, slope, nn, x, z, _t); const w = 1 - S; _c.r += _t.r * w; _c.g += _t.g * w; _c.b += _t.b * w; S = 1; }
      _c.multiplyScalar(1 / S);
      const rd = roadDist(x, z);
      if (rd < 9 && h > 1) _c.lerp(PAL.road, Math.min(0.92, 1.4 * (1 - rd / 9)));   // wide cobblestone trade roads
      col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
    }
    const idx = new Uint32Array(segments * segments * 6);
    let k = 0;
    for (let iy = 0; iy < segments; iy++) for (let ix = 0; ix < segments; ix++) {
      const a = iy * n + ix, b = (iy + 1) * n + ix, cc = (iy + 1) * n + ix + 1, d = iy * n + ix + 1;
      idx[k++] = a; idx[k++] = b; idx[k++] = d; idx[k++] = b; idx[k++] = cc; idx[k++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    this.mesh = new THREE.Mesh(geo, getMaterialFamily('toon').terrain);
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);

    const wg = new THREE.PlaneGeometry(PLANET_HALF * 2.6, PLANET_HALF * 2.6, 1, 1); wg.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(wg, new THREE.MeshPhongMaterial({ color: 0x2a86d8, specular: 0xffffff, shininess: 90, transparent: true, opacity: 0.78, emissive: 0x0a2a5a }));
    this.water.receiveShadow = true;
    scene.add(this.water);
    // Sylvanor mystical lake glow
    const S = REGIONS.sylvanor;
    const lg = new THREE.CircleGeometry(S.r * 1.1, 48); lg.rotateX(-Math.PI / 2);
    this.lakeGlow = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: 0x40ffd0, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.lakeGlow.position.set(S.x, 0.06, S.z);
    scene.add(this.lakeGlow);
    // Valkorath magma
    const V = REGIONS.valkorath;
    this.lavaUniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 } }]);
    const lavaMat = new THREE.ShaderMaterial({
      uniforms: this.lavaUniforms, fog: true,
      vertexShader: `#include <common>
        #include <fog_pars_vertex>
        varying vec2 vW; void main(){ vec4 wp = modelMatrix*vec4(position,1.); vW = wp.xz; vec4 mvPosition = viewMatrix*wp; gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <fog_pars_fragment>
        uniform float time; varying vec2 vW;
        float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x), mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x), f.y); }
        void main(){ vec2 p = vW*0.08; float n = n2(p + vec2(time*0.15, time*0.1))*0.6 + n2(p*2.7 - vec2(time*0.2,0.))*0.4;
          vec3 c = mix(vec3(0.6,0.05,0.0), vec3(1.0,0.55,0.05), smoothstep(0.35,0.75,n)); c += vec3(1.,0.9,0.4)*pow(n,6.)*2.;
          gl_FragColor = vec4(c*1.4,1.);
          #include <fog_fragment>
        }`,
    });
    const lv = new THREE.CircleGeometry(V.r * 0.92, 64); lv.rotateX(-Math.PI / 2);
    this.lava = new THREE.Mesh(lv, lavaMat);
    this.lava.position.set(V.x, LAVA_LEVEL, V.z);
    scene.add(this.lava);
    this.colorCanvas = this._buildMapCanvas(col);
  }
  isLava(x, z, y) {
    const V = REGIONS.valkorath;
    return y < LAVA_LEVEL + 0.4 && Math.hypot(x - V.x, z - V.z) < V.r * 0.92;
  }
  _buildMapCanvas(col) {
    const n = this.n, cv = document.createElement('canvas');
    cv.width = cv.height = n;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      const h = this.heights[i];
      let r = col[i * 3], g = col[i * 3 + 1], b = col[i * 3 + 2];
      const x = -HALF + (i % n) * this.step, z = -HALF + Math.floor(i / n) * this.step;
      if (h < WATER_LEVEL) { r = 0.12; g = 0.4; b = 0.75; }
      if (this.isLava(x, z, h)) { r = 1; g = 0.35; b = 0.05; }
      const shade = 0.85 + clamp((this.heights[Math.min(n * n - 1, i + 1)] - h) * 0.05, -0.15, 0.15);
      img.data[i * 4] = Math.min(255, Math.pow(r, 1 / 2.2) * 255 * shade); img.data[i * 4 + 1] = Math.min(255, Math.pow(g, 1 / 2.2) * 255 * shade); img.data[i * 4 + 2] = Math.min(255, Math.pow(b, 1 / 2.2) * 255 * shade); img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }
  getHeight(x, z) {
    const fx = clamp((x + HALF) / this.step, 0, this.seg - 0.0001);
    const fz = clamp((z + HALF) / this.step, 0, this.seg - 0.0001);
    const ix = Math.floor(fx), iz = Math.floor(fz);
    const u = fx - ix, v = fz - iz;
    const n = this.n, H = this.heights;
    const ha = H[iz * n + ix], hb = H[(iz + 1) * n + ix], hc = H[(iz + 1) * n + ix + 1], hd = H[iz * n + ix + 1];
    if (u + v <= 1) return ha + (hd - ha) * u + (hb - ha) * v;
    return hc + (hb - hc) * (1 - u) + (hd - hc) * (1 - v);
  }
  slopeAt(x, z) {
    const e = 2;
    return Math.hypot(this.getHeight(x + e, z) - this.getHeight(x - e, z), this.getHeight(x, z + e) - this.getHeight(x, z - e)) / (2 * e);
  }
  update(t) {
    this.water.position.y = WATER_LEVEL + Math.sin(t * 0.6) * 0.08;
    this.lavaUniforms.time.value = t;
    this.lakeGlow.material.opacity = 0.18 + Math.sin(t * 1.3) * 0.06;
  }
}
