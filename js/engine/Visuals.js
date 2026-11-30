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
    name: 'Anime Cel-Shaded', icon: '🌸', desc: 'Modern anime look: ink outlines, rim light, gleaming PBR metal, warm sun & cool sky shadows.',
    family: 'pbr', outline: true, rim: [0xbfd8ff, 0.5], sat: 1.1, contrast: 1.06, tint: [1, 1, 1], detail: 0.75, brush: 0, bump: 0.9, glow: 0, metal: 0.05, rough: 0.6,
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
    this.shaftMat = new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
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
    this.shaftMat.color.set(S.shaftColor);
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
    this.applyWater();
    // grade every other lit material already in the scene (props, capes, water…)
    scene.traverse((o) => { if (o.isMesh || o.isInstancedMesh) for (const m of [].concat(o.material)) if (m && !m.userData.patched && (m.isMeshToonMaterial || m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial)) patchGradeMaterial(m); });
    g.state.settings.artStyle = key; g.state.saveSettings();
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
      const comp = new EffectComposer(R.renderer);
      comp.addPass(new RenderPass(R.scene, R.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.45, 0.8);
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
    if (cd || this._cd) { this._cd = cd; for (const e of g.world.entities) { if (e === pl || !e.rig?.root) continue; const v = !cd || e.pos.distanceToSquared(pl.pos) < cd * cd; if (e.rig.root.visible !== v) e.rig.root.visible = v; } }
    sky.sun.color.multiply(_c.setRGB(...S.sunTint)); sky.sun.intensity *= S.sunMul;
    sky.hemi.intensity *= S.hemiMul;
    if (S.coolShadow) sky.hemi.groundColor.setRGB(...S.coolShadow); else sky.hemi.groundColor.setRGB(0.29, 0.23, 0.16);
    if (this.bloom) this.bloom.strength = this.styleKey === 'neon' ? 0.95 : sky.isNight() ? 0.7 : 0.45;
    // light shafts follow the sun around the player
    const day = sky.sunDir.y > 0.08;
    this.shafts.visible = !!(q.shafts && day && g.mode !== 'title');
    if (this.shafts.visible) {
      const p = g.player.pos, d = sky.sunDir;
      this.shaftMat.opacity = 0.035 * Math.min(1, d.y * 3) * (this.styleKey === 'grimdark' ? 1.6 : 1);
      for (const m of this.shafts.children) {
        m.position.set(p.x + d.x * 150 + m.userData.o.x, p.y + d.y * 150, p.z + d.z * 150 + m.userData.o.z);
        m.quaternion.setFromUnitVectors(_up, _d.copy(d));
        m.rotation.z += Math.sin(elapsed * 0.2 + m.userData.o.x) * 0.02;
      }
    }
  }
}
const _c = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
