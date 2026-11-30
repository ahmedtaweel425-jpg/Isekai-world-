import * as THREE from 'three';

// Quality presets tuned for 60fps on mobile (low) through desktop (high).
export const QUALITY = {
  low:    { pixelRatio: 0.75, shadows: false, shadowSize: 512,  particles: 1200, props: 0.35, grass: 1400,    outline: false, fogFar: 260, antialias: false },
  medium: { pixelRatio: 1.0,  shadows: true,  shadowSize: 1024, particles: 3000, props: 0.7,  grass: 2500, outline: true,  fogFar: 420, antialias: false },
  high:   { pixelRatio: 2.0,  shadows: true,  shadowSize: 2048, particles: 6000, props: 1.0,  grass: 7000, outline: true,  fogFar: 600, antialias: true },
};

let toonGradient = null;
export function getToonGradient() {
  if (toonGradient) return toonGradient;
  const data = new Uint8Array([70, 70, 70, 255, 150, 150, 150, 255, 210, 210, 210, 255, 255, 255, 255, 255]);
  toonGradient = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  toonGradient.minFilter = toonGradient.magFilter = THREE.NearestFilter;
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
  constructor(canvas, quality = 'medium') {
    this.canvas = canvas;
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
    this.qualityName = name;
    this.q = QUALITY[name];
    const pr = Math.min(window.devicePixelRatio || 1, this.q.pixelRatio);
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = this.q.shadows;
    this.scene.fog.far = this.q.fogFar;
    this.scene.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => (m.needsUpdate = true)); } });
    this.resize();
    for (const fn of this.listeners) fn(this.q, name);
  }
  onQuality(fn) { this.listeners.push(fn); }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 75 : 62;
    this.camera.updateProjectionMatrix();
  }
  render() { this.renderer.render(this.scene, this.camera); }
}
