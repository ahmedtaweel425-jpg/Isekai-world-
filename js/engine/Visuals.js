import * as THREE from 'three';
import { U, setDetailResolution, getMaterialFamily, patchGradeMaterial, patchWaterMaterial } from './Textures.js';
import { SHARED } from '../character/CharacterBuilder.js';
import { bus } from '../core/EventBus.js';

// ================================================================================================
// World visual art styles. Each style really switches shading family (cel toon vs PBR),
// lighting, fog, sky tint, outlines, rim light, bump strength, brush strokes and glow.
// ================================================================================================
export const ART_STYLES = {
  anime: {
    name: 'Anime Cel-Shaded', icon: '🌸', desc: 'Smooth cel-shaded ramps, thin ink outlines, rim light, gleaming metal, warm sun & cool sky shadows.',
    family: 'toon', outline: true, rim: [0xbfd8ff, 0.5], sat: 1.04, contrast: 1.05, tint: [1, 1, 1], detail: 0.75, brush: 0, bump: 0.9, glow: 0, metal: 0.05, rough: 0.6,
    exposure: 1.12, fogMul: 1, fogTint: [1, 1, 1], sunTint: [1.12, 1.0, 0.86], sunMul: 1.05, hemiMul: 1.15, skyTint: [1.04, 1.04, 1.1], shaftColor: 0xfff2c8, coolShadow: [0.32, 0.4, 0.62],
  },
  realistic: {
    name: 'Dark Fantasy Realistic', icon: '🗡', desc: 'PBR stone/metal/skin roughness and bump detail, natural sun, atmospheric fog.',
    family: 'pbr', outline: false, rim: [0xffffff, 0.05], sat: 0.88, contrast: 1.12, tint: [1, 0.97, 0.93], detail: 1, brush: 0, bump: 1.6, glow: 0, metal: 0.15, rough: 0.6,
    exposure: 0.95, fogMul: 0.7, fogTint: [0.86, 0.86, 0.84], sunTint: [1, 0.95, 0.86], sunMul: 1.15, hemiMul: 0.85, skyTint: [0.9, 0.92, 0.95], shaftColor: 0xfff0d8,
  },
  painterly: {
    name: 'Painterly Mythic', icon: '🎨', desc: 'Hand-painted brushstroke textures and warm golden-hour light.',
    family: 'toon', outline: false, rim: [0xffd8a0, 0.32], sat: 1.08, contrast: 0.95, tint: [1.08, 0.98, 0.84], detail: 0.7, brush: 1, bump: 0, glow: 0,
    exposure: 1.05, fogMul: 0.85, fogTint: [1.1, 0.95, 0.78], sunTint: [1.18, 0.92, 0.7], sunMul: 1.05, hemiMul: 1, skyTint: [1.15, 0.95, 0.8], shaftColor: 0xffc070,
  },
  grimdark: {
    name: 'Grimdark Gothic', icon: '🦇', desc: 'High-contrast moody light, heavy mist, sharp metallic glints.',
    family: 'pbr', outline: false, rim: [0x9fb0d0, 0.18], sat: 0.55, contrast: 1.35, tint: [0.9, 0.93, 1.0], detail: 1, brush: 0, bump: 2.2, glow: 0, metal: 0.5, rough: 0.35,
    exposure: 0.85, fogMul: 0.38, fogTint: [0.45, 0.47, 0.52], sunTint: [0.85, 0.9, 1.05], sunMul: 1.25, hemiMul: 0.55, skyTint: [0.5, 0.52, 0.58], shaftColor: 0xc8d8ff,
  },
  neon: {
    name: 'Aether Neon Fantasy', icon: '💠', desc: 'Intense magical emissive glow and crystal reflections.',
    family: 'toon', outline: true, rim: [0xb070ff, 0.9], sat: 1.35, contrast: 1.1, tint: [0.95, 0.92, 1.08], detail: 0.55, brush: 0, bump: 0, glow: 0.35,
    exposure: 1.0, fogMul: 0.9, fogTint: [0.7, 0.6, 1.1], sunTint: [0.8, 0.85, 1.2], sunMul: 0.85, hemiMul: 1.1, skyTint: [0.75, 0.6, 1.15], shaftColor: 0xb080ff,
  },
};
export const STYLE_KEYS = Object.keys(ART_STYLES);

export class Visuals {
  constructor(game) {
    this.game = game;
    this.styleKey = null;
    this.q = null;
    this._env = null;
    // god-ray shafts (Sovereign's Vision and above)
    this.shafts = new THREE.Group();
    const sg = new THREE.CylinderGeometry(0.6, 7, 260, 10, 1, true); sg.translate(0, -130, 0);
    // soft volumetric-style beams: bright in the middle of each shaft, fading at its edges and toward the ground
    this.shaftMat = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(0xfff2c8) }, opacity: { value: 0.03 } },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = uv.y; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 color; uniform float opacity; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vV))), 3.0); float len = smoothstep(0.0, 0.55, vY) * (1.0 - smoothstep(0.85, 1.0, vY)); gl_FragColor = vec4(color * edge * len * opacity, 1.0); }',
    });
    for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(sg, this.shaftMat); m.userData.o = new THREE.Vector3((i - 3) * 9, 0, ((i * 37) % 11) - 5); m.frustumCulled = false; this.shafts.add(m); }
    this.shafts.visible = false;
    game.renderer.scene.add(this.shafts);
    this.patchProps();
  }
  get style() { return ART_STYLES[this.styleKey] || ART_STYLES.anime; }

  // Simple sky-gradient environment map: PBR reflections & water reflections without image files.
  env() {
    if (this._env) return this._env;
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#3a6ed8'); gr.addColorStop(0.45, '#bcd8ff'); gr.addColorStop(0.5, '#e8e0d0'); gr.addColorStop(0.56, '#6a7a58'); gr.addColorStop(1, '#2a2a24');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    const tex = new THREE.CanvasTexture(c); tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(this.game.renderer.renderer);
    this._env = { equirect: tex, pmrem: pm.fromEquirectangular(tex).texture };
    pm.dispose();
    return this._env;
  }
  patchProps() {
    const P = this.game.props;
    for (const grp of P?.groups || []) {
      const sway = grp.userData.kind === 'grass' || grp.userData.kind === 'tree';
      for (const m of [].concat(grp.material)) patchGradeMaterial(m, sway);
    }
    const w = this.game.terrain?.water; if (w) patchWaterMaterial(w.material);
  }

  applyStyle(key) {
    if (!ART_STYLES[key]) key = 'anime';
    const S = ART_STYLES[key], g = this.game, scene = g.renderer.scene;
    const prevFam = SHARED.family || 'toon';
    this.styleKey = key;
    U.uSat.value = S.sat; U.uContrast.value = S.contrast; U.uTint.value.setRGB(...S.tint);
    U.uRim.value.set(S.rim[0]).multiplyScalar(S.rim[1]);
    U.uDetail.value = S.detail; U.uBrush.value = S.brush; U.uBump.value = S.bump; U.uGlow.value = S.glow;
    g.renderer.renderer.toneMappingExposure = S.exposure;
    this.shaftMat.uniforms.color.value.set(S.shaftColor);
    // shading family swap (toon ↔ PBR) for characters, buildings and terrain
    if (S.family === 'pbr') {
      const f = getMaterialFamily('pbr');
      f.char.metalness = S.metal ?? 0.18; f.char.roughness = S.rough ?? 0.55;
      f.struct.metalness = (S.metal ?? 0.1) * 0.25; f.struct.roughness = Math.min(0.95, (S.rough ?? 0.6) + 0.25);
      scene.environment = this.env().pmrem;
      for (const m of [f.char, f.struct, f.terrain]) m.envMapIntensity = key === 'grimdark' ? 0.7 : key === 'anime' ? 0.6 : 0.45;
      f.terrain.envMapIntensity = 0.25;
    } else scene.environment = null;
    if (prevFam !== S.family || !SHARED.toon) {
      const from = getMaterialFamily(prevFam), to = getMaterialFamily(S.family);
      const map = new Map([[from.char, to.char], [from.struct, to.struct], [from.terrain, to.terrain]]);
      scene.traverse((o) => { if (o.isMesh && map.has(o.material)) o.material = map.get(o.material); });
      SHARED.family = S.family;
      if (SHARED.toon) { SHARED.toon = to.char; SHARED.struct = to.struct; }
    }
    if (SHARED.outline) SHARED.outline.visible = S.outline;
    this.archOutlines();
    this.applyWater();
    // grade every other lit material already in the scene (props, capes, water…)
    scene.traverse((o) => { if (o.isMesh || o.isInstancedMesh) for (const m of [].concat(o.material)) if (m && !m.userData.patched && (m.isMeshToonMaterial || m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial)) patchGradeMaterial(m); });
    g.state.settings.artStyle = key; g.state.saveSettings();
  }

  // thin ink outlines on architecture (Noble's Clarity tier and up — they double the buildings' draw calls)
  archOutlines() {
    const S = this.style, q = this.q || this.game.renderer.q;
    if (!SHARED.outlineArch && SHARED.outline) { SHARED.outlineArch = SHARED.outline.clone(); SHARED.outlineArch.uniforms.thickness.value = 0.05; }
    if (SHARED.outlineArch) SHARED.outlineArch.visible = !!(S.outline && q.archOutline);
  }
  applyWater() {
    const w = this.game.terrain?.water, q = this.q; if (!w || !q) return;
    const m = w.material;
    if (q.water >= 2) { m.envMap = this.env().equirect; m.combine = THREE.MixOperation; m.reflectivity = q.water >= 3 ? 0.62 : 0.45; m.shininess = 120; }
    else { m.envMap = null; m.shininess = q.water ? 90 : 20; m.specular?.set(q.water ? 0xffffff : 0x445566); }
    m.needsUpdate = true;
  }

  async applyTier(q) {
    this.q = q;
    const g = this.game;
    setDetailResolution(q.texRes);
    U.uSway.value = q.sway;
    const sun = g.sky?.sun;
    if (sun) { const c = sun.shadow.camera, r = q.shadowFar; c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.far = r * 5; c.updateProjectionMatrix(); }
    this.applyWater();
    this.archOutlines();
    if (q.grassField && !this.grass) this.grass = new GrassField(this.game, q.grassField);
    else if (!q.grassField && this.grass) { this.grass.dispose(); this.grass = null; }
    if (q.bloom) await this.enableBloom(); else this.disableBloom();
  }
  async enableBloom() {
    const R = this.game.renderer;
    if (R.composer) return;
    try {
      // bundled copy first (works offline), CDN as a fallback
      const load = (f) => import(new URL(`../../vendor/jsm/postprocessing/${f}`, import.meta.url).href)
        .catch(() => import(`https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/${f}`));
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all(
        ['EffectComposer.js', 'RenderPass.js', 'UnrealBloomPass.js', 'OutputPass.js'].map(load));
      if (!this.q?.bloom) return;
      const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 });   // keep anti-aliasing with post-processing
      const comp = new EffectComposer(R.renderer, rt);
      comp.addPass(new RenderPass(R.scene, R.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.35, 0.93);
      comp.addPass(this.bloom);
      comp.addPass(new OutputPass());
      comp.setSize(innerWidth, innerHeight);
      R.composer = comp;
    } catch (e) {
      bus.emit('toast', { text: '✨ Bloom could not start on this device — skipped.' });
    }
  }
  disableBloom() { const R = this.game.renderer; if (R.composer) { R.composer.dispose?.(); R.composer = null; } }

  // Runs after the day/night sky each frame, layering the style's lighting on top.
  update(dt, elapsed) {
    const g = this.game, S = this.style, sky = g.sky, fog = g.renderer.scene.fog;
    U.uTime.value = elapsed;
    if (!sky) return;
    if (this.grass && g.mode !== 'title') this.grass.update(g.mode === 'play' ? 3 : 100);
    sky.uniforms.top.value.multiply(_c.setRGB(...S.skyTint));
    sky.uniforms.horizon.value.multiply(_c.setRGB(...S.skyTint));
    fog.color.multiply(_c.setRGB(...S.fogTint));
    const q = this.q || g.renderer.q;
    const mist = g.expansion?.weatherFog ?? 1;
    fog.far = q.fogFar * S.fogMul * mist; fog.near = Math.min(60, fog.far * 0.2) * S.fogMul;
    // nothing past the fog can be seen, so don't draw it: the camera's far plane follows the fog
    const cam = g.renderer.camera, far = Math.max(260, fog.far * 1.12);
    if (Math.abs(cam.far - far) > far * 0.04) { cam.far = far; cam.updateProjectionMatrix(); }
    sky.dome.scale.setScalar(Math.min(1, (far * 0.92) / 1500));
    // character draw distance on the lighter tiers (each character is ~20 draw calls)
    const cd = q.charDist || 0, pl = g.player;
    if (cd || this._cd) {
      this._cd = cd;
      // Mobile Lite also caps how many neutral townsfolk are drawn at once (nearest first);
      // rival adventurer parties count as townsfolk; enemies, bosses and party members are always shown.
      const cap = q.npcMax || 0;
      if (cap && (this._npcT = (this._npcT || 0) - 1) <= 0) {
        this._npcT = 15;
        const amb = (e) => e.team === 'neutral' || e.kind === 'rival' || e.kind === 'gateguard';
        const near = g.world.entities.filter((e) => amb(e) && e.rig?.root && e.pos.distanceToSquared(pl.pos) < cd * cd).sort((a, b) => a.pos.distanceToSquared(pl.pos) - b.pos.distanceToSquared(pl.pos));
        // townsfolk clear the streets while a boss fights nearby (frees the budget for the battle)
        const boss = g.world.entities.some((e) => e.isBoss && e.alive && e.team === 'enemy' && e.pos.distanceToSquared(pl.pos) < 6400);
        this._npcShow = new Set(boss ? [] : near.slice(0, cap));
      }
      for (const e of g.world.entities) {
        if (e === pl || !e.rig?.root) continue;
        let v = !cd || e.pos.distanceToSquared(pl.pos) < cd * cd;
        if (v && cap && (e.team === 'neutral' || e.kind === 'rival' || e.kind === 'gateguard') && this._npcShow && !this._npcShow.has(e)) v = false;
        if (e.rig.root.visible !== v) e.rig.root.visible = v;
      }
    }
    // Mobile Lite: small and mid-sized props/buildings fade out sooner than the fog (draw-call budget)
    if (q.propCull && (this._pcT = (this._pcT || 0) - 1) <= 0) { this._pcT = 20; this.cullProps(q.propCull); }
    sky.sun.color.multiply(_c.setRGB(...S.sunTint)); sky.sun.intensity *= S.sunMul;
    sky.hemi.intensity *= S.hemiMul;
    if (S.coolShadow) sky.hemi.groundColor.setRGB(...S.coolShadow); else sky.hemi.groundColor.setRGB(0.29, 0.23, 0.16);
    if (this.bloom) { this.bloom.strength = this.styleKey === 'neon' ? 0.6 : sky.isNight() ? 0.38 : 0.2; this.bloom.threshold = this.styleKey === 'neon' ? 0.8 : 0.93; }
    // light shafts follow the sun around the player
    const day = sky.sunDir.y > 0.08;
    this.shafts.visible = !!(q.shafts && day && g.mode !== 'title');
    if (this.shafts.visible) {
      const p = g.player.pos, d = sky.sunDir;
      this.shaftMat.uniforms.opacity.value = 0.15 * Math.min(1, d.y * 3) * (this.styleKey === 'grimdark' ? 1.5 : 1);
      for (const m of this.shafts.children) {
        m.position.set(p.x + d.x * 150 + m.userData.o.x, p.y + d.y * 150, p.z + d.z * 150 + m.userData.o.z);
        m.quaternion.setFromUnitVectors(_up, _d.copy(d));
        m.rotation.z += Math.sin(elapsed * 0.2 + m.userData.o.x) * 0.02;
      }
    }
  }
}
const _c = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
// Distance-cull baked MeshKit props by size. Only objects this pass hid are ever re-shown, so
// visibility set by other systems (realms, ships, events) is left alone.
Visuals.prototype.cullProps = function (dists) {
  const g = this.game, p = g.player.pos, R = (this._pcR ||= new WeakMap()), H = (this._pcH ||= new WeakSet());
  for (const o of g.renderer.scene.children) {
    if (!o.userData.joint || o.isInstancedMesh) continue;
    let r = R.get(o);
    if (r === undefined) { _box.setFromObject(o); r = _box.isEmpty() ? 99 : _box.getBoundingSphere(_sph).radius; R.set(o, r); }
    const lim = r < 3 ? dists[0] : r < 6 ? dists[1] : r < 12 ? dists[2] : 0;
    if (!lim) continue;
    const far = (o.position.x - p.x) ** 2 + (o.position.z - p.z) ** 2 > lim * lim;
    if (far && o.visible) { o.visible = false; H.add(o); } else if (!far && !o.visible && H.has(o)) { o.visible = true; H.delete(o); }
  }
};
const _box = new THREE.Box3(), _sph = new THREE.Sphere();

// ================================================================================================
// PC Ultra: dense swaying grass carpet (up to 40,000 instanced blades) recycled in tiles around the
// player, so the meadow follows you everywhere at a fixed cost.
// ================================================================================================
export class GrassField {
  constructor(game, count) {
    this.game = game;
    this.T = 14; this.N = 10;                                    // 10×10 tiles of 14 m
    this.per = Math.floor(count / (this.N * this.N));
    const geo = new THREE.BufferGeometry();
    // one blade = two crossed tapered quads
    const v = [], w = 0.045, h = 1;
    for (const a of [0, Math.PI / 2]) { const c = Math.cos(a) * w, s = Math.sin(a) * w; v.push(-c, 0, -s, c, 0, s, 0, h, 0); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.computeVertexNormals();
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(18).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    patchGradeMaterial(mat, true);
    this.mesh = new THREE.InstancedMesh(geo, mat, this.per * this.N * this.N);
    this.mesh.frustumCulled = false; this.mesh.count = this.mesh.instanceMatrix.count;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const hide = new THREE.Matrix4().makeScale(0, 0, 0), col = new THREE.Color(0x3f9a4a);
    for (let i = 0; i < this.mesh.count; i++) { this.mesh.setMatrixAt(i, hide); this.mesh.setColorAt(i, col); }
    game.renderer.scene.add(this.mesh);
    this.slots = new Array(this.N * this.N).fill(null);           // slot -> tile key
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.p = new THREE.Vector3(); this.c = new THREE.Color();
  }
  fillTile(slot, tx, tz) {
    const g = this.game, T = this.T, base = slot * this.per, terr = g.terrain;
    let seed = (tx * 73856093) ^ (tz * 19349663);
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < this.per; i++) {
      const x = tx * T + rnd() * T, z = tz * T + rnd() * T, y = terr.getHeight(x, z), r = rnd();
      const ok = y > 1.4 && (!g.planet || g.planet.biomeAt(x, z) !== 'ocean') && Math.abs(terr.getHeight(x + 1, z) - y) < 0.9;
      if (!ok) { this.mesh.setMatrixAt(base + i, this.m4.makeScale(0, 0, 0)); continue; }
      const hh = 0.28 + r * 0.42;
      this.m4.compose(this.p.set(x, y - 0.04, z), this.q.setFromAxisAngle(_up, r * 6.28), this.s.set(1 + r * 0.6, hh, 1 + r * 0.6));
      this.mesh.setMatrixAt(base + i, this.m4);
      this.mesh.setColorAt(base + i, this.c.setHex([0x5ab85a, 0x4ca852, 0x68c262, 0x56b04e, 0x76c868][Math.floor(r * 5)]));
    }
  }
  update(budget = 3) {
    const g = this.game, p = g.player.pos, T = this.T, N = this.N;
    this.mesh.visible = !g.dungeon.active && p.y < 300;
    if (!this.mesh.visible) return;
    const cx = Math.floor(p.x / T), cz = Math.floor(p.z / T), h = N / 2;
    const want = new Map();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) want.set(`${cx - h + i},${cz - h + j}`, [cx - h + i, cz - h + j]);
    const free = [];
    this.slots.forEach((k, s) => { if (!k || !want.has(k)) free.push(s); else want.delete(k); });
    let n = 0;
    for (const [k, [tx, tz]] of want) { if (n++ >= budget || !free.length) break; const s = free.pop(); this.slots[s] = k; this.fillTile(s, tx, tz); }
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); }
}
