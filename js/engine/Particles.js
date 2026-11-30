import * as THREE from 'three';
import { rand } from '../core/utils.js';

// Pooled CPU-simulated GPU-point particle system with multiple sprite shapes.
// shape: 0 soft orb, 1 sparkle/star, 2 ring, 3 shard/diamond, 4 smoke (soft, large)
class ParticlePool {
  constructor(scene, max, blending) {
    this.max = max;
    this.count = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.shape = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.s0 = new Float32Array(max);
    this.s1 = new Float32Array(max);
    this.a0 = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aShape', new THREE.BufferAttribute(this.shape, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.geo = g;
    this.uniforms = { uScale: { value: 400 } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending, vertexColors: true,
      vertexShader: `
        attribute float aSize; attribute float aAlpha; attribute float aShape;
        varying vec3 vCol; varying float vA; varying float vShape;
        uniform float uScale;
        void main(){ vCol = color; vA = aAlpha; vShape = aShape;
          vec4 mv = modelViewMatrix * vec4(position,1.);
          gl_PointSize = clamp(aSize * uScale / -mv.z, 0., 256.);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `
        varying vec3 vCol; varying float vA; varying float vShape;
        void main(){
          vec2 p = gl_PointCoord - 0.5; float d = length(p); float a = 0.;
          if (vShape < 0.5) { a = pow(1. - smoothstep(0., 0.5, d), 1.6); }
          else if (vShape < 1.5) { float cr = max(1. - abs(p.x)*14., 0.) * (1.-abs(p.y)*2.) + max(1. - abs(p.y)*14., 0.) * (1.-abs(p.x)*2.);
            a = clamp(cr + (1. - smoothstep(0., 0.18, d)), 0., 1.); }
          else if (vShape < 2.5) { a = 1. - smoothstep(0.0, 0.08, abs(d - 0.38)); }
          else if (vShape < 3.5) { a = 1. - smoothstep(0.38, 0.46, abs(p.x) + abs(p.y)); }
          else { a = (1. - smoothstep(0.1, 0.5, d)) * 0.6; }
          if (a < 0.01) discard;
          gl_FragColor = vec4(vCol, a * vA);
        }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }
  emit(o) {
    if (this.count >= this.max) return;
    const i = this.count++;
    const i3 = i * 3;
    this.pos[i3] = o.x; this.pos[i3 + 1] = o.y; this.pos[i3 + 2] = o.z;
    this.vel[i3] = o.vx; this.vel[i3 + 1] = o.vy; this.vel[i3 + 2] = o.vz;
    this.col[i3] = o.r; this.col[i3 + 1] = o.g; this.col[i3 + 2] = o.b;
    this.life[i] = this.maxLife[i] = o.life;
    this.grav[i] = o.gravity; this.drag[i] = o.drag;
    this.s0[i] = o.size; this.s1[i] = o.sizeEnd;
    this.a0[i] = o.alpha; this.shape[i] = o.shape;
    this.size[i] = o.size; this.alpha[i] = o.alpha;
  }
  _kill(i) {
    const j = --this.count;
    if (i === j) return;
    const i3 = i * 3, j3 = j * 3;
    for (let k = 0; k < 3; k++) {
      this.pos[i3 + k] = this.pos[j3 + k]; this.vel[i3 + k] = this.vel[j3 + k]; this.col[i3 + k] = this.col[j3 + k];
    }
    this.life[i] = this.life[j]; this.maxLife[i] = this.maxLife[j]; this.grav[i] = this.grav[j]; this.drag[i] = this.drag[j];
    this.s0[i] = this.s0[j]; this.s1[i] = this.s1[j]; this.a0[i] = this.a0[j]; this.shape[i] = this.shape[j];
    this.size[i] = this.size[j]; this.alpha[i] = this.alpha[j];
  }
  update(dt) {
    for (let i = 0; i < this.count; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this._kill(i); i--; continue; }
      const i3 = i * 3;
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i3] *= dr; this.vel[i3 + 1] = this.vel[i3 + 1] * dr - this.grav[i] * dt; this.vel[i3 + 2] *= dr;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const t = 1 - this.life[i] / this.maxLife[i];
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      this.alpha[i] = this.a0[i] * (t < 0.1 ? t * 10 : 1 - (t - 0.1) / 0.9);
    }
    const g = this.geo;
    g.setDrawRange(0, this.count);
    for (const n of ['position', 'color', 'aSize', 'aAlpha', 'aShape']) {
      const a = g.attributes[n]; a.needsUpdate = true;
      a.clearUpdateRanges?.(); a.addUpdateRange?.(0, this.count * a.itemSize);
    }
  }
}

const tmpC = new THREE.Color();
export class Particles {
  constructor(scene, budget = 3000) {
    this.add = new ParticlePool(scene, 8000, THREE.AdditiveBlending);
    this.norm = new ParticlePool(scene, 3000, THREE.NormalBlending);
    this.budget = budget;
  }
  setBudget(b) { this.budget = b; }
  setScale(h) { this.add.uniforms.uScale.value = h * 0.9; this.norm.uniforms.uScale.value = h * 0.9; }
  get total() { return this.add.count + this.norm.count; }
  /**
   * burst({ pos, count, color, color2, speed, spread, up, life, size, sizeEnd, gravity, drag, shape, additive, radius, dir })
   */
  burst(o) {
    const pool = o.additive === false ? this.norm : this.add;
    let count = o.count ?? 12;
    const room = this.budget - this.total;
    if (room <= 0) return;
    if (count > room) count = room;
    const c1 = tmpC.set(o.color ?? 0xffffff);
    const r1 = c1.r, g1 = c1.g, b1 = c1.b;
    let r2 = r1, g2 = g1, b2 = b1;
    if (o.color2 !== undefined) { tmpC.set(o.color2); r2 = tmpC.r; g2 = tmpC.g; b2 = tmpC.b; }
    const sp = o.speed ?? 6, rad = o.radius ?? 0, up = o.up ?? 0, life = o.life ?? 0.6;
    const d = o.dir;
    for (let i = 0; i < count; i++) {
      let vx = rand(-1, 1), vy = rand(-1, 1), vz = rand(-1, 1);
      const l = Math.hypot(vx, vy, vz) || 1; vx /= l; vy /= l; vz /= l;
      let s = sp * rand(0.3, 1);
      if (d) { const spr = o.spread ?? 0.3; vx = d.x + vx * spr; vy = d.y + vy * spr; vz = d.z + vz * spr; }
      const m = Math.random();
      pool.emit({
        x: o.pos.x + vx * rad * Math.random(), y: o.pos.y + vy * rad * Math.random(), z: o.pos.z + vz * rad * Math.random(),
        vx: vx * s, vy: vy * s + up, vz: vz * s,
        r: r1 + (r2 - r1) * m, g: g1 + (g2 - g1) * m, b: b1 + (b2 - b1) * m,
        life: life * rand(0.6, 1.2), gravity: o.gravity ?? 0, drag: o.drag ?? 2,
        size: (o.size ?? 0.6) * rand(0.7, 1.3), sizeEnd: o.sizeEnd ?? 0.05, alpha: o.alpha ?? 1,
        shape: o.shape ?? 0,
      });
    }
  }
  update(dt) { this.add.update(dt); this.norm.update(dt); }
}
