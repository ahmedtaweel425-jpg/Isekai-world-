import * as THREE from 'three';

// Graphics tiers. Each one changes texture resolution, terrain & model mesh density, shadows,
// draw distance, water reflections, particles, foliage and post-processing.
export const TIER_KEYS = ['mortal', 'adventurer', 'noble', 'sovereign', 'god'];
export const TIER_INFO = {
  mortal: { name: "Mortal Sight", desc: 'Fastest. Flat quick lighting, no heavy shadows, short view.' },
  adventurer: { name: "Adventurer's Gaze", desc: 'Balanced textures, basic shadows, standard draw distance.' },
  noble: { name: "Noble's Clarity", desc: 'High-res bump/roughness detail, soft shadows, sky-reflecting water.' },
  sovereign: { name: "Sovereign's Vision", desc: 'High-poly characters & dragons, light shafts, 2× magic particles, far shadows.' },
  god: { name: 'God-Tier Omniscience', desc: 'Max texture resolution, Bloom post-processing, dense swaying foliage, max view distance.' },
};
export const QUALITY = {
  mortal:     { pixelRatio: 0.7,  shadows: false, shadowSize: 512,  shadowFar: 60,  particles: 1000,  particleMul: 0.35, props: 0.35, grass: 1000,  outline: false, fogFar: 240, antialias: false, texRes: 256,  water: 0, shafts: false, bloom: false, sway: 0,   terrainRes: 220, meshDetail: 0, charDist: 55, archOutline: false, maxEnemies: 12 },
  adventurer: { pixelRatio: 0.9,  shadows: true,  shadowSize: 1024, shadowFar: 70,  particles: 2400,  particleMul: 0.7,  props: 0.6,  grass: 2600,  outline: true,  fogFar: 380, antialias: false, texRes: 512,  water: 1, shafts: false, bloom: false, sway: 0,   terrainRes: 280, meshDetail: 1, charDist: 95, archOutline: false, maxEnemies: 20 },
  noble:      { pixelRatio: 1.25, shadows: true,  shadowSize: 2048, shadowFar: 90,  particles: 4000,  particleMul: 1,    props: 0.85, grass: 5000,  outline: true,  fogFar: 520, antialias: true,  texRes: 1024, water: 2, shafts: false, bloom: false, sway: 0.4, terrainRes: 320, meshDetail: 1, charDist: 150, archOutline: true, maxEnemies: 26 },
  sovereign:  { pixelRatio: 1.6,  shadows: true,  shadowSize: 2048, shadowFar: 140, particles: 8000,  particleMul: 2,    props: 1.0,  grass: 7000,  outline: true,  fogFar: 720, antialias: true,  texRes: 1024, water: 2, shafts: true,  bloom: false, sway: 0.6, terrainRes: 360, meshDetail: 2, charDist: 0, archOutline: true, maxEnemies: 30 },
  god:        { pixelRatio: 2.0,  shadows: true,  shadowSize: 4096, shadowFar: 180, particles: 10000, particleMul: 2,    props: 1.0,  grass: 7000,  outline: true,  fogFar: 980, antialias: true,  texRes: 1024, water: 3, shafts: true,  bloom: true,  sway: 1,   terrainRes: 420, meshDetail: 3, charDist: 0, archOutline: true, maxEnemies: 34 },
};
const ALIAS = { low: 'mortal', medium: 'adventurer', high: 'noble' };
export const normTier = (n) => ALIAS[n] || (QUALITY[n] ? n : 'adventurer');
// Model mesh density is fixed when the page loads (geometry is shared), so read the saved tier early.
export const BOOT_TIER = (() => { try { const e = new URLSearchParams(location.search).get('edition'); if (e === 'pc') return 'god'; if (e === 'mobile') return 'adventurer'; return normTier(JSON.parse(localStorage.getItem('isekai-chronicles-settings-v1'))?.quality || (matchMedia('(pointer: coarse)').matches ? 'mortal' : 'adventurer')); } catch { return 'adventurer'; } })();

let toonGradient = null;
export function getToonGradient() {
  if (toonGradient) return toonGradient;
  // smooth anime cel ramp: 4 tone bands with short soft transitions between them (linear-filtered texels)
  const tones = [92, 92, 92, 150, 150, 150, 208, 208, 208, 246, 246, 255];
  const data = new Uint8Array(tones.length * 4); tones.forEach((v, i) => data.set([v, v, v, 255], i * 4));
  toonGradient = new THREE.DataTexture(data, tones.length, 1, THREE.RGBAFormat);
  toonGradient.minFilter = toonGradient.magFilter = THREE.LinearFilter; toonGradient.generateMipmaps = false;
  toonGradient.needsUpdate = true;
  return toonGradient;
}

const matCache = new Map();
export function toonMat(color, opts = {}) {
  const key = color + '|' + JSON.stringify(opts);
  if (matCache.has(key) && !opts.unique) return matCache.get(key);
  const m = new THREE.MeshToonMaterial({ color, gradientMap: getToonGradient(), ...opts });
  delete m.unique;
  if (!opts.unique) matCache.set(key, m);
  return m;
}

export class Renderer {
  constructor(canvas, quality = 'adventurer', edition = null) {
    this.canvas = canvas;
    this.edition = edition; this.overlay = edition?.overlay || null; this.dprCap = edition?.dprCap || 0;
    quality = normTier(quality);
    this.qualityName = quality;
    this.q = QUALITY[quality];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x9fc4ff, 60, this.q.fogFar);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 2200);
    this.listeners = [];
    this.applyQuality(quality);
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }
  applyQuality(name) {
    name = normTier(name);
    this.qualityName = name;
    this.q = Object.assign({}, QUALITY[name], this.overlay || {});      // edition overrides (Mobile Lite / PC Ultra)
    const pr = Math.min(window.devicePixelRatio || 1, this.dprCap || this.q.pixelRatio) * (this.resScale || 1);
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = this.q.shadows;
    this.scene.fog.far = this.q.fogFar;
    this.scene.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => (m.needsUpdate = true)); } });
    this.resize();
    for (const fn of this.listeners) fn(this.q, name);
  }
  // Dynamic resolution: the cheapest way to win frames on weak phones (no material rebuilds, nothing disappears).
  setResScale(k) {
    this.resScale = k;
    const pr = Math.min(window.devicePixelRatio || 1, this.dprCap || this.q.pixelRatio) * k;
    this.renderer.setPixelRatio(pr); this.composer?.setPixelRatio(pr);
    this.resize();
  }
  onQuality(fn) { this.listeners.push(fn); }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 75 : 62;
    this.camera.updateProjectionMatrix();
  }
  render() { if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); }
}
