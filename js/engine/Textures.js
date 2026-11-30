import * as THREE from 'three';

// Procedural surface detail, drawn once on a canvas (no image files).
// One RGBA tile packs four grey-scale patterns so a single texture lookup serves every material:
//   R = stone bricks · G = wood planks · B = roof shingles · A = soft grass / dirt noise
// The shaders below project it "triplanar" (from world position), so no UV maps are needed.
const N = 256;
let detailTex = null;

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function channel(draw) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'); g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, N, N);
  draw(g);
  return g.getImageData(0, 0, N, N).data;
}
function speckle(g, r, n, a, size = 2) {
  for (let i = 0; i < n; i++) { const v = Math.floor(r() * 255); g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(r() * N, r() * N, size, size); }
}

function bricks() {
  const r = rng(7);
  return channel((g) => {
    const rows = 8, h = N / rows, w = N / 4;
    for (let y = 0; y < rows; y++) for (let x = -1; x < 5; x++) {
      const ox = (y % 2) * w / 2, v = 170 + Math.floor(r() * 60);
      g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x * w + ox + 2, y * h + 2, w - 4, h - 4);
    }
    g.strokeStyle = 'rgba(70,70,70,.9)'; g.lineWidth = 3;
    for (let y = 0; y <= rows; y++) { g.beginPath(); g.moveTo(0, y * h); g.lineTo(N, y * h); g.stroke(); }
    for (let y = 0; y < rows; y++) for (let x = 0; x <= 4; x++) { const xx = x * w + (y % 2) * w / 2; g.beginPath(); g.moveTo(xx, y * h); g.lineTo(xx, y * h + h); g.stroke(); }
    speckle(g, r, 1600, 0.18);
  });
}
function planks() {
  const r = rng(11);
  return channel((g) => {
    const cols = 5, w = N / cols;
    for (let x = 0; x < cols; x++) {
      const v = 165 + Math.floor(r() * 55); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x * w, 0, w, N);
      for (let k = 0; k < 9; k++) { const gx = x * w + 3 + r() * (w - 6); g.strokeStyle = `rgba(80,80,80,${0.15 + r() * 0.25})`; g.lineWidth = 1 + r() * 1.5; g.beginPath(); g.moveTo(gx, 0); g.bezierCurveTo(gx + r() * 6 - 3, N * 0.3, gx + r() * 6 - 3, N * 0.7, gx, N); g.stroke(); }
      if (r() < 0.6) { g.fillStyle = 'rgba(60,60,60,.5)'; g.beginPath(); g.ellipse(x * w + w / 2, r() * N, 4, 7, 0, 0, Math.PI * 2); g.fill(); }
      const cut = r() * N; g.fillStyle = 'rgba(40,40,40,.8)'; g.fillRect(x * w, cut, w, 2);
    }
    g.fillStyle = 'rgba(40,40,40,.85)'; for (let x = 0; x <= cols; x++) g.fillRect(x * w - 1, 0, 3, N);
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
      g.fillStyle = 'rgba(50,50,50,.55)'; g.fillRect(x * w + ox, y * h + h - 3, w, 3);
    }
    speckle(g, r, 900, 0.12);
  });
}
function noise() {
  const r = rng(31);
  return channel((g) => {
    for (let i = 0; i < 240; i++) {
      const v = Math.floor(110 + r() * 145), x = r() * N, y = r() * N, rad = 8 + r() * 34;
      // draw wrapped copies so the tile repeats without seams
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.fillStyle = `rgba(${v},${v},${v},.42)`; g.beginPath(); g.arc(x + ox, y + oy, rad, 0, Math.PI * 2); g.fill(); }
    }
    for (let i = 0; i < 2600; i++) { const v = r() < 0.5 ? 90 : 245; g.fillStyle = `rgba(${v},${v},${v},.35)`; const x = r() * N, y = r() * N; g.fillRect(x, y, 1.2, 3 + r() * 4); }
  });
}

export function getDetailTexture() {
  if (detailTex) return detailTex;
  const R = bricks(), G = planks(), B = shingles(), A = noise();
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { data[i * 4] = R[i * 4]; data[i * 4 + 1] = G[i * 4]; data[i * 4 + 2] = B[i * 4]; data[i * 4 + 3] = A[i * 4]; }
  detailTex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  detailTex.magFilter = THREE.LinearFilter; detailTex.minFilter = THREE.LinearMipmapLinearFilter;
  detailTex.generateMipmaps = true; detailTex.anisotropy = 4;
  detailTex.needsUpdate = true;
  return detailTex;
}

// World-space position/normal varyings shared by the patches below.
const VERT_DECL = 'varying vec3 vWPos;\nvarying vec3 vWNrm;\n';
const VERT_BODY = '#include <project_vertex>\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vWNrm = normalize(mat3(modelMatrix) * objectNormal);';
const FRAG_DECL = `uniform sampler2D detailMap;
varying vec3 vWPos;
varying vec3 vWNrm;
vec4 triDetail(float s) {
  vec3 w = pow(abs(normalize(vWNrm)), vec3(4.0)); w /= (w.x + w.y + w.z);
  return texture2D(detailMap, vWPos.zy * s) * w.x + texture2D(detailMap, vWPos.xz * s) * w.y + texture2D(detailMap, vec2(vWPos.x, vWPos.y) * s) * w.z;
}
`;

// Buildings / props: pick a pattern from each surface's own colour and slope.
export function patchStructureMaterial(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.detailMap = { value: getDetailTexture() };
    sh.vertexShader = VERT_DECL + sh.vertexShader.replace('#include <project_vertex>', VERT_BODY);
    sh.fragmentShader = FRAG_DECL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  {
    vec3 c = pow(max(vColor, vec3(0.0)), vec3(0.4545)); // judge colours in sRGB, as authored
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
    float sat = (mx - mn) / (mx + 1e-3);
    float up = abs(normalize(vWNrm).y);
    vec4 d = triDetail(0.26);
    float wood = step(c.b + 0.04, c.g) * step(c.g, c.r) * step(0.28, sat) * step(mx, 0.72);
    float roof = (1.0 - wood) * step(0.3, sat) * step(0.22, up) * step(up, 0.97);
    float stone = (1.0 - wood) * (1.0 - roof) * (1.0 - step(0.3, sat));
    float plain = clamp(1.0 - wood - roof - stone, 0.0, 1.0);
    float detail = d.r * stone + d.g * wood + d.b * roof + d.a * plain;
    diffuseColor.rgb *= mix(1.0, 0.55 + detail * 0.62, 0.85);
  }`);
  };
  mat.customProgramCacheKey = () => 'structDetail';
  return mat;
}

// Terrain: two scales of soft noise break up the flat green.
export function patchTerrainMaterial(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.detailMap = { value: getDetailTexture() };
    sh.vertexShader = VERT_DECL + sh.vertexShader.replace('#include <project_vertex>', VERT_BODY);
    sh.fragmentShader = FRAG_DECL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  {
    float a = texture2D(detailMap, vWPos.xz * 0.11).a, b = texture2D(detailMap, vWPos.xz * 0.023 + 0.37).a;
    float slope = 1.0 - abs(normalize(vWNrm).y);
    float na = (a - 0.78) * 2.4, nb = (b - 0.78) * 2.4;
    diffuseColor.rgb *= clamp(1.0 + na * 0.32 + nb * 0.22, 0.6, 1.3);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.86, 0.8), smoothstep(0.25, 0.55, slope));
  }`);
  };
  mat.customProgramCacheKey = () => 'terrainDetail';
  return mat;
}

// Characters / monsters: anime rim light — a bright edge where the surface turns away from the camera.
export function patchRimMaterial(mat, color = 0xbfd8ff, strength = 0.55) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.rimColor = { value: new THREE.Color(color).multiplyScalar(strength) };
    sh.fragmentShader = 'uniform vec3 rimColor;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
  {
    float ndv = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
    float rim = smoothstep(0.62, 0.92, 1.0 - ndv);
    gl_FragColor.rgb += rimColor * rim;
  }`);
  };
  mat.customProgramCacheKey = () => 'rimToon';
  return mat;
}
