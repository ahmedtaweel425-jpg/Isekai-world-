import * as THREE from 'three';
import { getToonGradient, QUALITY, BOOT_TIER } from '../engine/Renderer.js';
import { getMaterialFamily } from '../engine/Textures.js';
import { ELEMENTS } from '../skills/Elements.js';
import { RACES } from './CharacterData.js';
import { clamp, damp, lerp, mulberry32, hashString, TAU } from '../core/utils.js';

// ------------------------------------------------------------------------------------------------
// Shared materials. Every rigid part is authored as a primitive, then baked per joint into one
// vertex-coloured mesh so a fully-dressed character costs ~20 draw calls instead of ~150.
// ------------------------------------------------------------------------------------------------
export const SHARED = {};
export const BUILD_HOOK = { fn: null, extra: null, post: null };   // extra: look fields merged in; post(rig, a): add parts before baking
function shared() {
  if (SHARED.toon) return SHARED;
  // The active art style may later swap these for its PBR family (see ArtStyle.js).
  const fam = getMaterialFamily(SHARED.family || 'toon');
  SHARED.toon = fam.char; SHARED.struct = fam.struct;
  SHARED.glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  SHARED.outline = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { thickness: { value: 0.016 }, color: { value: new THREE.Color(0x120a1a) } }]),
    side: THREE.BackSide, fog: true,
    vertexShader: `#include <common>
      #include <fog_pars_vertex>
      uniform float thickness;
      void main(){ vec3 p = position + normal * thickness; vec4 mvPosition = modelViewMatrix * vec4(p,1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      uniform vec3 color;
      void main(){ gl_FragColor = vec4(color,1.0);
        #include <fog_fragment>
      }`,
  });
  return SHARED;
}

// Mesh density follows the graphics tier chosen at load (Mortal Sight → God-Tier Omniscience).
const MD = QUALITY[BOOT_TIER].meshDetail;
const UNIT = {
  sphere: new THREE.SphereGeometry(1, [10, 14, 20, 28][MD], [7, 10, 14, 18][MD]),
  sphereLo: new THREE.SphereGeometry(1, [6, 8, 10, 14][MD], [5, 6, 8, 10][MD]),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, [8, 10, 14, 18][MD]),
  cone: new THREE.ConeGeometry(1, 1, [6, 8, 12, 16][MD]),
  cone4: new THREE.ConeGeometry(1, 1, 4),
  oct: new THREE.OctahedronGeometry(1, 0),
  torus: new THREE.TorusGeometry(1, 0.1, 6, 24),
  // triangular prism (base 1 wide at y=0, apex at y=1, 1 deep): fills the gable under pitched roofs
  tri: (() => { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); g.deleteAttribute('uv'); return g; })(),
};
// Expansion 8.1 · soft primitives for characters & monsters (buildings and blades keep crisp shapes):
// dense spheres, rounded boxes, bevelled cylinders, tapered limbs and a sculpted torso.
function roundedBox(r, seg) {
  const g = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg), p = g.attributes.position, nrm = g.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3(), h = 0.5 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); c.set(clamp(v.x, -h, h), clamp(v.y, -h, h), clamp(v.z, -h, h));
    const d = v.sub(c); if (d.lengthSq() < 1e-12) continue;
    d.setLength(r); nrm.setXYZ(i, d.x / r, d.y / r, d.z / r); p.setXYZ(i, c.x + d.x, c.y + d.y, c.z + d.z);
  }
  return g;
}
const lathe = (pts, segs) => { const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs); g.computeVertexNormals(); return g; };
const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const LS = [12, 16, 20, 26][MD];
const SOFT = {
  ...UNIT,
  sphere: new THREE.SphereGeometry(1, [16, 20, 26, 32][MD], [12, 14, 18, 22][MD]),
  sphereLo: new THREE.SphereGeometry(1, [10, 12, 14, 16][MD], [8, 9, 10, 12][MD]),
  box: roundedBox(0.2, [3, 4, 5, 6][MD]),
  cyl: lathe([[0, -0.5], ...arc(0.84, -0.34, 0.16, -Math.PI / 2, 0, 3), ...arc(0.84, 0.34, 0.16, 0, Math.PI / 2, 3), [0, 0.5]], LS),
  cone: new THREE.ConeGeometry(1, 1, [12, 14, 16, 20][MD]),
  // tapered limb: wide at the top joint, narrower at the bottom, rounded ends
  limb: lathe([[0, -0.5], [0.42, -0.49], [0.66, -0.45], [0.8, -0.36], [0.86, -0.2], [0.92, 0.05], [0.98, 0.28], [0.94, 0.4], [0.72, 0.48], [0, 0.5]], LS),
  // torso: hips → narrow waist → chest → rounded shoulders
  torso: lathe([[0, -0.5], [0.6, -0.49], [0.86, -0.4], [0.88, -0.22], [0.78, -0.04], [0.86, 0.16], [0.98, 0.32], [0.95, 0.42], [0.68, 0.49], [0, 0.5]], LS),
};
const PLACEHOLDER = new THREE.MeshBasicMaterial();
const _c = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);

function part(parent, geo, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, opts = {}) {
  const m = new THREE.Mesh(geo, PLACEHOLDER);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  if (opts.rx || opts.ry || opts.rz) m.rotation.set(opts.rx || 0, opts.ry || 0, opts.rz || 0);
  m.userData.c = new THREE.Color(color);
  if (opts.glow) { m.userData.glow = true; if (opts.boost) m.userData.c.multiplyScalar(opts.boost); }
  parent.add(m);
  return m;
}
// Oriented part: a primitive authored along +Y whose base sits at `from`, pointing along `dir`.
function spike(parent, geo, color, from, dir, len, rad, opts = {}) {
  const d = dir.clone().normalize();
  const m = part(parent, geo, color, 0, 0, 0, rad, len, opts.flat ? rad * opts.flat : rad, opts);
  m.quaternion.setFromUnitVectors(_up, d);
  m.position.copy(from).addScaledVector(d, len / 2);
  return m;
}
function joint(rig, name, parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.userData.joint = true; g.name = name;
  parent.add(g);
  rig.joints[name] = g;
  return g;
}

// Merge all non-joint descendant meshes of each joint into vertex-coloured meshes.
function bake(root, outline) {
  const S = shared();
  root.updateMatrixWorld(true);
  const joints = [];
  root.traverse((o) => { if (o.userData.joint) joints.push(o); });
  const inv = new THREE.Matrix4(), m4 = new THREE.Matrix4(), nm = new THREE.Matrix3();
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  for (const j of joints) {
    const lists = { toon: [], glow: [] };
    const visit = (o) => {
      for (const c of o.children) {
        if (c.userData.joint || c.userData.noMerge) continue;
        if (c.isMesh && c.material === PLACEHOLDER) lists[c.userData.glow ? 'glow' : 'toon'].push(c);
        visit(c);
      }
    };
    visit(j);
    inv.copy(j.matrixWorld).invert();
    for (const kind of ['toon', 'glow']) {
      const list = lists[kind];
      if (!list.length) continue;
      let total = 0;
      const geos = list.map((mesh) => { const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry; total += g.attributes.position.count; return g; });
      const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
      let off = 0;
      list.forEach((mesh, idx) => {
        const g = geos[idx];
        m4.multiplyMatrices(inv, mesh.matrixWorld);
        nm.getNormalMatrix(m4);
        const flip = m4.determinant() < 0;
        const P = g.attributes.position, N = g.attributes.normal, cnt = P.count;
        const c = mesh.userData.c;
        for (let i = 0; i < cnt; i++) {
          // swap vertex order of each triangle when mirrored so faces keep pointing outward
          let src = i;
          if (flip) { const tri = i - (i % 3); const k = i % 3; src = tri + (k === 1 ? 2 : k === 2 ? 1 : 0); }
          v.fromBufferAttribute(P, src).applyMatrix4(m4);
          n.fromBufferAttribute(N, src).applyMatrix3(nm).normalize();
          const o3 = (off + i) * 3;
          pos[o3] = v.x; pos[o3 + 1] = v.y; pos[o3 + 2] = v.z;
          nor[o3] = n.x; nor[o3 + 1] = n.y; nor[o3 + 2] = n.z;
          col[o3] = c.r; col[o3 + 1] = c.g; col[o3 + 2] = c.b;
        }
        off += cnt;
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, kind === 'toon' ? S.toon : S.glow);
      mesh.userData.baked = true;
      if (kind === 'toon') { mesh.castShadow = true; mesh.receiveShadow = false; }
      j.add(mesh);
      if (kind === 'toon' && outline) {
        const ol = new THREE.Mesh(geo, S.outline);
        ol.userData.outline = true; ol.userData.baked = true;
        j.add(ol);
      }
      for (const mm of list) mm.parent.remove(mm);
    }
  }
  // drop empty helper groups
  const empties = [];
  root.traverse((o) => { if (o.type === 'Group' && !o.userData.joint && !o.userData.keep && o.children.length === 0 && o !== root) empties.push(o); });
  for (const e of empties) e.parent?.remove(e);
}

// ------------------------------------------------------------------------------------------------
// Aura shader (elemental flame column)
// ------------------------------------------------------------------------------------------------
const AURA_GEO = new THREE.CylinderGeometry(0.55, 0.85, 2.6, 24, 1, true);
AURA_GEO.translate(0, 1.2, 0);
function auraMaterial(color, color2) {
  return new THREE.ShaderMaterial({
    uniforms: { c1: { value: new THREE.Color(color) }, c2: { value: new THREE.Color(color2) }, time: { value: 0 }, intensity: { value: 0.3 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normalize(normalMatrix*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 c1, c2; uniform float time, intensity; varying vec2 vUv; varying vec3 vN;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec2 uv = vec2(vUv.x*8., vUv.y*2. - time*1.6);
        float f = n(uv) * 0.6 + n(uv*2.3 + 3.1) * 0.4;
        float fade = (1. - vUv.y); fade = fade*fade;
        float flame = smoothstep(0.35 + vUv.y*0.4, 0.9, f + fade*0.5) ;
        vec3 col = mix(c1, c2, f);
        float rim = 1. - abs(vN.z);
        gl_FragColor = vec4(col, flame * fade * intensity * (0.5 + rim));
      }`,
  });
}

// ------------------------------------------------------------------------------------------------
// Hair
// ------------------------------------------------------------------------------------------------
function buildHair(head, style, color, rng) {
  const r = 0.2, cy = 0.2;
  const hc = new THREE.Vector3(0, cy, 0);
  if (style === 'bald') return;
  const cap = () => {
    part(head, new THREE.SphereGeometry(r * 1.1, 16, 10, 0, TAU, 0, Math.PI * 0.36), color, 0, cy + 0.005, -0.01);
    part(head, new THREE.SphereGeometry(r * 1.08, 16, 12, Math.PI, Math.PI, 0, Math.PI * 0.8), color, 0, cy, -0.005);
  };
  const bangs = (n = 5, len = 0.15, blunt = false) => {
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 1.7;
      const x = Math.sin(a) * 0.175, z = Math.cos(a) * 0.165;
      if (blunt) part(head, SOFT.box, color, x, cy + 0.17, z, 0.075, 0.12, 0.05, { ry: a });
      else spike(head, SOFT.cone, color, new THREE.Vector3(x, cy + 0.25, z * 0.9), new THREE.Vector3(Math.sin(a) * 0.3, -1, 0.35), len + (i % 2) * 0.04, 0.055);
    }
  };
  const sideLocks = (len = 0.25, blunt = false) => {
    for (const s of [-1, 1]) {
      if (blunt) part(head, SOFT.box, color, s * 0.17, cy - 0.06, 0.07, 0.05, len, 0.08);
      else part(head, SOFT.sphere, color, s * 0.175, cy - 0.04, 0.05, 0.05, len, 0.075);
    }
  };
  switch (style) {
    case 'spiky': {
      cap(); bangs(5, 0.16);
      const dirs = [[0, 1, -0.2], [0.5, 0.9, -0.3], [-0.5, 0.9, -0.3], [0.2, 0.6, -0.9], [-0.2, 0.6, -0.9], [0.8, 0.4, -0.6], [-0.8, 0.4, -0.6], [0, 0.2, -1], [0.4, 1, 0.3], [-0.4, 1, 0.3]];
      for (const d of dirs) spike(head, SOFT.cone, color, hc.clone().add(new THREE.Vector3(d[0], d[1], d[2]).normalize().multiplyScalar(0.15)), new THREE.Vector3(...d), 0.24 + rng() * 0.08, 0.075);
      break;
    }
    case 'wild': {
      cap(); bangs(6, 0.18);
      for (let i = 0; i < 16; i++) {
        const a = rng() * TAU, e = rng() * 1.1 - 0.15;
        const d = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e) + 0.25, -Math.abs(Math.sin(a)) * Math.cos(e) - 0.2);
        spike(head, SOFT.cone, color, hc.clone().addScaledVector(d.clone().normalize(), 0.14), d, 0.3 + rng() * 0.15, 0.085);
      }
      part(head, SOFT.sphere, color, 0, cy - 0.25, -0.13, 0.21, 0.35, 0.12);
      break;
    }
    case 'long': {
      cap(); bangs(5, 0.15); sideLocks(0.28);
      part(head, SOFT.sphere, color, 0, cy - 0.28, -0.12, 0.22, 0.45, 0.1);
      break;
    }
    case 'hime': {
      cap(); bangs(7, 0.12, true); sideLocks(0.22, true);
      part(head, SOFT.box, color, 0, cy - 0.3, -0.13, 0.42, 0.9, 0.08);
      break;
    }
    case 'ponytail': {
      cap(); bangs(5, 0.14);
      return { tail: { pos: [0, cy + 0.22, -0.17], len: 0.62, rad: 0.085, count: 1 } };
    }
    case 'twintails': {
      cap(); bangs(5, 0.14);
      return { tail: { pos: [0.19, cy + 0.12, -0.05], len: 0.75, rad: 0.075, count: 2 } };
    }
    case 'braid': {
      cap(); bangs(5, 0.13);
      return { tail: { pos: [0, cy - 0.05, -0.19], len: 0.7, rad: 0.06, count: 1, braid: true } };
    }
    case 'bob': {
      cap(); bangs(7, 0.11, true);
      part(head, SOFT.sphere, color, 0, cy - 0.04, -0.07, 0.225, 0.2, 0.17);
      for (const s of [-1, 1]) part(head, SOFT.sphere, color, s * 0.16, cy - 0.05, 0.03, 0.075, 0.15, 0.13);
      break;
    }
    case 'mohawk': {
      for (let i = 0; i < 6; i++) {
        const a = -0.4 + i * 0.32;
        spike(head, UNIT.cone4, color, new THREE.Vector3(0, cy + Math.cos(a) * 0.18, Math.sin(-a) * 0.18), new THREE.Vector3(0, Math.cos(a), -Math.sin(a) - 0.3), 0.22, 0.05, { flat: 0.35 });
      }
      break;
    }
    case 'short':
    default:
      cap(); bangs(6, 0.1);
  }
  return null;
}

// ------------------------------------------------------------------------------------------------
// Horns / ears / halo / scars
// ------------------------------------------------------------------------------------------------
function hornChain(parent, color, base, segs, len, rad, bend, out) {
  let cur = new THREE.Group();
  cur.position.copy(base);
  cur.rotation.set(out.x, out.y, out.z);
  parent.add(cur);
  for (let i = 0; i < segs; i++) {
    const r0 = rad * (1 - i / segs), r1 = rad * (1 - (i + 1) / segs) + 0.004;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 7), PLACEHOLDER);
    m.userData.c = new THREE.Color(color);
    m.position.y = len / 2;
    cur.add(m);
    const nx = new THREE.Group();
    nx.position.y = len;
    nx.rotation.set(bend.x, bend.y, bend.z);
    cur.add(nx);
    cur = nx;
  }
}
function buildHorns(head, type) {
  const cy = 0.2;
  switch (type) {
    case 'demon':
      for (const s of [-1, 1]) hornChain(head, 0x1a1018, new THREE.Vector3(s * 0.1, cy + 0.14, 0.05), 6, 0.06, 0.04, { x: -0.32, y: 0, z: s * 0.05 }, { x: 0.2, y: 0, z: -s * 0.55 });
      break;
    case 'ram':
      for (const s of [-1, 1]) hornChain(head, 0x8a7a68, new THREE.Vector3(s * 0.15, cy + 0.12, 0), 10, 0.055, 0.05, { x: -0.55, y: 0, z: -s * 0.12 }, { x: -0.4, y: 0, z: -s * 1.4 });
      break;
    case 'dragon':
      for (const s of [-1, 1]) {
        hornChain(head, 0xe8dcc0, new THREE.Vector3(s * 0.11, cy + 0.12, -0.02), 6, 0.08, 0.04, { x: -0.18, y: 0, z: 0 }, { x: -1.0, y: 0, z: -s * 0.35 });
        hornChain(head, 0xd8ccb0, new THREE.Vector3(s * 0.16, cy + 0.02, -0.02), 4, 0.06, 0.025, { x: -0.15, y: 0, z: 0 }, { x: -1.4, y: 0, z: -s * 0.8 });
      }
      break;
    case 'unicorn':
      spike(head, SOFT.cone, 0xfff0c0, new THREE.Vector3(0, cy + 0.17, 0.12), new THREE.Vector3(0, 1, 0.55), 0.32, 0.035, { glow: true, boost: 1.4 });
      break;
    case 'oni':
      for (const s of [-1, 1]) spike(head, SOFT.cone, 0xd83030, new THREE.Vector3(s * 0.07, cy + 0.17, 0.1), new THREE.Vector3(s * 0.25, 1, 0.2), 0.13, 0.035);
      break;
    default: break;
  }
}
function buildEars(head, type, skin, hairColor) {
  const cy = 0.2;
  for (const s of [-1, 1]) {
    switch (type) {
      case 'elf': spike(head, SOFT.cone, skin, new THREE.Vector3(s * 0.185, cy + 0.0, -0.01), new THREE.Vector3(s, 0.5, -0.25), 0.24, 0.035, { flat: 0.45 }); break;
      case 'pointed': spike(head, SOFT.cone, skin, new THREE.Vector3(s * 0.185, cy + 0.0, -0.01), new THREE.Vector3(s, 0.25, -0.2), 0.12, 0.035, { flat: 0.5 }); break;
      case 'fin':
        for (let i = 0; i < 3; i++) spike(head, UNIT.cone4, 0x88c0b0, new THREE.Vector3(s * 0.18, cy + 0.04 - i * 0.05, -0.02), new THREE.Vector3(s * 0.6, 0.2 - i * 0.2, -1), 0.14 - i * 0.03, 0.035, { flat: 0.3 });
        break;
      case 'beast':
        spike(head, UNIT.cone4, hairColor, new THREE.Vector3(s * 0.11, cy + 0.17, -0.02), new THREE.Vector3(s * 0.35, 1, -0.1), 0.17, 0.075, { flat: 0.45, ry: Math.PI / 4 });
        spike(head, UNIT.cone4, 0xffb0c0, new THREE.Vector3(s * 0.11, cy + 0.18, 0.0), new THREE.Vector3(s * 0.35, 1, -0.1), 0.12, 0.045, { flat: 0.3 });
        break;
      default: part(head, SOFT.sphere, skin, s * 0.2, cy - 0.01, 0, 0.03, 0.055, 0.04);
    }
  }
}

// ------------------------------------------------------------------------------------------------
// Wings / tails
// ------------------------------------------------------------------------------------------------
let membraneGeo = null;
function getMembrane() {
  if (membraneGeo) return membraneGeo;
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(0.35, 0.45); s.lineTo(1.0, 0.62); s.quadraticCurveTo(0.85, 0.25, 0.95, 0.0);
  s.quadraticCurveTo(0.72, 0.05, 0.68, -0.32); s.quadraticCurveTo(0.5, -0.15, 0.38, -0.45); s.quadraticCurveTo(0.22, -0.2, 0.05, -0.3); s.lineTo(0, 0);
  membraneGeo = new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: false });
  return membraneGeo;
}
function buildWings(rig, torso, type, opts) {
  if (type === 'none') return;
  const wings = [];
  for (const s of [1, -1]) {
    const w = joint(rig, s > 0 ? 'wingL' : 'wingR', torso, s * 0.06, 0.4, -0.15);
    w.scale.x = s;
    wings.push(w);
    if (type === 'angel' || type === 'fallen') {
      const base = type === 'angel' ? 0xfafaff : 0x241a30;
      const tip = type === 'angel' ? 0xffe8a0 : 0x8a3aff;
      part(w, SOFT.cyl, base, 0.35, 0.22, -0.05, 0.04, 0.75, 0.04, { rz: -1.15 });
      for (let row = 0; row < 3; row++) {
        const n = 8 - row * 2;
        for (let k = 0; k < n; k++) {
          const f = k / (n - 1 || 1);
          const from = new THREE.Vector3(0.1 + f * 0.62, 0.05 + f * 0.32, -0.06 - row * 0.015);
          const len = (0.42 + f * 0.5) * (1 - row * 0.28);
          const dir = new THREE.Vector3(0.25 + f * 0.9, -1 + f * 0.25, -0.15);
          const col = row === 0 && k > n - 4 ? tip : base;
          spike(w, SOFT.sphereLo, col, from, dir, len, 0.06 - row * 0.008, { flat: 0.25 });
          if (row === 0 && type === 'fallen' && k % 2 === 0) spike(w, UNIT.cone4, tip, from.clone().add(dir.clone().normalize().multiplyScalar(len * 0.95)), dir, 0.08, 0.02, { glow: true, boost: 1.6 });
        }
      }
    } else if (type === 'demon' || type === 'dragon') {
      const sc = type === 'dragon' ? 1.35 : 1.0;
      const bone = type === 'dragon' ? 0x3a2a22 : 0x1a0f14;
      const mem = type === 'dragon' ? (opts.dragonColor || 0x6a2a20) : 0x4a1028;
      const m = new THREE.Mesh(getMembrane(), PLACEHOLDER);
      m.userData.c = new THREE.Color(mem);
      m.scale.set(sc, sc, 1); m.position.set(0.05, 0.05, -0.06);
      w.add(m);
      const pts = [[0.35, 0.45], [1.0, 0.62], [0.95, 0.0], [0.68, -0.32], [0.38, -0.45]];
      spike(w, SOFT.cyl, bone, new THREE.Vector3(0.05, 0.05, -0.05), new THREE.Vector3(0.35, 0.45, 0), 0.57 * sc, 0.025);
      const elbow = new THREE.Vector3(0.05 + 0.35 * sc, 0.05 + 0.45 * sc, -0.05);
      for (let i = 1; i < pts.length; i++) {
        const tip = new THREE.Vector3(0.05 + pts[i][0] * sc, 0.05 + pts[i][1] * sc, -0.05);
        const d = tip.clone().sub(elbow);
        spike(w, SOFT.cyl, bone, elbow, d, d.length(), 0.014);
      }
      spike(w, SOFT.cone, 0xe8e0d0, new THREE.Vector3(0.05 + sc, 0.05 + 0.62 * sc, -0.05), new THREE.Vector3(0.5, 1, 0), 0.12, 0.022);
    } else if (type === 'fairy') {
      const mat = new THREE.MeshBasicMaterial({ color: opts.fairyColor || 0x9af0ff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
      for (const [x, y, sx, sy, rz] of [[0.42, 0.25, 0.42, 0.22, 0.5], [0.3, -0.2, 0.28, 0.14, -0.5]]) {
        const p = new THREE.Mesh(new THREE.CircleGeometry(1, 20), mat);
        p.position.set(x, y, -0.05); p.scale.set(sx, sy, 1); p.rotation.z = rz;
        p.userData.noMerge = true;
        w.add(p);
      }
    }
  }
  rig.wingType = type;
  rig.wings = wings;
}

function buildTail(rig, hips, type, color, hairColor) {
  if (!type) return;
  const segs = type === 'beast' ? 5 : 6;
  let parent = joint(rig, 'tail0', hips, 0, 0.02, -0.13);
  parent.rotation.x = -0.9;
  rig.tail = [parent];
  for (let i = 0; i < segs; i++) {
    const f = i / segs;
    let len = 0.16;
    if (type === 'demon') { part(parent, SOFT.cyl, 0x2a1020, 0, 0, -len / 2, 0.022, len, 0.022, { rx: Math.PI / 2 }); }
    else if (type === 'dragon') {
      len = 0.2;
      const rr = lerp(0.085, 0.025, f);
      part(parent, SOFT.cyl, color, 0, 0, -len / 2, rr, len, rr, { rx: Math.PI / 2 });
      spike(parent, UNIT.cone4, 0xe8dcc0, new THREE.Vector3(0, rr * 0.8, -len / 2), new THREE.Vector3(0, 1, -0.6), 0.07, 0.025, { flat: 0.4 });
    } else if (type === 'beast') {
      len = 0.13;
      const rr = Math.sin((f * 0.85 + 0.15) * Math.PI) * 0.1 + 0.03;
      part(parent, SOFT.sphere, i === segs - 1 ? 0xffffff : hairColor, 0, 0, -len / 2, rr, rr, len * 0.8);
    }
    const nx = joint(rig, 'tail' + (i + 1), parent, 0, 0, -len);
    nx.rotation.x = type === 'beast' ? 0.32 : 0.2;
    rig.tail.push(nx);
    parent = nx;
  }
  if (type === 'demon') spike(parent, UNIT.cone4, 0x2a1020, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1), 0.14, 0.07, { flat: 0.25 });
  if (type === 'dragon') spike(parent, SOFT.cone, color, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1), 0.15, 0.03);
}

// ------------------------------------------------------------------------------------------------
// Armour sets
// ------------------------------------------------------------------------------------------------
function shade(hex, f) { return _c.set(hex).multiplyScalar(f).getHex(); }
function buildArmor(rig, a) {
  const { torso, hips, shoulderL, shoulderR, elbowL, elbowR, legL, legR, kneeL, kneeR, head } = rig.joints;
  const A = a.armorColor, T = a.trimColor, dark = shade(A, 0.45), cloth = a.clothColor;
  const bulk = a.bulk;
  const shoulders = (fn) => { for (const [sh, s] of [[shoulderL, 1], [shoulderR, -1]]) fn(sh, s); };
  const greaves = (col, trim) => { for (const k of [kneeL, kneeR]) { part(k, SOFT.cyl, col, 0, -0.22, 0.01, 0.082, 0.34, 0.085); part(k, SOFT.sphere, trim, 0, 0, 0.05, 0.06, 0.06, 0.05); } };
  const gaunt = (col) => { for (const e of [elbowL, elbowR]) part(e, SOFT.cyl, col, 0, -0.16, 0, 0.062, 0.18, 0.062); };
  const belt = (col, buckle) => { part(hips, SOFT.cyl, col, 0, 0.04, 0, 0.19 * bulk, 0.06, 0.13); part(hips, SOFT.box, buckle, 0, 0.04, 0.13, 0.07, 0.06, 0.02); };
  switch (a.armor) {
    case 'knight':
      part(torso, SOFT.sphere, A, 0, 0.33, 0.02, 0.24 * bulk, 0.26, 0.17);
      part(torso, SOFT.box, T, 0, 0.36, 0.17, 0.035, 0.22, 0.02);
      part(torso, SOFT.box, T, 0, 0.4, 0.165, 0.16, 0.03, 0.02);
      shoulders((sh, s) => { part(sh, SOFT.sphere, A, s * 0.03, 0.02, 0, 0.12, 0.09, 0.12); part(sh, SOFT.sphere, T, s * 0.04, -0.03, 0, 0.125, 0.03, 0.125); });
      for (let i = 0; i < 5; i++) { const ang = (i / 4 - 0.5) * 2.4; part(hips, SOFT.box, i % 2 ? A : dark, Math.sin(ang) * 0.17, -0.09, Math.cos(ang) * 0.12, 0.11, 0.18, 0.03, { ry: ang, rx: 0.12 }); }
      belt(dark, T); greaves(A, T); gaunt(A);
      break;
    case 'samurai':
      part(torso, SOFT.sphere, A, 0, 0.33, 0.01, 0.23 * bulk, 0.25, 0.16);
      for (let i = 0; i < 4; i++) part(torso, SOFT.cyl, i % 2 ? T : dark, 0, 0.18 + i * 0.07, 0.0, 0.215 * bulk, 0.025, 0.165);
      shoulders((sh, s) => { for (let i = 0; i < 3; i++) part(sh, SOFT.box, i % 2 ? T : A, s * 0.08, 0.02 - i * 0.07, 0, 0.05, 0.07, 0.2, { rz: s * 0.35 }); });
      for (let i = 0; i < 7; i++) { const ang = (i / 6 - 0.5) * 3.6; for (let r = 0; r < 2; r++) part(hips, SOFT.box, r ? T : A, Math.sin(ang) * 0.18, -0.06 - r * 0.12, Math.cos(ang) * 0.13, 0.1, 0.12, 0.025, { ry: ang, rx: 0.2 }); }
      belt(T, dark); greaves(dark, T);
      break;
    case 'darklord':
      part(torso, SOFT.sphere, A, 0, 0.33, 0.02, 0.25 * bulk, 0.27, 0.18);
      part(torso, UNIT.oct, T, 0, 0.36, 0.17, 0.05, 0.07, 0.03, { glow: true, boost: 1.5 });
      part(torso, SOFT.cyl, A, 0, 0.56, -0.02, 0.14, 0.12, 0.13);
      for (let i = 0; i < 3; i++) spike(torso, UNIT.cone4, dark, new THREE.Vector3((i - 1) * 0.07, 0.6, -0.08), new THREE.Vector3((i - 1) * 0.3, 1, -0.4), 0.18, 0.03);
      shoulders((sh, s) => {
        part(sh, SOFT.sphere, A, s * 0.03, 0.03, 0, 0.13, 0.1, 0.13);
        for (let i = 0; i < 3; i++) spike(sh, SOFT.cone, dark, new THREE.Vector3(s * 0.05, 0.08, (i - 1) * 0.06), new THREE.Vector3(s * 0.6, 1, (i - 1) * 0.3), 0.22 - Math.abs(i - 1) * 0.06, 0.035);
      });
      for (let i = 0; i < 6; i++) { const ang = (i / 5 - 0.5) * 3.2; part(hips, SOFT.box, A, Math.sin(ang) * 0.17, -0.14, Math.cos(ang) * 0.12, 0.11, 0.3, 0.025, { ry: ang, rx: 0.08 }); }
      belt(dark, T); greaves(A, T); gaunt(A);
      for (const e of [elbowL, elbowR]) spike(e, SOFT.cone, T, new THREE.Vector3(0, -0.08, -0.05), new THREE.Vector3(0, 0.4, -1), 0.1, 0.02, { glow: true });
      break;
    case 'holy':
      part(torso, SOFT.sphere, 0xf4f0ff, 0, 0.33, 0.02, 0.24 * bulk, 0.26, 0.17);
      part(torso, UNIT.oct, T, 0, 0.37, 0.17, 0.07, 0.07, 0.02, { glow: true, boost: 1.3 });
      part(torso, SOFT.box, T, 0, 0.36, 0.165, 0.18, 0.025, 0.02);
      shoulders((sh, s) => {
        part(sh, SOFT.sphere, 0xf4f0ff, s * 0.03, 0.02, 0, 0.12, 0.09, 0.12);
        for (let i = 0; i < 3; i++) spike(sh, SOFT.sphereLo, T, new THREE.Vector3(s * 0.05, 0.04, -0.02 - i * 0.02), new THREE.Vector3(s * 0.8, 0.9 - i * 0.4, -0.3), 0.22 - i * 0.04, 0.04, { flat: 0.3 });
      });
      part(hips, SOFT.cyl, A, 0, -0.2, 0, 0.2 * bulk, 0.36, 0.16, {});
      belt(T, 0xffffff); greaves(0xf4f0ff, T); gaunt(0xf4f0ff);
      break;
    case 'robe':
      part(torso, SOFT.sphere, A, 0, 0.32, 0.0, 0.22 * bulk, 0.27, 0.16);
      part(torso, SOFT.box, T, 0, 0.32, 0.155, 0.04, 0.4, 0.02);
      part(torso, SOFT.cyl, T, 0, 0.53, 0, 0.17, 0.06, 0.14);
      part(hips, new THREE.CylinderGeometry(0.2, 0.34, 0.85, 12), A, 0, -0.38, 0, bulk, 1, 0.9);
      part(hips, new THREE.CylinderGeometry(0.341, 0.345, 0.05, 12), T, 0, -0.79, 0, bulk, 1, 0.9);
      for (const e of [elbowL, elbowR]) part(e, new THREE.CylinderGeometry(0.11, 0.06, 0.24, 8), A, 0, -0.14, 0);
      for (const e of [elbowL, elbowR]) part(e, new THREE.CylinderGeometry(0.112, 0.112, 0.03, 8), T, 0, -0.26, 0);
      belt(T, 0xffffff);
      break;
    case 'ninja':
      part(torso, SOFT.sphere, dark, 0, 0.32, 0, 0.21 * bulk, 0.25, 0.15);
      part(torso, SOFT.box, A, 0, 0.3, 0.0, 0.44 * bulk, 0.08, 0.31, { rz: 0.6 });
      part(head, SOFT.sphere, dark, 0, 0.1, 0.04, 0.19, 0.1, 0.18);
      part(torso, SOFT.cyl, A, 0, 0.56, 0, 0.12, 0.07, 0.12);
      rig.scarf = true;
      for (const e of [elbowL, elbowR]) for (let i = 0; i < 3; i++) part(e, SOFT.cyl, 0xd8d0c0, 0, -0.08 - i * 0.06, 0, 0.058, 0.03, 0.058);
      belt(A, T);
      for (const k of [kneeL, kneeR]) for (let i = 0; i < 3; i++) part(k, SOFT.cyl, 0xd8d0c0, 0, -0.1 - i * 0.08, 0, 0.074, 0.03, 0.074);
      break;
    case 'leather':
      part(torso, SOFT.sphere, A, 0, 0.32, 0.01, 0.22 * bulk, 0.25, 0.155);
      part(torso, SOFT.box, dark, 0.02, 0.33, 0.0, 0.045, 0.55, 0.33, { rz: -0.7 });
      shoulders((sh, s) => part(sh, SOFT.sphere, dark, s * 0.02, 0.02, 0, 0.09, 0.06, 0.09));
      belt(dark, T);
      part(hips, SOFT.box, dark, 0.15, -0.06, 0.05, 0.06, 0.1, 0.08);
      for (const e of [elbowL, elbowR]) part(e, SOFT.cyl, dark, 0, -0.16, 0, 0.06, 0.15, 0.06);
      greaves(dark, T);
      break;
    case 'casual':
    default:
      part(torso, SOFT.sphere, A, 0, 0.32, 0, 0.21 * bulk, 0.25, 0.15);
      part(torso, SOFT.cyl, T, 0, 0.54, 0, 0.11, 0.05, 0.1);
      belt(dark, T);
      break;
  }
  // Boots for everyone
  for (const k of [kneeL, kneeR]) part(k, SOFT.box, a.bootColor, 0, -0.44, 0.04, 0.12, 0.09, 0.22);
  void legL; void legR; void cloth;
}

// ------------------------------------------------------------------------------------------------
// Weapons (authored along +Y, grip at origin)
// ------------------------------------------------------------------------------------------------
export const WEAPON_HOLD = {
  sword: { x: 2.05 }, greatsword: { x: 2.0 }, katana: { x: 2.05 }, daggers: { x: 2.1 },
  staff: { x: 0.75 }, spear: { x: 1.25 }, scythe: { x: 0.85 }, club: { x: Math.PI / 2 }, axe: { x: Math.PI / 2 }, none: { x: 0 },
};
export function buildWeapon(rig, parent, type, glowColor, scale = 1) {
  const w = joint(rig, parent === rig.joints.handL ? 'weaponL' : 'weapon', parent, 0, -0.03, 0.02);
  w.rotation.x = (WEAPON_HOLD[type] || WEAPON_HOLD.sword).x;
  w.scale.setScalar(scale);
  const steel = 0xdfe6f2, dark = 0x2a2230, gold = 0xe8c060;
  let tipY = 0.9;
  switch (type) {
    case 'sword':
      part(w, UNIT.cyl, dark, 0, 0.0, 0, 0.022, 0.2, 0.022);
      part(w, UNIT.sphere, gold, 0, -0.11, 0, 0.035, 0.035, 0.035);
      part(w, UNIT.box, gold, 0, 0.11, 0, 0.24, 0.04, 0.06);
      part(w, UNIT.box, steel, 0, 0.56, 0, 0.075, 0.86, 0.016);
      part(w, UNIT.cone4, steel, 0, 1.03, 0, 0.053, 0.1, 0.012, { ry: Math.PI / 4 });
      part(w, UNIT.box, glowColor, 0, 0.56, 0, 0.02, 0.8, 0.022, { glow: true, boost: 1.4 });
      tipY = 1.05; break;
    case 'greatsword':
      part(w, UNIT.cyl, dark, 0, -0.02, 0, 0.026, 0.32, 0.026);
      part(w, UNIT.oct, gold, 0, -0.2, 0, 0.05, 0.05, 0.05);
      part(w, UNIT.box, gold, 0, 0.16, 0, 0.36, 0.06, 0.08);
      part(w, UNIT.box, steel, 0, 0.82, 0, 0.15, 1.26, 0.028);
      part(w, UNIT.cone4, steel, 0, 1.53, 0, 0.106, 0.16, 0.02, { ry: Math.PI / 4 });
      part(w, UNIT.box, glowColor, 0, 0.82, 0, 0.03, 1.15, 0.034, { glow: true, boost: 1.4 });
      tipY = 1.55; break;
    case 'katana': {
      part(w, UNIT.cyl, 0x302838, 0, -0.04, 0, 0.02, 0.28, 0.02);
      part(w, UNIT.cyl, gold, 0, 0.11, 0, 0.065, 0.015, 0.065);
      let g = new THREE.Group(); g.position.y = 0.12; w.add(g);
      for (let i = 0; i < 5; i++) {
        part(g, UNIT.box, steel, 0, 0.095, 0, 0.012, 0.19, 0.04);
        part(g, UNIT.box, glowColor, 0, 0.095, 0.018, 0.014, 0.19, 0.01, { glow: true, boost: 1.3 });
        const n = new THREE.Group(); n.position.y = 0.19; n.rotation.x = -0.05; g.add(n); g = n;
      }
      tipY = 1.07; break;
    }
    case 'daggers':
      part(w, UNIT.cyl, dark, 0, 0, 0, 0.02, 0.13, 0.02);
      part(w, UNIT.box, gold, 0, 0.07, 0, 0.13, 0.025, 0.04);
      part(w, UNIT.box, steel, 0, 0.25, 0, 0.05, 0.32, 0.012);
      part(w, UNIT.cone4, steel, 0, 0.45, 0, 0.035, 0.08, 0.01, { ry: Math.PI / 4 });
      part(w, UNIT.box, glowColor, 0, 0.25, 0, 0.014, 0.3, 0.016, { glow: true, boost: 1.4 });
      tipY = 0.46; break;
    case 'staff':
      part(w, UNIT.cyl, 0x5a3a2a, 0, 0.3, 0, 0.026, 1.7, 0.026);
      part(w, UNIT.cyl, gold, 0, 1.12, 0, 0.04, 0.06, 0.04);
      part(w, new THREE.TorusGeometry(0.15, 0.018, 6, 20, Math.PI * 1.5), gold, 0, 1.3, 0, 1, 1, 1, { rz: -Math.PI * 0.25 });
      part(w, UNIT.sphere, glowColor, 0, 1.3, 0, 0.085, 0.085, 0.085, { glow: true, boost: 1.6 });
      tipY = 1.3; break;
    case 'bow': {   // recurve bow with a glowing mana-string (Archer / Magic Gunner)
      const arc = new THREE.TorusGeometry(0.62, 0.025, 6, 24, Math.PI * 0.9);
      part(w, arc, 0x5a3a22, 0.2, 0.35, 0, 1, 1, 1, { rz: Math.PI / 2 + Math.PI * 0.05 });
      part(w, UNIT.cyl, gold, 0, 0.35, 0, 0.035, 0.18, 0.035);
      part(w, UNIT.cyl, glowColor, -0.16, 0.35, 0, 0.006, 1.2, 0.006, { glow: true, boost: 1.4 });
      tipY = 0.9; break;
    }
    case 'hammer':  // Artificer's rune hammer with a glowing core
      part(w, UNIT.cyl, 0x4a3a2a, 0, 0.35, 0, 0.03, 1.1, 0.03);
      part(w, UNIT.box, 0x6a6a74, 0, 0.95, 0, 0.36, 0.22, 0.22);
      part(w, UNIT.box, gold, 0, 0.95, 0, 0.38, 0.05, 0.24);
      part(w, UNIT.oct, glowColor, 0, 0.95, 0.12, 0.06, 0.08, 0.03, { glow: true, boost: 1.5 });
      tipY = 0.95; break;
    case 'spear':
      part(w, UNIT.cyl, 0x3a2a3a, 0, 0.3, 0, 0.022, 2.0, 0.022);
      part(w, UNIT.cyl, gold, 0, 1.3, 0, 0.035, 0.06, 0.035);
      part(w, UNIT.oct, steel, 0, 1.52, 0, 0.06, 0.24, 0.016);
      part(w, UNIT.oct, glowColor, 0, 1.52, 0, 0.025, 0.2, 0.02, { glow: true, boost: 1.4 });
      part(w, UNIT.cone4, gold, 0.06, 1.33, 0, 0.03, 0.12, 0.012, { rz: -1.0 });
      part(w, UNIT.cone4, gold, -0.06, 1.33, 0, 0.03, 0.12, 0.012, { rz: 1.0 });
      tipY = 1.75; break;
    case 'scythe': {
      part(w, UNIT.cyl, 0x2a2030, 0, 0.3, 0, 0.024, 1.8, 0.024);
      part(w, UNIT.cyl, gold, 0, 1.2, 0, 0.038, 0.06, 0.038);
      let g = new THREE.Group(); g.position.set(0, 1.18, 0); g.rotation.z = Math.PI / 2 + 0.2; w.add(g);
      for (let i = 0; i < 6; i++) {
        const wd = 0.11 - i * 0.015;
        part(g, UNIT.box, 0xb8c0d0, 0, 0.09, 0, 0.018, 0.18, wd);
        part(g, UNIT.box, glowColor, 0, 0.09, -wd / 2, 0.022, 0.18, 0.012, { glow: true, boost: 1.4 });
        const n = new THREE.Group(); n.position.y = 0.17; n.rotation.x = 0.22; g.add(n); g = n;
      }
      tipY = 1.2; break;
    }
    case 'club':
      part(w, UNIT.cyl, 0x5a3a20, 0, 0.3, 0, 0.04, 0.7, 0.04);
      part(w, UNIT.sphere, 0x6a4a28, 0, 0.7, 0, 0.11, 0.2, 0.11);
      for (let i = 0; i < 5; i++) spike(w, UNIT.cone, 0xcfc8c0, new THREE.Vector3(Math.cos(i * 1.3) * 0.09, 0.62 + i * 0.04, Math.sin(i * 1.3) * 0.09), new THREE.Vector3(Math.cos(i * 1.3), 0.2, Math.sin(i * 1.3)), 0.08, 0.02);
      tipY = 0.8; break;
    case 'axe':
      part(w, UNIT.cyl, 0x4a3020, 0, 0.35, 0, 0.03, 0.9, 0.03);
      part(w, UNIT.box, 0x9aa0a8, 0.13, 0.72, 0, 0.22, 0.26, 0.025);
      part(w, UNIT.box, glowColor, 0.24, 0.72, 0, 0.03, 0.27, 0.03, { glow: true });
      tipY = 0.8; break;
    default: break;
  }
  const tip = new THREE.Object3D(); tip.position.y = tipY; tip.userData.keep = true;
  w.add(tip);
  if (parent === rig.joints.handL) rig.weaponTipL = tip; else rig.weaponTip = tip;
  return w;
}

// ------------------------------------------------------------------------------------------------
// Main builder
// ------------------------------------------------------------------------------------------------
/**
 * appearance: { race, hairStyle, hairColor, eyeColor, skinColor, horns, wings, halo, scar, armor, armorColor,
 *   trimColor, cape, capeColor, weapon, aura (element key|null), scale, bulk, outline, seed, clothColor, bootColor, glowEyes }
 */
export function buildCharacter(app = {}) {
  const a = Object.assign({
    race: 'human', hairStyle: 'short', hairColor: '#2b2b44', eyeColor: '#38c8ff', skinColor: '#f2d2b6', horns: 'none', wings: 'none',
    halo: false, scar: 'none', armor: 'casual', armorColor: '#3c4a8a', trimColor: '#e8c060', cape: 'none', capeColor: '#8a1c3c',
    weapon: 'sword', aura: null, scale: 1, bulk: 1, outline: true, seed: 1, bootColor: '#2a1e1a', clothColor: '#2a2a3a',
  }, app);
  if (BUILD_HOOK.extra) Object.assign(a, BUILD_HOOK.extra);   // Expansion 8: deep character-creator look
  if (BUILD_HOOK.fn) BUILD_HOOK.fn(a);   // racial evolution / half-breed visuals for the player (RaceSystem.js)
  const rng = mulberry32(typeof a.seed === 'number' ? a.seed : hashString(String(a.seed)));
  const race = a._raceDef || RACES[a.race] || RACES.human;
  if (race.glowEyes) a.glowEyes = true;
  if (race.scale && !a._raced) { a.scale *= race.scale; a.bulk *= race.bulk || 1; a._raced = true; }
  const rig = { joints: {}, appearance: a, phase: 0, t: 0 };
  const root = new THREE.Group();
  root.userData.keep = true;
  const body = new THREE.Group(); body.userData.keep = true;
  body.scale.setScalar(a.scale);
  root.add(body);
  rig.root = root; rig.body = body;
  const bulk = a.bulk;
  const skin = a.skinColor, hair = a.hairColor, cloth = a.clothColor;
  const elemColor = a.aura && ELEMENTS[a.aura] ? ELEMENTS[a.aura].color : 0x88aaff;

  const hips = joint(rig, 'hips', body, 0, 0.95, 0);
  const torso = joint(rig, 'torso', hips, 0, 0.06, 0);
  const head = joint(rig, 'head', torso, 0, 0.6, 0);
  const shoulderL = joint(rig, 'shoulderL', torso, 0.235 * bulk, 0.5, 0);
  const elbowL = joint(rig, 'elbowL', shoulderL, 0, -0.29, 0);
  const handL = joint(rig, 'handL', elbowL, 0, -0.27, 0);
  const shoulderR = joint(rig, 'shoulderR', torso, -0.235 * bulk, 0.5, 0);
  const elbowR = joint(rig, 'elbowR', shoulderR, 0, -0.29, 0);
  const handR = joint(rig, 'handR', elbowR, 0, -0.27, 0);
  const legL = joint(rig, 'legL', hips, 0.105 * bulk, -0.02, 0);
  const kneeL = joint(rig, 'kneeL', legL, 0, -0.44, 0);
  const legR = joint(rig, 'legR', hips, -0.105 * bulk, -0.02, 0);
  const kneeR = joint(rig, 'kneeR', legR, 0, -0.44, 0);

  // Base body
  part(hips, SOFT.sphere, cloth, 0, 0, 0, 0.18 * bulk, 0.12, 0.13);
  part(torso, SOFT.torso, cloth, 0, 0.16, 0, 0.17 * bulk, 0.3, 0.125);
  part(torso, SOFT.sphere, cloth, 0, 0.33, 0, 0.2 * bulk, 0.24, 0.14);
  part(torso, SOFT.cyl, skin, 0, 0.56, 0, 0.05, 0.1, 0.05);
  // Head (anime proportions: large cranium, small pointed chin)
  part(head, SOFT.sphere, skin, 0, 0.2, 0, 0.2, 0.215, 0.2);
  const FACE = { oval: [1, 1, 1], round: [1.12, 0.92, 1.05], sharp: [0.86, 1.08, 1.05], square: [1.1, 1.0, 0.98], soft: [1.04, 0.96, 1] }[a.face] || [1, 1, 1];
  part(head, SOFT.sphere, skin, 0, 0.1, 0.03, 0.14 * FACE[0], 0.12 * FACE[1], 0.15 * FACE[2]);
  // Eyes: glowing iris + highlight, brows, mouth
  const EYE = { round: [1, 1, 0], sharp: [1.12, 0.72, 0.18], sleepy: [1.05, 0.6, -0.05], big: [1.15, 1.25, 0], cat: [1.05, 0.85, 0.3] }[a.eyeShape] || [1, 1, 0];
  const glowB = [0.7, 1.5, 2.8][a.eyeGlow ?? 1] ?? 1.5;
  for (const s of [-1, 1]) {
    const ec = s < 0 ? (a.eyeR || a.eyeColor) : (a.eyeL || a.eyeColor);
    part(head, SOFT.sphere, 0xffffff, s * 0.075, 0.19, 0.172, 0.05 * EYE[0], 0.058 * EYE[1], 0.02, { glow: true, rz: s * EYE[2] });
    part(head, SOFT.sphere, ec, s * 0.075, 0.187, 0.182, 0.038 * EYE[0], 0.05 * EYE[1], 0.015, { glow: true, boost: glowB, rz: s * EYE[2] });
    part(head, SOFT.sphere, 0x101018, s * 0.075, 0.183, 0.19, 0.016, 0.026, 0.01, { glow: true });
    part(head, SOFT.sphere, 0xffffff, s * 0.075 + 0.012, 0.205, 0.195, 0.009, 0.009, 0.006, { glow: true, boost: 2 });
    part(head, SOFT.box, hair, s * 0.078, 0.255, 0.18, 0.065, 0.012, 0.02, { rz: s * -0.15 });
  }
  part(head, SOFT.box, 0x6a2a2a, 0, 0.085, 0.165, 0.035, 0.008, 0.01);
  // Arms
  for (const [sh, el, hd] of [[shoulderL, elbowL, handL], [shoulderR, elbowR, handR]]) {
    part(sh, SOFT.sphere, cloth, 0, 0, 0, 0.07, 0.07, 0.07);
    part(sh, SOFT.limb, a.armor === 'casual' || a.armor === 'ninja' ? skin : cloth, 0, -0.145, 0, 0.06, 0.31, 0.058);
    part(el, SOFT.limb, skin, 0, -0.13, 0, 0.052, 0.29, 0.05);
    part(hd, SOFT.sphere, skin, 0, -0.03, 0, 0.05, 0.06, 0.035);
  }
  // Legs
  for (const [lg, kn] of [[legL, kneeL], [legR, kneeR]]) {
    part(lg, SOFT.limb, cloth, 0, -0.22, 0, 0.095, 0.47, 0.092);
    part(kn, SOFT.limb, cloth, 0, -0.21, 0, 0.075, 0.45, 0.072);
  }

  buildArmor(rig, { ...a, bulk, clothColor: cloth });
  const hairInfo = buildHair(head, a.hairStyle, hair, rng);
  buildEars(head, race.ears, skin, hair);
  if (race.beard || a.beard) {
    part(head, SOFT.sphere, hair, 0, 0.04, 0.1, 0.17, 0.2, 0.13);
    spike(head, SOFT.cone, hair, new THREE.Vector3(0, -0.05, 0.13), new THREE.Vector3(0, -1, 0.25), 0.22, 0.12);
    for (const s2 of [-1, 1]) part(head, SOFT.box, hair, s2 * 0.05, 0.1, 0.19, 0.08, 0.025, 0.03, { rz: s2 * 0.3 });
  }
  buildHorns(head, a.horns);
  if (a.halo) {
    const fallen = a.race === 'fallenangel' || a.wings === 'fallen';
    const g = new THREE.Group(); g.position.set(0, 0.52, -0.06); g.rotation.x = -0.35; head.add(g);
    part(g, new THREE.TorusGeometry(0.17, 0.016, 6, 32, fallen ? Math.PI * 1.65 : TAU), fallen ? 0xff3070 : 0xffe680, 0, 0, 0, 1, 1, 1, { rx: Math.PI / 2, glow: true, boost: 1.6 });
  }
  if (a.scar !== 'none') {
    const sc = 0x8a3038;
    if (a.scar === 'eye' || a.scar === 'cross') part(head, SOFT.box, sc, 0.075, 0.2, 0.198, 0.01, 0.14, 0.008, { rz: 0.15 });
    if (a.scar === 'cheek' || a.scar === 'cross') part(head, SOFT.box, sc, -0.1, 0.12, 0.17, 0.07, 0.01, 0.008, { rz: 0.4, ry: -0.5 });
  }
  // Hair tails (ponytail / twintails / braid) are joints so they can sway
  rig.hairTails = [];
  if (hairInfo?.tail) {
    const t = hairInfo.tail;
    for (let i = 0; i < t.count; i++) {
      const s = i === 0 ? 1 : -1;
      const j = joint(rig, 'hairTail' + i, head, t.pos[0] * s, t.pos[1], t.pos[2]);
      if (t.braid) for (let k = 0; k < 7; k++) part(j, SOFT.sphere, hair, 0, -k * 0.1, 0, t.rad * (1 - k * 0.08), 0.065, t.rad * (1 - k * 0.08));
      else { part(j, SOFT.sphere, hair, 0, -t.len * 0.5, -0.02, t.rad, t.len * 0.55, t.rad * 0.9); part(j, SOFT.sphere, shade(hair, 0.7), 0, 0, 0, 0.04, 0.03, 0.04); }
      j.rotation.x = t.count === 1 ? -0.3 : 0; j.rotation.z = t.count === 2 ? s * 0.25 : 0;
      rig.hairTails.push(j);
    }
  }
  const wingType = a.wings === 'none' && race.defaults.wings && app.wings === undefined ? race.defaults.wings : a.wings;
  buildWings(rig, torso, wingType, a);
  buildTail(rig, hips, race.tail, skin, hair);

  // Weapon(s)
  rig.weaponType = a.weapon;
  if (a.weapon && a.weapon !== 'none') {
    buildWeapon(rig, handR, a.weapon, elemColor, a.weaponScale || 1);
    if (a.weapon === 'daggers') buildWeapon(rig, handL, 'daggers', elemColor, a.weaponScale || 1);
  }

  if (BUILD_HOOK.post) BUILD_HOOK.post(rig, a);   // Expansion 8: accessories, modular hair, outfit overlays, proportions
  bake(root, a.outline);

  // Cape (vertex animated cloth, not baked)
  if (a.cape && a.cape !== 'none') {
    const h = a.cape === 'short' ? 0.62 : a.cape === 'mantle' ? 0.72 : 1.22;
    const wdt = a.cape === 'mantle' ? 0.62 : 0.52;
    const geo = new THREE.PlaneGeometry(wdt * bulk, h, 5, 10);
    geo.translate(0, -h / 2, 0);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), x = p.getX(i);
      const v = -y / h;
      p.setX(i, x * (1 + v * 0.45));
      if (a.cape === 'tattered' && v > 0.75) p.setY(i, y + (rng() * 0.18) * (v - 0.7) * 3);
    }
    geo.computeVertexNormals();
    const capeMat = new THREE.MeshToonMaterial({ color: a.capeColor, gradientMap: getToonGradient(), side: THREE.DoubleSide });
    const cape = new THREE.Mesh(geo, capeMat);
    cape.castShadow = true;
    const anchor = new THREE.Group(); anchor.position.set(0, 0.54, -0.15);
    torso.add(anchor); anchor.add(cape);
    cape.userData.base = Float32Array.from(p.array);
    cape.userData.h = h;
    rig.cape = cape;
    if (a.cape === 'mantle') {
      const fur = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.06, 6, 16), new THREE.MeshToonMaterial({ color: 0xe8e0d8, gradientMap: getToonGradient() }));
      fur.rotation.x = Math.PI / 2; fur.position.set(0, 0.52, -0.01); fur.scale.set(1.2 * bulk, 1, 1);
      torso.add(fur);
    }
  }
  if (rig.scarf) {
    const geo = new THREE.PlaneGeometry(0.12, 0.9, 1, 8); geo.translate(0, -0.45, 0);
    const scarf = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color: a.armorColor, gradientMap: getToonGradient(), side: THREE.DoubleSide }));
    const anchor = new THREE.Group(); anchor.position.set(0.08, 0.56, -0.12); torso.add(anchor); anchor.add(scarf);
    scarf.userData.base = Float32Array.from(geo.attributes.position.array); scarf.userData.h = 0.9;
    rig.scarfMesh = scarf;
  }

  // Elemental aura
  if (a.aura && ELEMENTS[a.aura]) {
    const e = ELEMENTS[a.aura];
    const mat = auraMaterial(e.color, e.color2);
    const aura = new THREE.Mesh(AURA_GEO, mat);
    aura.renderOrder = 3;
    body.add(aura);
    rig.aura = aura;
    rig.auraIntensity = 0.0;
  }

  // Store rest rotations for blending
  rig.rest = {};
  for (const [k, j] of Object.entries(rig.joints)) rig.rest[k] = j.rotation.clone();
  rig.animate = (dt, s) => animateRig(rig, dt, s);
  rig.setOutline = (on) => root.traverse((o) => { if (o.userData.outline) o.visible = on; });
  rig.dispose = () => root.traverse((o) => {
    if (o.userData.baked && !o.userData.outline) o.geometry.dispose();
    if (o.material && !o.userData.baked && o.material !== PLACEHOLDER) { o.material.dispose?.(); }
  });
  rig.height = 1.85 * a.scale;
  return rig;
}

// ------------------------------------------------------------------------------------------------
// Procedural animation
// ------------------------------------------------------------------------------------------------
const POSE_KEYS = ['hips', 'torso', 'head', 'shoulderL', 'elbowL', 'shoulderR', 'elbowR', 'legL', 'kneeL', 'legR', 'kneeR', 'handR', 'handL'];
function blankPose() { const p = {}; for (const k of POSE_KEYS) p[k] = [0, 0, 0]; return p; }
const P = blankPose();
function setP(k, x, y, z) { P[k][0] = x; P[k][1] = y; P[k][2] = z; }
function addP(k, x, y, z) { P[k][0] += x; P[k][1] += y; P[k][2] += z; }
const ease = (t) => t * t * (3 - 2 * t);
// Expansion 5 hook: extra action poses (weapon combos, skill casts, class dashes) and class stances.
export const ANIM_HOOK = { action: null, move: null, P, setP, addP };
function seg(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }

/**
 * s: { speed, move(0..1), grounded, flying, action, actionT(0..1), time, vy, aim (0..1 cast intensity), power }
 */
function animateRig(rig, dt, s) {
  rig.t += dt;
  const t = rig.t;
  const J = rig.joints;
  const mv = clamp(s.move || 0, 0, 1);
  const heavy = rig.weaponType === 'staff' || rig.weaponType === 'spear' || rig.weaponType === 'scythe';
  rig.phase += dt * (s.speed || 0) * 1.55;
  const sw = Math.sin(rig.phase), cw = Math.cos(rig.phase);
  const br = Math.sin(t * 2.1) * 0.03;
  for (const k of POSE_KEYS) setP(k, 0, 0, 0);
  let bodyY = 0;

  // locomotion
  setP('legL', sw * 0.85 * mv, 0, 0.03);
  setP('legR', -sw * 0.85 * mv, 0, -0.03);
  setP('kneeL', 0.08 + Math.max(0, -cw) * 1.25 * mv, 0, 0);
  setP('kneeR', 0.08 + Math.max(0, cw) * 1.25 * mv, 0, 0);
  setP('shoulderL', -sw * 0.65 * mv, 0, 0.13 + br);
  setP('shoulderR', sw * 0.65 * mv - 0.2, 0, -0.13 - br);
  setP('elbowL', -0.25 - 0.55 * mv, 0, 0);
  setP('elbowR', -0.55 - 0.3 * mv, 0, 0);
  setP('torso', 0.12 * mv + br * 0.4, sw * 0.12 * mv, 0);
  setP('head', -0.08 * mv - br * 0.3, 0, 0);
  setP('hips', 0, -sw * 0.08 * mv, 0);
  bodyY = Math.abs(sw) * 0.06 * mv + br * 0.2;
  if (heavy && mv < 0.6) { setP('shoulderR', -0.1, 0, -0.2); setP('elbowR', -0.9, 0, 0); }
  if (ANIM_HOOK.move) bodyY += ANIM_HOOK.move(rig, s, mv, t, sw) || 0;

  if (!s.grounded && !s.flying) {
    setP('legL', -0.6, 0, 0.05); setP('kneeL', 1.1, 0, 0); setP('legR', 0.25, 0, -0.05); setP('kneeR', 0.5, 0, 0);
    addP('shoulderL', -0.3, 0, 0.5); addP('shoulderR', -0.3, 0, -0.5);
  }
  if (s.flying) {
    const lean = clamp(mv, 0, 1);
    setP('torso', 0.55 * lean, 0, 0); setP('head', -0.45 * lean, 0, 0);
    setP('legL', 0.2 + Math.sin(t * 2) * 0.06, 0, 0.05); setP('legR', 0.08 + Math.sin(t * 2 + 1) * 0.06, 0, -0.05);
    setP('kneeL', 0.35, 0, 0); setP('kneeR', 0.5, 0, 0);
    setP('shoulderL', 0.5 * lean, 0, 0.35); setP('shoulderR', 0.5 * lean - 0.1, 0, -0.35);
    bodyY = Math.sin(t * 2) * 0.08;
  }

  if (s.riding) {
    setP('legL', -1.35, 0, 0.45); setP('legR', -1.35, 0, -0.45); setP('kneeL', 1.45, 0, 0); setP('kneeR', 1.45, 0, 0);
    setP('torso', 0.12, 0, 0); bodyY = -0.86 * rig.appearance.scale; addP('shoulderL', -0.5, 0, 0); addP('shoulderR', -0.4, 0, 0);
  }
  // actions
  const k = s.actionT || 0;
  switch (s.action) {
    case 'slash1': { // rising diagonal
      const w = seg(k, 0, 0.3), st = ease(seg(k, 0.3, 0.55)), rc = seg(k, 0.6, 1);
      const sx = lerp(lerp(-0.2, -2.7, ease(w)), 0.5, st);
      setP('shoulderR', lerp(sx, -0.3, rc), 0, lerp(-0.3, -0.1, st));
      setP('elbowR', lerp(-0.4, -0.1, st), 0, 0);
      setP('torso', lerp(-0.1, 0.35, st) * (1 - rc), lerp(0.4, -0.5, st) * (1 - rc), 0);
      setP('shoulderL', -0.4, 0, 0.5); setP('elbowL', -0.8, 0, 0);
      setP('legL', -0.5 * (1 - rc), 0, 0.05); setP('legR', 0.4 * (1 - rc), 0, -0.05); setP('kneeR', 0.4, 0, 0);
      break;
    }
    case 'slash2': { // horizontal sweep
      const w = ease(seg(k, 0, 0.28)), st = ease(seg(k, 0.28, 0.55)), rc = seg(k, 0.6, 1);
      setP('shoulderR', -1.45 * (1 - rc), lerp(lerp(0, 0.9, w), -1.0, st) * (1 - rc), -0.4);
      setP('elbowR', -0.2, 0, 0);
      setP('torso', 0.15, lerp(lerp(0, 0.9, w), -0.9, st) * (1 - rc), 0);
      setP('shoulderL', -0.5, 0, 0.6); setP('elbowL', -1, 0, 0);
      setP('legL', -0.35, 0, 0.1); setP('legR', 0.35, 0, -0.1); setP('kneeR', 0.3, 0, 0);
      break;
    }
    case 'slash3': { // heavy overhead slam
      const w = ease(seg(k, 0, 0.35)), st = ease(seg(k, 0.35, 0.55)), rc = seg(k, 0.65, 1);
      const sx = lerp(lerp(0, -3.0, w), 0.3, st);
      setP('shoulderR', lerp(sx, -0.2, rc), 0, -0.15);
      setP('shoulderL', lerp(sx, -0.2, rc), 0, 0.15);
      setP('elbowR', -0.15, 0, 0); setP('elbowL', -0.15, 0, 0);
      setP('torso', lerp(lerp(0, -0.35, w), 0.55, st) * (1 - rc), 0, 0);
      setP('legL', -0.7 * (1 - rc), 0, 0.1); setP('kneeL', 0.6, 0, 0); setP('legR', 0.5 * (1 - rc), 0, -0.1); setP('kneeR', 0.7, 0, 0);
      bodyY -= 0.15 * st * (1 - rc);
      break;
    }
    case 'stab': {
      const w = ease(seg(k, 0, 0.3)), st = ease(seg(k, 0.3, 0.5)), rc = seg(k, 0.6, 1);
      setP('shoulderR', lerp(lerp(-0.3, -0.9, w), -1.55, st) * (1 - rc), 0, -0.1);
      setP('elbowR', lerp(-1.6, 0, st), 0, 0);
      setP('torso', lerp(-0.15, 0.3, st) * (1 - rc), lerp(0.5, -0.3, st) * (1 - rc), 0);
      setP('legL', -0.6 * (1 - rc), 0, 0); setP('kneeR', 0.5, 0, 0); setP('legR', 0.45 * (1 - rc), 0, 0);
      break;
    }
    case 'spin': {
      setP('shoulderR', -1.5, 0, -1.1); setP('shoulderL', -1.5, 0, 1.1); setP('torso', 0.1, 0, 0);
      break;
    }
    case 'cast': {
      const w = ease(seg(k, 0, 0.25)), rc = seg(k, 0.75, 1);
      const amt = w * (1 - rc);
      setP('shoulderR', -1.5 * amt, 0, -0.1); setP('elbowR', -0.1, 0, 0);
      setP('shoulderL', -1.4 * amt, 0, 0.25 * amt); setP('elbowL', -0.2, 0, 0);
      setP('torso', -0.1 * amt, 0.2 * amt, 0); setP('legL', -0.3 * amt, 0, 0.1); setP('legR', 0.3 * amt, 0, -0.1);
      break;
    }
    case 'castUp': {
      const w = ease(seg(k, 0, 0.3)), rc = seg(k, 0.75, 1);
      const amt = w * (1 - rc);
      setP('shoulderR', -2.9 * amt, 0, -0.3 * amt); setP('shoulderL', -2.9 * amt, 0, 0.3 * amt);
      setP('elbowR', -0.2, 0, 0); setP('elbowL', -0.2, 0, 0);
      setP('torso', -0.25 * amt, 0, 0); setP('head', -0.4 * amt, 0, 0);
      setP('legL', -0.2 * amt, 0, 0.2 * amt); setP('legR', 0.1, 0, -0.2 * amt);
      bodyY += 0.1 * amt;
      break;
    }
    case 'dash': {
      setP('torso', 0.75, 0, 0); setP('head', -0.5, 0, 0);
      setP('shoulderR', 0.9, 0, -0.5); setP('shoulderL', 0.9, 0, 0.5);
      setP('legL', -0.9, 0, 0); setP('kneeL', 0.9, 0, 0); setP('legR', 0.7, 0, 0); setP('kneeR', 0.6, 0, 0);
      break;
    }
    case 'parry': {
      setP('shoulderR', -1.5, 0.9, -0.2); setP('elbowR', -0.9, 0, 0);
      setP('shoulderL', -1.2, -0.6, 0.3); setP('elbowL', -1.2, 0, 0);
      setP('torso', -0.05, 0.25, 0); setP('legL', -0.4, 0, 0.1); setP('legR', 0.35, 0, -0.1); setP('kneeR', 0.4, 0, 0);
      bodyY -= 0.05;
      break;
    }
    case 'hurt': {
      const a2 = Math.sin(k * Math.PI);
      addP('torso', -0.4 * a2, 0, 0); addP('head', -0.3 * a2, 0, 0); addP('shoulderL', 0.3 * a2, 0, 0.4 * a2); addP('shoulderR', 0.3 * a2, 0, -0.4 * a2);
      break;
    }
    case 'roar': {
      const a2 = Math.sin(clamp(k, 0, 1) * Math.PI);
      setP('torso', -0.4 * a2, 0, 0); setP('head', -0.5 * a2, 0, 0); setP('shoulderL', -0.6 * a2, 0, 1.2 * a2); setP('shoulderR', -0.6 * a2, 0, -1.2 * a2);
      break;
    }
    default: if (s.action && ANIM_HOOK.action) bodyY += ANIM_HOOK.action(rig, s.action, k, t) || 0; break;
  }

  // apply with damping (snappy during actions)
  const lam = s.action && s.action !== 'none' ? 32 : 14;
  for (const key of POSE_KEYS) {
    const j = J[key]; if (!j) continue;
    const r = rig.rest[key];
    j.rotation.x = damp(j.rotation.x, r.x + P[key][0], lam, dt);
    j.rotation.y = damp(j.rotation.y, r.y + P[key][1], lam, dt);
    j.rotation.z = damp(j.rotation.z, r.z + P[key][2], lam, dt);
  }
  rig.body.position.y = damp(rig.body.position.y, s.riding ? bodyY : bodyY * rig.appearance.scale, 18, dt);
  if (s.dead) { rig.body.rotation.x = damp(rig.body.rotation.x, -Math.PI / 2, 6, dt); rig.body.position.y = 0.2; }
  else rig.body.rotation.x = damp(rig.body.rotation.x, 0, 10, dt);

  // secondary motion: wings, tail, hair, cape, aura
  if (rig.wings) {
    const flap = s.flying ? Math.sin(t * 7) * 0.55 : Math.sin(t * 1.6) * 0.08;
    const fold = s.flying ? 0.1 : 0.55;
    rig.wings.forEach((w) => { w.rotation.y = -(fold + flap) * Math.sign(w.scale.x) * -1; w.rotation.z = (s.flying ? 0.1 : 0.25) * Math.sign(w.scale.x); });
    // wingL has scale +1 and should open outward (+rotation y -> back). Mirror handled by scale.
  }
  if (rig.tail) rig.tail.forEach((j, i) => { if (i > 0) j.rotation.y = Math.sin(t * 2.4 - i * 0.6) * (0.18 + mv * 0.1); });
  for (const h of rig.hairTails) h.rotation.x = damp(h.rotation.x, (h.name === 'hairTail0' && rig.hairTails.length === 1 ? -0.35 : 0) - mv * 0.5 - (s.flying ? 0.8 * mv : 0) + Math.sin(t * 3) * 0.05, 6, dt);
  const flow = clamp((s.speed || 0) / 14, 0, 1.4) + (s.flying ? 0.5 : 0);
  for (const cm of [rig.cape, rig.scarfMesh]) {
    if (!cm) continue;
    const pos = cm.geometry.attributes.position, base = cm.userData.base, h = cm.userData.h;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3], by = base[i * 3 + 1];
      const v = clamp(-by / h, 0, 1);
      const wave = Math.sin(t * (5 + flow * 5) + v * 5 + bx * 4) * 0.045 * v * (0.6 + flow);
      const back = -Math.pow(v, 1.3) * (0.1 + flow * 0.55);
      pos.setXYZ(i, bx, by + Math.pow(v, 2) * flow * 0.35 * h, back + wave);
    }
    pos.needsUpdate = true;
    cm.geometry.computeVertexNormals();
  }
  if (rig.aura) {
    rig.aura.material.uniforms.time.value = t;
    rig.aura.material.uniforms.intensity.value = damp(rig.aura.material.uniforms.intensity.value, s.power ?? 0.0, 4, dt);
    rig.aura.visible = rig.aura.material.uniforms.intensity.value > 0.02;
  }
}

// Re-usable authoring kit (buildings, monsters) built on the same bake pipeline.
// Swap baked character-style material for the textured building material (stone / wood / shingles).
function texturize(root) {
  const S = shared();
  if (!S.outlineArch) { S.outlineArch = S.outline.clone(); S.outlineArch.uniforms.thickness.value = 0.05; S.outlineArch.visible = false; }
  const hulls = [];
  root.traverse((o) => { if (o.isMesh && (o.material === S.toon)) { o.material = S.struct; o.receiveShadow = true; hulls.push(o); } });
  for (const o of hulls) { const h = new THREE.Mesh(o.geometry, S.outlineArch); h.userData.archOutline = true; h.position.copy(o.position); h.quaternion.copy(o.quaternion); h.scale.copy(o.scale); o.parent.add(h); }
  return root;
}
export const MeshKit = {
  part, spike, bake, UNIT, UNIT_SOFT: SOFT, texturize,
  root() { const g = new THREE.Group(); g.userData.joint = true; return g; },
  joint(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); g.userData.joint = true; parent.add(g); return g; },
};
