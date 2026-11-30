import * as THREE from 'three';
import { getToonGradient } from './Renderer.js';

// ================================================================================================
// Procedural surface detail + shared shading uniforms (art styles, graphics tiers).
// One RGBA tile packs four grey-scale patterns so a single lookup serves every material:
//   R = stone bricks · G = wood planks · B = roof shingles · A = soft grass / dirt noise
// Shaders project it triplanar from world position, so no UV maps are needed.
// ================================================================================================
let N = 256;
let detailTex = null;

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function channel(draw) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'); g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, N, N);
  draw(g);
  return g.getImageData(0, 0, N, N).data;
}
const K = () => N / 256; // pattern scale factor so every resolution shows the same layout
function speckle(g, r, n, a, size = 2) {
  for (let i = 0; i < n * K() * K(); i++) { const v = Math.floor(r() * 255); g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(r() * N, r() * N, size * K(), size * K()); }
}
function bricks() {
  const r = rng(7);
  return channel((g) => {
    const rows = 8, h = N / rows, w = N / 4, k = K();
    for (let y = 0; y < rows; y++) for (let x = -1; x < 5; x++) {
      const ox = (y % 2) * w / 2, v = 170 + Math.floor(r() * 60);
      g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x * w + ox + 2 * k, y * h + 2 * k, w - 4 * k, h - 4 * k);
      if (N >= 512) for (let i = 0; i < 6; i++) { const c = v - 25 + Math.floor(r() * 50); g.fillStyle = `rgba(${c},${c},${c},.5)`; g.beginPath(); g.arc(x * w + ox + r() * w, y * h + r() * h, (2 + r() * 5) * k, 0, 7); g.fill(); }
    }
    g.strokeStyle = 'rgba(70,70,70,.9)'; g.lineWidth = 3 * k;
    for (let y = 0; y <= rows; y++) { g.beginPath(); g.moveTo(0, y * h); g.lineTo(N, y * h); g.stroke(); }
    for (let y = 0; y < rows; y++) for (let x = 0; x <= 4; x++) { const xx = x * w + (y % 2) * w / 2; g.beginPath(); g.moveTo(xx, y * h); g.lineTo(xx, y * h + h); g.stroke(); }
    speckle(g, r, 1600, 0.18);
  });
}
function planks() {
  const r = rng(11);
  return channel((g) => {
    const cols = 5, w = N / cols, k = K();
    for (let x = 0; x < cols; x++) {
      const v = 165 + Math.floor(r() * 55); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x * w, 0, w, N);
      for (let i = 0; i < 9 * k; i++) { const gx = x * w + 3 * k + r() * (w - 6 * k); g.strokeStyle = `rgba(80,80,80,${0.15 + r() * 0.25})`; g.lineWidth = (1 + r() * 1.5) * k; g.beginPath(); g.moveTo(gx, 0); g.bezierCurveTo(gx + (r() * 6 - 3) * k, N * 0.3, gx + (r() * 6 - 3) * k, N * 0.7, gx, N); g.stroke(); }
      if (r() < 0.6) { g.fillStyle = 'rgba(60,60,60,.5)'; g.beginPath(); g.ellipse(x * w + w / 2, r() * N, 4 * k, 7 * k, 0, 0, Math.PI * 2); g.fill(); }
      const cut = r() * N; g.fillStyle = 'rgba(40,40,40,.8)'; g.fillRect(x * w, cut, w, 2 * k);
    }
    g.fillStyle = 'rgba(40,40,40,.85)'; for (let x = 0; x <= cols; x++) g.fillRect(x * w - k, 0, 3 * k, N);
  });
}
function shingles() {
  const r = rng(23);
  return channel((g) => {
    const rows = 8, h = N / rows, w = N / 8;
    for (let y = 0; y < rows; y++) for (let x = -1; x < 9; x++) {
      const ox = (y % 2) * w / 2, v = 160 + Math.floor(r() * 70);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath(); g.moveTo(x * w + ox + 1, y * h); g.lineTo(x * w + ox + w - 1, y * h); g.lineTo(x * w + ox + w - 1, y * h + h * 0.7);
      g.quadraticCurveTo(x * w + ox + w / 2, y * h + h + 2, x * w + ox + 1, y * h + h * 0.7); g.closePath(); g.fill();
      g.fillStyle = 'rgba(50,50,50,.55)'; g.fillRect(x * w + ox, y * h + h - 3 * K(), w, 3 * K());
    }
    speckle(g, r, 900, 0.12);
  });
}
function noise() {
  const r = rng(31);
  return channel((g) => {
    const k = K();
    for (let i = 0; i < 240; i++) {
      const v = Math.floor(110 + r() * 145), x = r() * N, y = r() * N, rad = (8 + r() * 34) * k;
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.fillStyle = `rgba(${v},${v},${v},.42)`; g.beginPath(); g.arc(x + ox, y + oy, rad, 0, Math.PI * 2); g.fill(); }
    }
    for (let i = 0; i < 2600 * k * k; i++) { const v = r() < 0.5 ? 90 : 245; g.fillStyle = `rgba(${v},${v},${v},.35)`; g.fillRect(r() * N, r() * N, 1.2 * k, (3 + r() * 4) * k); }
  });
}
function buildDetail(res) {
  N = res;
  const R = bricks(), G = planks(), B = shingles(), A = noise();
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { data[i * 4] = R[i * 4]; data[i * 4 + 1] = G[i * 4]; data[i * 4 + 2] = B[i * 4]; data[i * 4 + 3] = A[i * 4]; }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = res >= 512 ? 8 : 4;
  t.needsUpdate = true;
  return t;
}
// Terrain set: R = cobblestone road · G = mountain rock strata · B = sand ripples · A = volcanic basalt cracks
function cobble() {
  const r = rng(51);
  return channel((g) => {
    const k = K(), cells = 9;
    g.fillStyle = '#3a3a3a'; g.fillRect(0, 0, N, N);            // dark mortar between the stones
    for (let y = 0; y < cells; y++) for (let x = 0; x < cells + 1; x++) {
      const cx = (x + (y % 2) * 0.5 + (r() - 0.5) * 0.3) * N / cells, cy = (y + 0.5 + (r() - 0.5) * 0.3) * N / cells, v = 150 + Math.floor(r() * 90), rad = N / cells * (0.38 + r() * 0.08);
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(cx + ox, cy + oy, rad, rad * 0.85, r() * 3, 0, 7); g.fill(); }
    }
    speckle(g, r, 900, 0.15); void k;
  });
}
function strata() {
  const r = rng(61);
  return channel((g) => {
    let y = 0;
    while (y < N) { const h = (4 + r() * 18) * K(), v = 110 + Math.floor(r() * 120); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, N, h); g.fillStyle = 'rgba(40,40,40,.6)'; g.fillRect(0, y + h - K(), N, K() * 1.5); y += h; }
    for (let i = 0; i < 60; i++) { const x = r() * N, yy = r() * N; g.strokeStyle = 'rgba(30,30,30,.45)'; g.lineWidth = K(); g.beginPath(); g.moveTo(x, yy); g.lineTo(x + (r() - 0.5) * 20 * K(), yy + 30 * K() * r()); g.stroke(); }
    speckle(g, r, 1200, 0.2);
  });
}
function ripples() {
  const r = rng(71);
  return channel((g) => {
    for (let y = 0; y < N; y += 2) { const v = 170 + Math.sin(y / N * Math.PI * 2 * 14) * 45; g.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; g.fillRect(0, y, N, 2); }
    speckle(g, r, 2600, 0.25, 1.5);
  });
}
function basalt() {
  const r = rng(81);
  return channel((g) => {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, N, N);
    const pts = Array.from({ length: 26 }, () => [r() * N, r() * N]);
    g.strokeStyle = 'rgba(25,25,25,.9)'; g.lineWidth = 2.5 * K();
    for (const [x, y] of pts) { let a = r() * 6.28; for (let s = 0; s < 6; s++) { g.beginPath(); g.moveTo(x, y); const L = (20 + r() * 40) * K(); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); a += 1.05 + (r() - 0.5) * 0.4; } }
    speckle(g, r, 1500, 0.25);
  });
}
let terrainTex = null;
function buildTerrainDetail(res) {
  const n0 = N; N = res;
  const R = cobble(), G = strata(), B = ripples(), A = basalt();
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { data[i * 4] = R[i * 4]; data[i * 4 + 1] = G[i * 4]; data[i * 4 + 2] = B[i * 4]; data[i * 4 + 3] = A[i * 4]; }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  N = n0;
  return t;
}
export function getDetailTexture() { if (!detailTex) { detailTex = buildDetail(N); U.detailMap.value = detailTex; } return detailTex; }
// Graphics tiers change the texture resolution (128 → 1024 px tiles).
export function setDetailResolution(res) {
  if (detailTex && N === res) return;
  const old = detailTex, oldT = terrainTex;
  detailTex = buildDetail(res);
  U.detailMap.value = detailTex;
  terrainTex = buildTerrainDetail(res); U.terrainMap.value = terrainTex;
  old?.dispose(); oldT?.dispose();
}
function ensureTerrainTex() { if (!terrainTex) { terrainTex = buildTerrainDetail(N); U.terrainMap.value = terrainTex; } }

// ------------------------------------------------------------------------------------------------
// Shared uniforms — the art style and graphics tier write these, every patched material reads them.
// ------------------------------------------------------------------------------------------------
export const U = {
  detailMap: { value: null }, terrainMap: { value: null },
  uSat: { value: 1 }, uContrast: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) },
  uRim: { value: new THREE.Color(0xbfd8ff).multiplyScalar(0.55) },
  uDetail: { value: 0.85 }, uBrush: { value: 0 }, uBump: { value: 0 }, uGlow: { value: 0 },
  uSway: { value: 0 }, uTime: { value: 0 },
};

const VERT_DECL = 'varying vec3 vWPos;\nvarying vec3 vWNrm;\n';
const VERT_BODY = `#include <project_vertex>
  #ifdef USE_INSTANCING
  vWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vWNrm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
  #else
  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWNrm = normalize(mat3(modelMatrix) * objectNormal);
  #endif`;
const FRAG_COMMON = `uniform sampler2D detailMap;
uniform sampler2D terrainMap;
uniform float uTime;
uniform float uSat, uContrast, uDetail, uBrush, uBump, uGlow;
uniform vec3 uTint, uRim;
varying vec3 vWPos;
varying vec3 vWNrm;
vec4 triDetail(float s) {
  vec3 w = pow(abs(normalize(vWNrm)), vec3(4.0)); w /= (w.x + w.y + w.z);
  return texture2D(detailMap, vWPos.zy * s) * w.x + texture2D(detailMap, vWPos.xz * s) * w.y + texture2D(detailMap, vec2(vWPos.x, vWPos.y) * s) * w.z;
}
vec4 triT(float s) {
  vec3 w = pow(abs(normalize(vWNrm)), vec3(4.0)); w /= (w.x + w.y + w.z);
  return texture2D(terrainMap, vWPos.zy * s) * w.x + texture2D(terrainMap, vWPos.xz * s) * w.y + texture2D(terrainMap, vec2(vWPos.x, vWPos.y) * s) * w.z;
}
vec3 gBumpN(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir) {
  vec3 vSigmaX = normalize(dFdx(surf_pos)), vSigmaY = normalize(dFdy(surf_pos));
  vec3 R1 = cross(vSigmaY, surf_norm), R2 = cross(surf_norm, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDir;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}
`;
const GRADE = `#include <opaque_fragment>
  {
    vec3 gc = gl_FragColor.rgb; float gl0 = dot(gc, vec3(0.2126, 0.7152, 0.0722));
    gc = mix(vec3(gl0), gc, uSat); gc = (gc - 0.18) * uContrast + 0.18;
    gl_FragColor.rgb = max(gc, 0.0) * uTint;
  }`;
const BUMP = `#include <normal_fragment_begin>
  if (uBump > 0.0) normal = gBumpN(-vViewPosition, normal, vec2(dFdx(gDetail), dFdy(gDetail)) * uBump, faceDirection);`;
const GLOW = `#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * uGlow * gSat;`;
const PAINT = `
    if (uBrush > 0.0) {
      float st = texture2D(detailMap, vec2(vWPos.x * 0.35 + vWPos.y * 0.2, vWPos.z * 0.05 + vWPos.y * 0.04)).a;
      float st2 = texture2D(detailMap, vec2(vWPos.z * 0.33 - vWPos.y * 0.15, vWPos.x * 0.06)).a;
      float stroke = (st + st2) * 0.5;
      diffuseColor.rgb *= mix(1.0, 0.72 + stroke * 0.5, uBrush);
      diffuseColor.rgb = mix(diffuseColor.rgb, floor(diffuseColor.rgb * 6.0 + stroke * 0.8) / 6.0, uBrush * 0.45);
    }`;

function addUniforms(sh) { Object.assign(sh.uniforms, U); }

// Buildings / props: pattern chosen from each surface's own colour and slope.
export function patchStructureMaterial(mat) {
  mat.onBeforeCompile = (sh) => {
    getDetailTexture(); addUniforms(sh);
    sh.vertexShader = VERT_DECL + sh.vertexShader.replace('#include <project_vertex>', VERT_BODY);
    sh.fragmentShader = FRAG_COMMON + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float gDetail = 1.0, gSat = 0.0;
  {
    vec3 c = pow(max(vColor, vec3(0.0)), vec3(0.4545)); // judge colours in sRGB, as authored
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
    float sat = (mx - mn) / (mx + 1e-3); gSat = sat;
    float up = abs(normalize(vWNrm).y);
    vec4 d = triDetail(0.26);
    float wood = step(c.b + 0.04, c.g) * step(c.g, c.r) * step(0.28, sat) * step(mx, 0.72);
    float roof = (1.0 - wood) * step(0.3, sat) * step(0.22, up) * step(up, 0.97);
    float stone = (1.0 - wood) * (1.0 - roof) * (1.0 - step(0.3, sat));
    float plain = clamp(1.0 - wood - roof - stone, 0.0, 1.0);
    gDetail = d.r * stone + d.g * wood + d.b * roof + d.a * plain;
    diffuseColor.rgb *= mix(1.0, 0.55 + gDetail * 0.62, uDetail);
  }${PAINT}`).replace('#include <normal_fragment_begin>', BUMP).replace('#include <emissivemap_fragment>', GLOW).replace('#include <opaque_fragment>', GRADE);
  };
  mat.customProgramCacheKey = () => 'structDetail' + mat.type;
  mat.userData.patched = true;
  return mat;
}

// Terrain: two scales of soft noise break up the flat green.
export function patchTerrainMaterial(mat) {
  mat.onBeforeCompile = (sh) => {
    getDetailTexture(); ensureTerrainTex(); addUniforms(sh);
    sh.vertexShader = VERT_DECL + sh.vertexShader.replace('#include <project_vertex>', VERT_BODY);
    sh.fragmentShader = FRAG_COMMON + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float gDetail = 1.0, gSat = 0.15;
  {
    float a = texture2D(detailMap, vWPos.xz * 0.11).a, b = texture2D(detailMap, vWPos.xz * 0.023 + 0.37).a;
    float slope = 1.0 - abs(normalize(vWNrm).y);
    float na = (a - 0.78) * 2.4, nb = (b - 0.78) * 2.4;
    gDetail = a;
    diffuseColor.rgb *= clamp(1.0 + na * 0.32 + nb * 0.22, 0.6, 1.3);
    // material patterns picked from the ground colour: cobblestone roads, rock strata, sand ripples, basalt
    vec3 c = pow(max(vColor, vec3(0.0)), vec3(0.4545));
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), sat = (mx - mn) / (mx + 1e-3);
    float warm = step(c.b + 0.05, c.g) * step(c.g, c.r + 0.01);
    float road = warm * smoothstep(0.24, 0.3, sat) * (1.0 - smoothstep(0.5, 0.56, sat)) * smoothstep(0.52, 0.6, mx) * (1.0 - smoothstep(0.8, 0.86, mx));
    float sand = warm * smoothstep(0.82, 0.86, mx) * (1.0 - smoothstep(0.45, 0.55, sat));
    float rock = smoothstep(0.3, 0.55, slope) * (1.0 - road);
    float bas = (1.0 - smoothstep(0.24, 0.34, mx)) * (1.0 - rock);
    vec4 t2 = triT(0.14);
    float tex = mix(1.0, 0.45 + t2.r * 0.75, road);
    tex *= mix(1.0, 0.5 + t2.g * 0.7, rock);
    tex *= mix(1.0, 0.75 + t2.b * 0.35, sand);
    tex *= mix(1.0, 0.45 + t2.a * 0.75, bas);
    diffuseColor.rgb *= tex;
    gDetail = mix(gDetail, t2.r, road); gDetail = mix(gDetail, t2.g, rock); gDetail = mix(gDetail, t2.a, bas);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.86, 0.8), smoothstep(0.25, 0.55, slope));
  }${PAINT}`).replace('#include <normal_fragment_begin>', BUMP).replace('#include <emissivemap_fragment>', GLOW.replace('gSat', 'gSat * 0.3')).replace('#include <opaque_fragment>', GRADE);
  };
  mat.customProgramCacheKey = () => 'terrainDetail2' + mat.type;
  mat.userData.patched = true;
  return mat;
}

// Characters / monsters: anime rim light — a bright edge where the surface turns away from the camera.
export function patchRimMaterial(mat) {
  mat.onBeforeCompile = (sh) => {
    getDetailTexture(); addUniforms(sh);
    sh.fragmentShader = 'uniform vec3 uRim, uTint;\nuniform float uSat, uContrast;\n' + sh.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  {
    // armour plates, blades and gold trim gleam: steel-grey and gold vertex colours become metallic
    vec3 c0 = pow(max(vColor, vec3(0.0)), vec3(0.4545));
    float mx = max(c0.r, max(c0.g, c0.b)), mn = min(c0.r, min(c0.g, c0.b)), sat = (mx - mn) / (mx + 1e-3);
    float steel = (1.0 - smoothstep(0.08, 0.2, sat)) * smoothstep(0.38, 0.6, mx) * (1.0 - smoothstep(0.86, 0.95, mx));
    float gold = smoothstep(0.42, 0.6, sat) * step(c0.b * 1.5, c0.g) * step(c0.g, c0.r) * smoothstep(0.6, 0.8, mx);
    float mtl = max(steel * 0.85, gold * 0.9);
    metalnessFactor = mix(metalnessFactor, 1.0, mtl); roughnessFactor = mix(roughnessFactor, 0.22, mtl);
  }`).replace('#include <opaque_fragment>', `#include <opaque_fragment>
  {
    float ndv = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
    gl_FragColor.rgb += uRim * smoothstep(0.62, 0.92, 1.0 - ndv);
    #if defined( TOON ) && defined( USE_COLOR ) && NUM_DIR_LIGHTS > 0
    {
      // cel-shaded metal: armour and blades get a crisp anime specular streak and a sky sheen
      vec3 c0 = pow(max(vColor, vec3(0.0)), vec3(0.4545));
      float mx = max(c0.r, max(c0.g, c0.b)), mn = min(c0.r, min(c0.g, c0.b)), sat = (mx - mn) / (mx + 1e-3);
      float steel = (1.0 - smoothstep(0.08, 0.2, sat)) * smoothstep(0.38, 0.6, mx) * (1.0 - smoothstep(0.86, 0.95, mx));
      float gold = smoothstep(0.42, 0.6, sat) * step(c0.b * 1.5, c0.g) * step(c0.g, c0.r) * smoothstep(0.6, 0.8, mx);
      float mtl = max(steel, gold);
      vec3 hv = normalize(directionalLights[0].direction + normalize(vViewPosition));
      float sp = smoothstep(0.86, 0.9, pow(max(dot(normalize(normal), hv), 0.0), 24.0));
      gl_FragColor.rgb += mtl * (directionalLights[0].color * sp * 0.55 + uRim * 0.6 * (1.0 - ndv));
    }
    #endif
  }
  ${GRADE.replace('#include <opaque_fragment>', '')}`);
  };
  mat.customProgramCacheKey = () => 'rimChar3' + mat.type;
  mat.userData.patched = true;
  return mat;
}

// Any other lit material (props, trees, grass, water…): colour grading, optional foliage sway.
export function patchGradeMaterial(mat, sway = false) {
  if (mat.userData.patched || mat.isShaderMaterial || mat.isMeshBasicMaterial) return mat;
  mat.onBeforeCompile = (sh) => {
    addUniforms(sh);
    if (sway) {
      sh.vertexShader = 'uniform float uSway, uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  { vec4 ip = instanceMatrix[3]; float h = max(position.y, 0.0);
    transformed.x += sin(uTime * 1.7 + ip.x * 0.31 + ip.z * 0.17) * 0.1 * h * uSway;
    transformed.z += cos(uTime * 1.3 + ip.z * 0.29) * 0.07 * h * uSway; }
  #endif`);
    }
    sh.fragmentShader = 'uniform vec3 uTint;\nuniform float uSat, uContrast;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', GRADE);
  };
  mat.customProgramCacheKey = () => 'grade' + (sway ? 'Sway' : '') + mat.type;
  mat.userData.patched = true;
  mat.needsUpdate = true;
  return mat;
}

// Water: animated ripple normals (two wave trains + noise) so lakes, rivers and oceans shimmer.
export function patchWaterMaterial(mat) {
  mat.onBeforeCompile = (sh) => {
    getDetailTexture(); addUniforms(sh);
    sh.vertexShader = VERT_DECL + sh.vertexShader.replace('#include <project_vertex>', VERT_BODY);
    sh.fragmentShader = FRAG_COMMON + sh.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
  {
    vec2 p = vWPos.xz; float t = uTime;
    float nx = sin(p.x * 0.32 + t * 1.3) * 0.10 + sin((p.x + p.y) * 0.71 - t * 1.9) * 0.05 + (texture2D(detailMap, p * 0.021 + vec2(t * 0.013, t * 0.007)).a - 0.78) * 0.5;
    float nz = cos(p.y * 0.29 + t * 1.1) * 0.10 + cos((p.x - p.y) * 0.63 + t * 1.6) * 0.05 + (texture2D(detailMap, p * 0.017 - vec2(t * 0.011, 0.0)).a - 0.78) * 0.5;
    normal = normalize((viewMatrix * vec4(normalize(vec3(nx, 1.0, nz)), 0.0)).xyz);
  }`).replace('#include <opaque_fragment>', GRADE);
  };
  mat.customProgramCacheKey = () => 'waterRipple';
  mat.userData.patched = true; mat.needsUpdate = true;
  return mat;
}

// ------------------------------------------------------------------------------------------------
// Material families. Cel styles use toon shading; realistic styles use PBR (roughness/metalness).
// ------------------------------------------------------------------------------------------------
const FAM = {};
export function getMaterialFamily(kind) {
  if (FAM[kind]) return FAM[kind];
  const g = getToonGradient();
  if (kind === 'toon') FAM.toon = {
    char: patchRimMaterial(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: g })),
    struct: patchStructureMaterial(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: g })),
    terrain: patchTerrainMaterial(new THREE.MeshLambertMaterial({ vertexColors: true })),
  };
  else FAM.pbr = {
    char: patchRimMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.18 })),
    struct: patchStructureMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.04 })),
    terrain: patchTerrainMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })),
  };
  return FAM[kind];
}
