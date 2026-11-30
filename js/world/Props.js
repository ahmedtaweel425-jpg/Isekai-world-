import * as THREE from 'three';
import { getToonGradient } from '../engine/Renderer.js';
import { mulberry32 } from '../core/utils.js';
import { HALF, biomeAt, roadDist } from './Terrain.js';
import { REGIONS, VILLAGES } from './Regions.js';

// Instanced foliage, rocks, crystals and grass scattered by biome.
function toon(color, extra = {}) { return new THREE.MeshToonMaterial({ color, gradientMap: getToonGradient(), ...extra }); }

export class Props {
  constructor(scene, terrain, colliders, quality) {
    this.scene = scene; this.terrain = terrain; this.colliders = colliders;
    this.groups = [];
    const rng = mulberry32(1337);
    const spots = { pine: [], oak: [], sakura: [], autumn: [], dead: [], spirit: [], ashen: [], rock: [], crystal: [], obsidian: [], mushroom: [], grass: [], flower: [] };
    const nearCity = (x, z) => {
      for (const R of Object.values(REGIONS)) if (Math.hypot(x - R.x, z - R.z) < R.cityR * 1.05) return true;
      for (const V of VILLAGES) if (Math.hypot(x - V.x, z - V.z) < 40) return true;
      return roadDist(x, z) < 7;
    };
    for (let i = 0; i < 60000; i++) {
      const x = (rng() * 2 - 1) * (HALF - 30), z = (rng() * 2 - 1) * (HALF - 30);
      const h = terrain.getHeight(x, z);
      if (h < 1.6 || nearCity(x, z)) continue;
      if (terrain.isLava(x, z, h - 1)) continue;
      const slope = terrain.slopeAt(x, z);
      const b = biomeAt(x, z);
      const r = rng();
      if (h > 60 || slope > 0.9) { if (r < 0.1) spots.rock.push([x, h, z, rng()]); else if (r < 0.13 && h > 30) spots.crystal.push([x, h, z, rng()]); continue; }
      if (slope > 0.6) { if (r < 0.2) spots.rock.push([x, h, z, rng()]); continue; }
      const dens = { forest: 0.42, sakura: 0.22, plains: 0.05, aurelia: 0.06, frontier: 0.1, sylvanor: 0.34, valkorath: 0.05, netheris: 0.12 }[b] ?? 0.1;
      if (r < dens) {
        let kind;
        if (b === 'sylvanor') kind = rng() < 0.55 ? 'spirit' : rng() < 0.5 ? 'oak' : 'mushroom';
        else if (b === 'valkorath') kind = rng() < 0.6 ? 'ashen' : 'rock';
        else if (b === 'netheris') kind = rng() < 0.5 ? 'dead' : 'obsidian';
        else if (b === 'sakura') kind = rng() < 0.7 ? 'sakura' : 'oak';
        else if (b === 'forest') kind = rng() < 0.6 ? 'pine' : 'oak';
        else kind = rng() < 0.4 ? 'oak' : rng() < 0.5 ? 'pine' : 'autumn';
        spots[kind].push([x, h, z, rng()]);
      } else if (r < dens + 0.025) spots.rock.push([x, h, z, rng()]);
      else if (r < dens + 0.03 && (b === 'netheris' || b === 'sylvanor' || h > 25)) spots.crystal.push([x, h, z, rng()]);
    }
    for (let i = 0; i < 12000; i++) {
      const centers = [[0, 0, 240], [-560, 560, 220], [-280, -150, 90], [300, -170, 90], [260, 250, 90], [-260, 240, 90]];
      const [cx, cz, rr0] = centers[i % centers.length];
      const a = rng() * Math.PI * 2, rr = 10 + Math.pow(rng(), 0.7) * rr0;
      const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      const h = terrain.getHeight(x, z);
      if (h < 1.5 || terrain.slopeAt(x, z) > 0.5 || roadDist(x, z) < 4) continue;
      (rng() < 0.12 ? spots.flower : spots.grass).push([x, h, z, rng()]);
    }
    this.spots = spots;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    const col = new THREE.Color();

    const make = (list, geo, mat, fn, opts = {}) => {
      if (!list.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((sp, i) => {
        const o = fn(sp, i);
        e.set(o.rx || 0, o.ry || 0, o.rz || 0); q.setFromEuler(e);
        p.set(sp[0], sp[1] + (o.y || 0), sp[2]); s.set(o.sx, o.sy, o.sz ?? o.sx);
        m4.compose(p, q, s); im.setMatrixAt(i, m4);
        if (o.color !== undefined) { col.set(o.color); im.setColorAt(i, col); }
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = !!opts.shadow; im.receiveShadow = !!opts.receive;
      im.userData.total = list.length;
      im.userData.kind = opts.kind;
      this.scene.add(im);
      this.groups.push(im);
      return im;
    };
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 1, 6); trunkGeo.translate(0, 0.5, 0);
    const pineGeo = (() => {
      const parts = [];
      for (let k = 0; k < 3; k++) { const g = new THREE.ConeGeometry(1.9 - k * 0.45, 2.4, 7); g.translate(0, 2.2 + k * 1.3, 0); parts.push(g); }
      return mergeSimple(parts);
    })();
    const blobGeo = (() => {
      const parts = [];
      const g1 = new THREE.IcosahedronGeometry(2.1, 0); g1.translate(0, 3.6, 0); parts.push(g1);
      const g2 = new THREE.IcosahedronGeometry(1.5, 0); g2.translate(1.2, 3.0, 0.4); parts.push(g2);
      const g3 = new THREE.IcosahedronGeometry(1.4, 0); g3.translate(-1.1, 3.2, -0.5); parts.push(g3);
      return mergeSimple(parts);
    })();
    const trunkMat = toon(0x6a4a30);
    const leaf = toon(0xffffff);
    const addTrees = (list, crown, colors, hMul = 1) => {
      make(list, trunkGeo, trunkMat, (sp) => ({ sx: 1, sy: (crown === pineGeo ? 2.4 : 2.8) * hMul * (0.8 + sp[3] * 0.5), ry: sp[3] * 6 }), { shadow: true, kind: 'tree' });
      make(list, crown, leaf, (sp) => { const k = 0.8 + sp[3] * 0.55; return { sx: k * hMul, sy: k * hMul, ry: sp[3] * 9, y: -0.2, color: colors[Math.floor(sp[3] * colors.length)] }; }, { shadow: true, kind: 'tree' });
      for (const sp of list) colliders.addCircle(sp[0], sp[2], 0.7);
    };
    addTrees(spots.pine, pineGeo, [0x2f6a3a, 0x2a5e40, 0x3a7a3a, 0x285a30]);
    addTrees(spots.oak, blobGeo, [0x4aa040, 0x5ab048, 0x3e9038, 0x62b850]);
    addTrees(spots.sakura, blobGeo, [0xffb0d0, 0xff9ac4, 0xffc4dc, 0xf8a8d8]);
    addTrees(spots.autumn, blobGeo, [0xe07a30, 0xd85a28, 0xe8a040, 0xc84a30]);
    addTrees(spots.dead, pineGeo, [0x4a3a4a, 0x3a3040, 0x5a2a5a], 0.9);
    addTrees(spots.ashen, pineGeo, [0x2a2220, 0x3a2a24, 0x4a3020], 0.8);
    // Sylvanor glowing spirit trees (emissive crowns)
    make(spots.spirit, trunkGeo, toon(0xb8c8d8), (sp) => ({ sx: 1.3, sy: 4 * (0.8 + sp[3] * 0.6), ry: sp[3] * 6 }), { shadow: true, kind: 'tree' });
    make(spots.spirit, blobGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), (sp) => { const k = 1.1 + sp[3] * 0.7; return { sx: k, sy: k, ry: sp[3] * 9, y: 2.5 * k, color: [0x50f0d0, 0x80c8ff, 0xc090ff, 0x60ffa0][Math.floor(sp[3] * 4)] }; }, { kind: 'tree' });
    for (const sp of spots.spirit) colliders.addCircle(sp[0], sp[2], 0.9);
    const shroomGeo = mergeSimple([new THREE.CylinderGeometry(0.25, 0.35, 1.4, 6).translate(0, 0.7, 0), new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1).translate(0, 1.3, 0)]);
    make(spots.mushroom, shroomGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), (sp) => ({ sx: 0.8 + sp[3] * 1.4, sy: 0.8 + sp[3] * 1.4, color: [0xff70c0, 0x70e0ff, 0xb080ff][Math.floor(sp[3] * 3)] }), { kind: 'rock' });
    const obGeo = new THREE.ConeGeometry(1, 1, 5); obGeo.translate(0, 0.5, 0);
    make(spots.obsidian, obGeo, toon(0xffffff), (sp) => { const k = 1 + sp[3] * 2.5; return { sx: k * 0.8, sy: k * 4, rz: (sp[3] - 0.5) * 0.5, color: [0x1a1020, 0x2a1030, 0x100810][Math.floor(sp[3] * 3)] }; }, { shadow: true, kind: 'rock' });
    for (const sp of spots.obsidian) colliders.addCircle(sp[0], sp[2], 1 + sp[3]);
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    make(spots.rock, rockGeo, toon(0xffffff), (sp) => { const k = 0.6 + sp[3] * 2.2; return { sx: k, sy: k * 0.7, sz: k * 1.1, rx: sp[3] * 3, ry: sp[3] * 7, y: k * 0.2, color: [0x8a8490, 0x7a7480, 0x9a94a0][Math.floor(sp[3] * 3)] }; }, { shadow: true, receive: true, kind: 'rock' });
    for (const sp of spots.rock) colliders.addCircle(sp[0], sp[2], 0.5 + sp[3] * 1.8);
    const crystalGeo = new THREE.OctahedronGeometry(1, 0);
    make(spots.crystal, crystalGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), (sp) => { const k = 0.6 + sp[3] * 1.5; return { sx: k * 0.5, sy: k * 2, sz: k * 0.5, rz: (sp[3] - 0.5) * 0.6, y: k, color: [0x70e0ff, 0xc080ff, 0xff70c0, 0x80ffc0][Math.floor(sp[3] * 4)] }; }, { kind: 'crystal' });
    const grassGeo = new THREE.ConeGeometry(0.12, 0.7, 3); grassGeo.translate(0, 0.35, 0);
    const grassGeo3 = mergeSimple([0, 1, 2].map((k) => { const g = grassGeo.clone(); g.rotateZ((k - 1) * 0.35); g.translate((k - 1) * 0.12, 0, (k % 2) * 0.1); return g; }));
    this.grass = make(spots.grass, grassGeo3, toon(0xffffff), (sp) => ({ sx: 0.8 + sp[3], sy: 0.6 + sp[3] * 0.9, ry: sp[3] * 6, color: [0x46a050, 0x3a9046, 0x52ad58, 0x5eb862][Math.floor(sp[3] * 4)] }), { kind: 'grass' });
    const flowerGeo = new THREE.IcosahedronGeometry(0.16, 0); flowerGeo.translate(0, 0.45, 0);
    this.flowers = make(spots.flower, flowerGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), (sp) => ({ sx: 1, sy: 1, color: [0xff7ab0, 0xffe060, 0xffffff, 0x9a80ff, 0xff6060][Math.floor(sp[3] * 5)] }), { kind: 'grass' });
    this.applyQuality(quality);
  }
  applyQuality(q) {
    for (const g of this.groups) {
      const f = g.userData.kind === 'grass' ? (q.grass > 0 ? Math.min(1, q.grass / 7000) : 0) : g.userData.kind === 'tree' ? Math.max(q.props, 0.65) : q.props;
      g.count = Math.floor(g.userData.total * f);
      g.visible = g.count > 0;
      if (g.userData.kind === 'tree' || g.userData.kind === 'rock') g.castShadow = q.shadows;
    }
  }
}

export function mergeSimple(geos) {
  let total = 0;
  const parts = geos.map((g) => { const n = g.index ? g.toNonIndexed() : g; total += n.attributes.position.count; return n; });
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}
