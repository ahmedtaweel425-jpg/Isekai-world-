import * as THREE from 'three';
import { rand } from '../core/utils.js';

const GEO = {
  ring: new THREE.RingGeometry(0.85, 1, 48),
  sphere: new THREE.SphereGeometry(1, 20, 14),
  disc: new THREE.CircleGeometry(1, 40),
};
GEO.ring.rotateX(-Math.PI / 2);
GEO.disc.rotateX(-Math.PI / 2);
export { GEO };

// Transient effects, time control (hit-stop / slow motion), floating damage numbers, telegraphs.
export class FX {
  constructor(scene, camera, rig) {
    this.scene = scene; this.camera = camera; this.rig = rig;
    this.items = [];
    this.hitStopT = 0; this.hitStopScale = 0.05;
    this.slowT = 0; this.slowScale = 1;
    this.numbers = [];
    this.numLayer = document.createElement('div');
    this.numLayer.className = 'passthrough';
    document.getElementById('ui-root').appendChild(this.numLayer);
    this.pool = [];
    for (let i = 0; i < 48; i++) {
      const d = document.createElement('div'); d.className = 'dmg'; d.style.display = 'none';
      this.numLayer.appendChild(d); this.pool.push(d);
    }
    this._v = new THREE.Vector3();
  }
  hitStop(dur = 0.06, scale = 0.04) { this.hitStopT = Math.max(this.hitStopT, dur); this.hitStopScale = scale; }
  slowMo(dur = 0.6, scale = 0.3) { this.slowT = Math.max(this.slowT, dur); this.slowScale = scale; }
  timeScale(rdt) {
    let s = 1;
    if (this.hitStopT > 0) { this.hitStopT -= rdt; s = Math.min(s, this.hitStopScale); }
    if (this.slowT > 0) { this.slowT -= rdt; s = Math.min(s, this.slowScale); }
    return s;
  }

  spawn(obj, life, update, opts = {}) {
    this.scene.add(obj);
    const it = { obj, life, t: 0, update, keepGeo: opts.keepGeo ?? true };
    this.items.push(it);
    return it;
  }
  ring(pos, color, radius = 4, life = 0.5, opts = {}) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(GEO.ring, m);
    mesh.position.copy(pos); mesh.position.y += opts.y ?? 0.15;
    const r0 = opts.r0 ?? 0.3;
    return this.spawn(mesh, life, (t) => { const k = r0 + (radius - r0) * (1 - Math.pow(1 - t, 3)); mesh.scale.set(k, 1, k); m.opacity = (1 - t) * (opts.alpha ?? 1); });
  }
  flash(pos, color, radius = 2, life = 0.3) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const mesh = new THREE.Mesh(GEO.sphere, m);
    mesh.position.copy(pos);
    return this.spawn(mesh, life, (t) => { const k = radius * (0.4 + t * 0.8); mesh.scale.setScalar(k); m.opacity = (1 - t) * 0.9; });
  }
  pillar(pos, color, radius = 1.5, height = 30, life = 0.6) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const g = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true); g.translate(0, 0.5, 0);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.copy(pos);
    return this.spawn(mesh, life, (t) => { mesh.scale.set(radius * (1 - t * 0.7), height, radius * (1 - t * 0.7)); m.opacity = 1 - t; }, { keepGeo: false });
  }
  telegraph(pos, radius, dur, color = 0xff2040) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending });
    const g = new THREE.Group();
    const disc = new THREE.Mesh(GEO.disc, m);
    const rm = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(GEO.ring, rm);
    g.add(disc, ring); g.position.copy(pos); g.position.y += 0.12;
    g.scale.setScalar(radius);
    disc.scale.setScalar(0.01);
    return this.spawn(g, dur, (t) => { disc.scale.setScalar(Math.max(0.01, t)); rm.opacity = 0.5 + 0.5 * Math.sin(t * 30); });
  }
  remove(it) { it.life = 0; }

  damageNumber(pos, text, opts = {}) {
    const d = this.pool.find((p) => p.style.display === 'none');
    if (!d) return;
    d.textContent = text;
    d.className = 'dmg' + (opts.crit ? ' crit' : '') + (opts.heal ? ' heal' : '');
    d.style.color = opts.color || '';
    d.style.display = 'block';
    this.numbers.push({ d, p: pos.clone().add(new THREE.Vector3(rand(-0.6, 0.6), 0.5, rand(-0.6, 0.6))), vy: 2.6, life: 0.95, t: 0 });
  }

  update(dt, rdt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      const k = Math.min(1, it.t / it.life);
      if (it.update) it.update(k, dt, it.obj);
      if (k >= 1) {
        this.scene.remove(it.obj);
        it.obj.traverse((o) => {
          if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
          if (!it.keepGeo && o.geometry) o.geometry.dispose();
        });
        this.items.splice(i, 1);
      }
    }
    const w = window.innerWidth, h = window.innerHeight;
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i];
      n.t += rdt; n.p.y += n.vy * rdt; n.vy *= 0.96;
      if (n.t >= n.life) { n.d.style.display = 'none'; this.numbers.splice(i, 1); continue; }
      const v = this._v.copy(n.p).project(this.camera);
      if (v.z > 1) { n.d.style.opacity = 0; continue; }
      const sc = n.t < 0.12 ? 1.6 - n.t * 5 : 1;
      n.d.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%,-50%) scale(${sc})`;
      n.d.style.left = '0px'; n.d.style.top = '0px';
      n.d.style.opacity = String(1 - Math.max(0, (n.t - 0.6) / 0.35));
    }
  }
}
