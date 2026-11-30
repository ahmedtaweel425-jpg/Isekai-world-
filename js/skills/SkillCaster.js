import * as THREE from 'three';
import { ELEMENTS, FORMS } from './Elements.js';
import { rand, clamp, TAU, pick } from '../core/utils.js';

// ------------------------------------------------------------------------------------------------
// Procedural element shader: 16 distinct animated patterns selected by `style`.
// ------------------------------------------------------------------------------------------------
const ELEMENT_VERT = `
  varying vec2 vUv; varying vec3 vN; varying vec3 vP;
  void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vP = mv.xyz; gl_Position = projectionMatrix * mv; }`;
const ELEMENT_FRAG = `
  uniform vec3 c1; uniform vec3 c2; uniform float time; uniform float opacity; uniform float style; uniform float rimPow;
  varying vec2 vUv; varying vec3 vN; varying vec3 vP;
  float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x), mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*n2(p); p*=2.1; a*=.5; } return s; }
  float cell(vec2 p){ vec2 i=floor(p), f=fract(p); float d=1.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=vec2(h1(i+g), h1(i+g+7.3)); d=min(d, length(g+o-f)); } return d; }
  void main(){
    vec2 uv = vUv; float t = time; float f = 0.;
    if (style < 0.5) { f = fbm(uv*vec2(5.,3.) - vec2(0., t*2.5)); f = smoothstep(0.25, 0.9, f + (1.-uv.y)*0.25); }
    else if (style < 1.5) { float c = cell(uv*7. + t*0.2); f = 1. - smoothstep(0.0, 0.45, c) + pow(n2(uv*40. + t*3.), 12.)*2.; f = clamp(f*0.8 + 0.25, 0., 1.); }
    else if (style < 2.5) { float l = abs(sin(uv.x*14. + fbm(uv*6. + t*8.)*7.)); f = pow(1. - l, 6.) * 1.6 + 0.15; }
    else if (style < 3.5) { vec2 q = uv - 0.5; float a = atan(q.y,q.x); float r = length(q); f = fbm(vec2(a*2. + r*8. - t*2., r*6.)); f = smoothstep(0.3, 0.8, f) * 0.9 + 0.1; }
    else if (style < 4.5) { float r = length(uv-0.5); f = 0.5 + 0.5*sin(r*40. + t*8.); f = pow(f, 3.) * 0.8 + 0.2; }
    else if (style < 5.5) { vec2 g = abs(fract(uv*vec2(10.,6.) + vec2(t*0.4, 0.)) - 0.5); f = 1. - smoothstep(0.0, 0.06, min(g.x,g.y)); f = f*0.9 + step(0.96, h1(floor(uv*12.) + floor(t*6.)))*0.8 + 0.15; }
    else if (style < 6.5) { vec2 q = uv - 0.5; float a = atan(q.y,q.x); float r = length(q); f = step(0.92, fract(a/6.283*12. + t*0.3)) + smoothstep(0.02,0.0,abs(fract(r*6. - t*0.5)-0.5)-0.02); f = clamp(f*0.8 + 0.25, 0., 1.); }
    else if (style < 7.5) { vec2 q = uv - 0.5; float a = atan(q.y,q.x); f = pow(abs(sin(a*8. + t*1.5)), 8.) * 0.7 + 0.45 + 0.2*sin(t*6.); }
    else if (style < 8.5) { f = fbm(uv*vec2(3.,6.) + vec2(t*0.3, -t*1.2)); f = smoothstep(0.35, 0.75, f) * 0.9 + 0.1; }
    else if (style < 9.5) { f = fbm(uv*4. + vec2(t*0.5, t*0.8)); f = smoothstep(0.2, 0.9, f) * 0.85; }
    else if (style < 10.5) { f = pow(abs(sin(uv.y*18. + fbm(uv*vec2(2.,8.) + vec2(-t*4.,0.))*4.)), 10.) + 0.15; }
    else if (style < 11.5) { float c = cell(uv*6.); f = smoothstep(0.08, 0.0, abs(c - 0.45)) * 1.2 + fbm(uv*8.)*0.35; }
    else if (style < 12.5) { f = fbm(uv*6. + vec2(sin(t*3.), cos(t*2.))*0.6); f = f*f*1.8 + 0.1; }
    else if (style < 13.5) { f = smoothstep(0.45, 0.8, fbm(uv*vec2(3.,5.) + vec2(0., -t*1.5))) + 0.1; }
    else if (style < 14.5) { vec2 b = floor(uv*vec2(8.,14.)); f = step(0.55, h1(b + floor(t*10.))) * 0.9 + 0.1; }
    else { float c = cell(uv*5. + vec2(0., t*0.3)); f = smoothstep(0.05, 0.0, abs(c-0.35)) + fbm(uv*6. - t*0.4)*0.5; }
    vec3 n = normalize(vN); vec3 v = normalize(-vP);
    float rim = pow(1. - abs(dot(n, v)), rimPow);
    vec3 col = mix(c1, c2, clamp(f, 0., 1.)) * (1.15 + rim * 1.2);
    float a = clamp(f * 0.85 + rim * 0.8, 0., 1.) * opacity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(col, a);
  }`;

const G = {};
function geos() {
  if (G.ready) return G;
  // crescent (bulges toward +Z, lies in XZ plane)
  const s = new THREE.Shape();
  s.absarc(0, 0, 1, -1.25, 1.25, false);
  s.absarc(-0.42, 0, 0.92, 1.12, -1.12, true);
  const cres = new THREE.ShapeGeometry(s, 24);
  cres.rotateX(-Math.PI / 2); cres.rotateY(-Math.PI / 2);
  // fix uvs to 0..1
  cres.computeBoundingBox();
  const bb = cres.boundingBox, uv = cres.attributes.uv, p = cres.attributes.position;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (p.getZ(i) - bb.min.z) / (bb.max.z - bb.min.z));
  G.crescent = cres;
  G.beam = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true); G.beam.rotateX(Math.PI / 2); G.beam.translate(0, 0, 0.5);
  G.sphere = new THREE.SphereGeometry(1, 24, 16);
  G.ico = new THREE.IcosahedronGeometry(1, 1);
  G.dome = new THREE.SphereGeometry(1, 40, 18, 0, TAU, 0, Math.PI / 2);
  G.disc = new THREE.CircleGeometry(1, 48); G.disc.rotateX(-Math.PI / 2);
  G.ring = new THREE.RingGeometry(0.55, 1, 48, 1); G.ring.rotateX(-Math.PI / 2);
  G.blade = new THREE.OctahedronGeometry(1, 0); G.blade.scale(0.16, 0.08, 1);
  G.wall = new THREE.BoxGeometry(1, 1, 1); G.wall.translate(0, 0.5, 0);
  G.seg = new THREE.BoxGeometry(1, 1, 1); G.seg.translate(0, 0, 0.5);
  G.bolt = new THREE.SphereGeometry(1, 10, 8); G.bolt.scale(1, 1, 2.2);
  G.ready = true;
  return G;
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const fwd = (yaw, out = new THREE.Vector3()) => out.set(Math.sin(yaw), 0, Math.cos(yaw));
const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); const x = v.x * c + v.z * s, z = -v.x * s + v.z * c; v.x = x; v.z = z; return v; };

export class SkillCaster {
  constructor(game) {
    this.game = game;
    this.scene = game.renderer.scene;
    this.instances = [];
    this.timers = [];
    this.projectiles = [];
    this.barriers = [];
    this.baseMats = new Map();
    this.time = 0;
    geos();
  }
  get world() { return this.game.world; }
  get particles() { return this.game.particles; }
  get fx() { return this.game.fx; }
  get pmul() { return this.game.particleMul ?? 1; }

  // -------------------------------------------------------------- materials
  mat(el, opts = {}) {
    const E = ELEMENTS[el] || ELEMENTS.fire;
    let base = this.baseMats.get(el);
    if (!base) {
      base = new THREE.ShaderMaterial({
        uniforms: { c1: { value: new THREE.Color(E.color) }, c2: { value: new THREE.Color(E.color2) }, time: { value: 0 }, opacity: { value: 1 }, style: { value: E.style }, rimPow: { value: 1.6 } },
        vertexShader: ELEMENT_VERT, fragmentShader: ELEMENT_FRAG,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      });
      this.baseMats.set(el, base);
    }
    const m = base.clone();
    m.uniforms.time = { value: rand(0, 100) };
    if (opts.opacity !== undefined) m.uniforms.opacity.value = opts.opacity;
    if (opts.normal) { m.blending = THREE.NormalBlending; }
    if (opts.single) m.side = THREE.FrontSide;
    return m;
  }
  isDark(el) { return el === 'void' || el === 'shadow' || el === 'gravity'; }

  // -------------------------------------------------------------- scheduling / lifecycle
  after(delay, fn) { if (delay <= 0) fn(); else this.timers.push({ t: delay, fn }); }
  add(inst) {
    inst.t = 0;
    if (inst.mesh) this.scene.add(inst.mesh);
    this.instances.push(inst);
    return inst;
  }
  _dispose(obj) {
    if (!obj) return;
    this.scene.remove(obj);
    obj.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); });
  }
  clearAll() {
    for (const i of this.instances) { i.end?.(true); this._dispose(i.mesh); }
    for (const p of this.projectiles) this._dispose(p.mesh);
    this.instances = []; this.projectiles = []; this.timers = []; this.barriers = [];
  }

  update(dt) {
    this.time += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const tm = this.timers[i];
      tm.t -= dt;
      if (tm.t <= 0) { this.timers.splice(i, 1); try { tm.fn(); } catch (e) { console.error(e); } }
    }
    for (let i = this.instances.length - 1; i >= 0; i--) {
      const inst = this.instances[i];
      inst.t += dt;
      if (inst.mesh) inst.mesh.traverse((o) => { if (o.material?.uniforms?.time) o.material.uniforms.time.value += dt; });
      let alive = true;
      try { alive = inst.update(dt, inst) !== false; } catch (e) { console.error(e); alive = false; }
      if (inst.dur !== undefined && inst.t >= inst.dur) alive = false;
      if (!alive) { inst.end?.(); this._dispose(inst.mesh); this.instances.splice(i, 1); }
    }
    this._updateProjectiles(dt);
    for (let i = this.barriers.length - 1; i >= 0; i--) if (this.barriers[i].dead) this.barriers.splice(i, 1);
  }

  // -------------------------------------------------------------- helpers
  hostiles(team) { return this.world.hostilesOf(team); }
  center(e, out = new THREE.Vector3()) { return out.copy(e.pos).setY(e.pos.y + e.height * 0.5); }
  casterOrigin(c, out = new THREE.Vector3()) {
    out.copy(c.pos); out.y += (c.height || 1.8) * 0.62;
    const f = fwd(c.facing, _v3); out.addScaledVector(f, 0.7 * (c.scale || 1));
    return out;
  }
  aim(caster, p, range, opts = {}) {
    const f = fwd(caster.facing, new THREE.Vector3());
    let target = caster.lockTarget && caster.lockTarget.alive ? caster.lockTarget : null;
    if (!target && caster.aimTarget && caster.aimTarget.alive) target = caster.aimTarget;
    if (!target) {
      const minDot = p.mods.has('homing') ? -1 : (caster.team === 'player' ? 0.55 : 0.2);
      target = this.world.nearestHostile(caster.pos, caster.team, range * (p.mods.has('homing') ? 1.4 : 1.05), f, minDot, opts.exclude);
    }
    const origin = this.casterOrigin(caster);
    const dir = new THREE.Vector3();
    if (target) { this.center(target, dir).sub(origin).normalize(); }
    else dir.copy(f);
    const point = target ? target.pos.clone() : caster.pos.clone().addScaledVector(f, Math.min(range * 0.6, 14));
    point.y = this.world.getHeight(point.x, point.z);
    return { origin, dir, target, point, f };
  }
  emit(el, pos, count, o = {}) {
    const E = ELEMENTS[el];
    const n = Math.max(1, Math.round(count * this.pmul));
    this.particles.burst({
      pos, count: n, color: E.color, color2: E.color2, speed: o.speed ?? 5, radius: o.radius ?? 0.3,
      life: o.life ?? 0.7, size: o.size ?? 0.7, sizeEnd: o.sizeEnd ?? 0.05, gravity: o.gravity ?? E.particle.gravity,
      up: o.up ?? E.particle.up, drag: o.drag ?? 2.5, shape: o.shape ?? E.particle.shape, dir: o.dir, spread: o.spread,
    });
    if (this.isDark(el) && o.dark !== false && Math.random() < 0.6) {
      this.particles.burst({ pos, count: Math.ceil(n / 3), color: 0x05000c, speed: (o.speed ?? 5) * 0.6, radius: o.radius ?? 0.3, life: (o.life ?? 0.7) * 1.2, size: (o.size ?? 0.7) * 1.4, sizeEnd: 0.1, gravity: -1, additive: false, shape: 4, alpha: 0.7 });
    }
  }
  /** Apply skill damage to a target; handles split-on-hit. Returns damage dealt. */
  hit(p, target, mult, hitPos, knockDir, knock = 4) {
    if (!target.alive) return 0;
    const dealt = this.world.damage(target, p.dmg * mult, {
      source: p.caster, element: p.element, status: p.status, mods: p.mods, knockDir, knock, hitPos, statusDur: p.statusDur,
    });
    if (p.mods.has('split') && !p.isShard && p.splitBudget > 0 && hitPos) {
      p.splitBudget--;
      const shard = { ...p, isShard: true, dmg: p.dmg * 0.35, mods: new Set([...p.mods].filter((m) => m !== 'split' && m !== 'colossal')) };
      for (let k = 0; k < 3; k++) {
        const d = new THREE.Vector3(rand(-1, 1), rand(0.2, 0.8), rand(-1, 1)).normalize();
        this.spawnProjectile(shard, hitPos.clone(), d, { speed: 18, homing: true, exclude: target, radius: 0.25, life: 1.4, scale: 0.6 });
      }
    }
    return dealt;
  }
  near(caster) { const pl = this.game.player; return !pl || pl.pos.distanceToSquared(caster.pos) < 3600; }
  shake(caster, amt) { if (this.near(caster)) this.game.rig.addShake(amt); }
  sfx(name, caster, opts = {}) { this.game.audio?.play(name, { ...opts, pos: caster?.pos }); }

  // -------------------------------------------------------------- public cast API
  cast(skill, caster, opts = {}) {
    const power = opts.power ?? 1;
    this.sfx('cast', caster, { element: skill.element, big: skill.unique });
    if (skill.unique && caster.team === 'player') {
      this.fx.slowMo(0.35, 0.35);
      this.game.rig.kickFov(10);
      this.emit(skill.element, caster.pos.clone().setY(caster.pos.y + 1), 50, { speed: 9, size: 1, life: 0.9 });
      this.fx.ring(caster.pos, ELEMENTS[skill.element].color, 9, 0.8);
    }
    for (const st of skill.stages) this.after(st.delay || 0, () => { if (caster.alive) this.runStage(skill, st, caster, power); });
    return true;
  }
  runStage(skill, st, caster, power) {
    const mods = new Set(st.mods);
    const E = ELEMENTS[st.element];
    const scale = (mods.has('colossal') ? 2.2 : 1) * (st.scale ?? 1);
    const base = skill.unique ? FORMS[st.form].dmg * 1.9 : skill.dmg;
    const sp = caster.skillPower ? caster.skillPower(st.element, skill) : (caster.atk || 10) / 14;
    const p = {
      caster, element: st.element, mods, dmg: base * (st.dmg ?? 1) * sp * power, status: st.status || E.status,
      team: caster.team, splitBudget: 6, heal: st.heal, statusDur: st.status === 'freeze' ? 1.8 : 1, unique: skill.unique,
    };
    const single = ['orbit', 'domain'].includes(st.form) || (st.form === 'barrier' && !st.ring && !mods.has('multicast'));
    let count = st.count ?? (mods.has('multicast') ? 3 : 1);
    const multi = single && mods.has('multicast') && !st.count ? 1.7 : 1;
    if (single && !st.count) count = 1;
    const interval = st.interval ?? (st.form === 'summon' ? 0.12 : st.form === 'meteor' ? 0.14 : 0.18);
    const fn = this[st.form];
    if (!fn) return;
    for (let i = 0; i < count; i++) this.after(i * interval, () => { if (caster.alive || caster.team !== 'player') fn.call(this, p, scale, i, count, st, multi); });
  }

  // -------------------------------------------------------------- projectiles (barrage, shards, monster bolts)
  spawnProjectile(p, pos, dir, o = {}) {
    const el = p.element;
    const sc = (o.scale ?? 1) * (p.mods.has('colossal') ? 2 : 1);
    const mesh = new THREE.Group();
    const shell = new THREE.Mesh(G.bolt, this.mat(el));
    shell.scale.setScalar(0.32 * sc);
    mesh.add(shell);
    const core = new THREE.Mesh(G.sphere, new THREE.MeshBasicMaterial({ color: this.isDark(el) ? 0x000000 : 0xffffff, transparent: !this.isDark(el), blending: this.isDark(el) ? THREE.NormalBlending : THREE.AdditiveBlending }));
    core.scale.setScalar(0.13 * sc);
    mesh.add(core);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    const pr = {
      p, mesh, pos: mesh.position, vel: dir.clone().normalize().multiplyScalar(o.speed ?? 34), speed: o.speed ?? 34,
      homing: o.homing ?? p.mods.has('homing'), target: o.target || null, exclude: o.exclude || null,
      pierce: o.pierce ?? p.mods.has('piercing'), radius: (o.radius ?? 0.45) * sc, life: o.life ?? 1.3, hitSet: new Set(), mult: o.mult ?? 1,
      team: p.team, trail: 0,
    };
    this.projectiles.push(pr);
    return pr;
  }
  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      let dead = pr.life <= 0;
      if (!dead && pr.homing) {
        if (!pr.target || !pr.target.alive || pr.hitSet.has(pr.target)) pr.target = this.world.nearestHostile(pr.pos, pr.team, 30, null, -1, pr.exclude, pr.hitSet);
        if (pr.target) {
          const want = this.center(pr.target, _v1).sub(pr.pos).normalize().multiplyScalar(pr.speed);
          pr.vel.lerp(want, clamp(dt * 7, 0, 1));
          pr.vel.setLength(pr.speed);
        }
      }
      pr.pos.addScaledVector(pr.vel, dt);
      pr.mesh.lookAt(_v1.copy(pr.pos).add(pr.vel));
      pr.trail += dt;
      if (pr.trail > 0.03) { pr.trail = 0; this.emit(pr.p.element, pr.pos, 2, { speed: 1, life: 0.35, size: 0.5 * (pr.radius / 0.45), dark: false }); }
      const gh = this.world.getHeight(pr.pos.x, pr.pos.z);
      if (pr.pos.y < gh) dead = true;
      // barrier block
      if (!dead) for (const b of this.barriers) if (b.team !== pr.team && this._inBarrier(b, pr.pos)) { dead = true; this.fx.flash(pr.pos, ELEMENTS[b.element].color, 1.2, 0.2); break; }
      if (!dead) {
        for (const e of this.hostiles(pr.team)) {
          if (pr.hitSet.has(e)) continue;
          const dy = pr.pos.y - (e.pos.y + e.height * 0.5);
          const rr = pr.radius + e.radius;
          if (Math.abs(dy) < e.height * 0.6 + pr.radius && (e.pos.x - pr.pos.x) ** 2 + (e.pos.z - pr.pos.z) ** 2 < rr * rr) {
            pr.hitSet.add(e);
            this.hit(pr.p, e, pr.mult, pr.pos.clone(), pr.vel.clone().normalize(), 3);
            this.emit(pr.p.element, pr.pos, 8, { speed: 6, life: 0.4 });
            if (!pr.pierce) { dead = true; break; }
          }
        }
      }
      if (dead) {
        this.emit(pr.p.element, pr.pos, 6, { speed: 4, life: 0.35 });
        this._dispose(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }
  _inBarrier(b, pos) {
    const dx = pos.x - b.pos.x, dz = pos.z - b.pos.z;
    const c = Math.cos(-b.yaw), s = Math.sin(-b.yaw);
    const lx = dx * c + dz * s, lz = -dx * s + dz * c;
    return Math.abs(lx) < b.w / 2 && Math.abs(lz) < 0.9 && pos.y > b.pos.y - 0.5 && pos.y < b.pos.y + b.h;
  }
  /** Simple bolt for monsters/familiars. */
  castBolt(caster, element, dmg, target, o = {}) {
    const p = { caster, element, mods: new Set(o.mods || []), dmg, status: ELEMENTS[element].status, team: caster.team, splitBudget: 0 };
    const origin = this.casterOrigin(caster);
    const dir = target ? this.center(target, new THREE.Vector3()).sub(origin).normalize() : fwd(caster.facing, new THREE.Vector3());
    this.sfx('zap', caster, { element, quiet: true });
    return this.spawnProjectile(p, origin, dir, { speed: o.speed ?? 22, homing: o.homing ?? false, target, radius: o.radius ?? 0.4, life: 2.2, scale: o.scale ?? 1 });
  }

  // ==============================================================================================
  // 12 DELIVERY FORMS
  // ==============================================================================================
  arc(p, scale, i, count, st) {
    const c = p.caster;
    const a = this.aim(c, p, 20);
    const dir = a.dir.clone(); dir.y = clamp(dir.y, -0.2, 0.25); dir.normalize();
    let tilt = rand(-0.5, 0.5);
    if (count > 1) {
      if (st.random) { rotY(dir, rand(-1.2, 1.2)); tilt = rand(-1.4, 1.4); }
      else { rotY(dir, (i - (count - 1) / 2) * 0.22); tilt = (i % 2 ? 1 : -1) * 0.5; }
    }
    const mesh = new THREE.Group();
    const m1 = new THREE.Mesh(G.crescent, this.mat(p.element));
    const m2 = new THREE.Mesh(G.crescent, new THREE.MeshBasicMaterial({ color: this.isDark(p.element) ? 0x000000 : 0xffffff, transparent: true, opacity: 0.8, blending: this.isDark(p.element) ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    m2.scale.set(0.96, 1, 0.75); m2.position.z = 0.05;
    mesh.add(m1, m2);
    const size = 2.1 * scale;
    mesh.scale.set(size, size, size);
    mesh.position.copy(c.pos); mesh.position.y += 1.1 * (c.scale || 1);
    mesh.position.addScaledVector(dir, 1.2);
    mesh.rotation.order = 'YXZ';
    const hitSet = new Set();
    const maxDist = (st.range || 19) * Math.sqrt(scale);
    let travelled = 0;
    const speed = 30;
    this.sfx('swing', c, { element: p.element });
    this.add({
      mesh,
      update: (dt, self) => {
        if (p.mods.has('homing')) {
          const tgt = this.world.nearestHostile(mesh.position, p.team, 14, dir, 0.2, null, hitSet);
          if (tgt) { const w = this.center(tgt, _v1).sub(mesh.position).normalize(); dir.lerp(w, clamp(dt * 5, 0, 1)).normalize(); }
        }
        mesh.position.addScaledVector(dir, speed * dt);
        const gh = this.world.getHeight(mesh.position.x, mesh.position.z) + 0.8;
        if (mesh.position.y < gh) mesh.position.y = gh;
        travelled += speed * dt;
        mesh.rotation.y = Math.atan2(dir.x, dir.z);
        mesh.rotation.x = -Math.asin(clamp(dir.y, -1, 1));
        mesh.rotation.z = tilt;
        const k = travelled / maxDist;
        m1.material.uniforms.opacity.value = k > 0.75 ? (1 - k) * 4 : 1;
        m2.material.opacity = 0.8 * (k > 0.75 ? (1 - k) * 4 : 1);
        const hr = 2.0 * scale;
        for (const e of this.hostiles(p.team)) {
          if (hitSet.has(e)) continue;
          const dx = e.pos.x - mesh.position.x, dz = e.pos.z - mesh.position.z;
          const dy = (e.pos.y + e.height * 0.5) - mesh.position.y;
          if (dx * dx + dz * dz < (hr + e.radius) ** 2 && Math.abs(dy) < 2.2 * scale + e.height * 0.5) {
            hitSet.add(e);
            this.hit(p, e, 1, this.center(e, new THREE.Vector3()), dir, 9);
          }
        }
        if (Math.random() < 0.7) this.emit(p.element, mesh.position.clone().addScaledVector(rotY(_v2.set(1, 0, 0), mesh.rotation.y), rand(-size, size) * 0.8), 2, { speed: 2, life: 0.4, size: 0.6 });
        return travelled < maxDist;
      },
    });
  }

  beam(p, scale, i, count, st) {
    const c = p.caster;
    const len = 32 * Math.pow(scale, 0.45);
    const rad = 0.38 * scale;
    const dur = p.unique ? 1.8 : 1.2;
    const offset = count > 1 ? (i - (count - 1) / 2) * 0.3 : 0;
    const a0 = this.aim(c, p, len);
    let target = a0.target;
    const group = new THREE.Group();
    const outer = new THREE.Mesh(G.beam, this.mat(p.element));
    const core = new THREE.Mesh(G.beam, new THREE.MeshBasicMaterial({ color: this.isDark(p.element) ? 0x000000 : 0xffffff, transparent: true, blending: this.isDark(p.element) ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false }));
    const muzzle = new THREE.Mesh(G.sphere, this.mat(p.element));
    group.add(outer, core, muzzle);
    let tick = 0;
    const dir = a0.dir.clone();
    if (c.team === 'player') c.channel = Math.max(c.channel || 0, dur);
    this.sfx('beam', c, { element: p.element, dur });
    this.add({
      mesh: group, dur,
      update: (dt, self) => {
        const origin = this.casterOrigin(c, _v1);
        if (p.mods.has('homing') && target && target.alive) dir.copy(this.center(target, _v2)).sub(origin).normalize();
        else if (!target || !target.alive) { fwd(c.facing, dir); dir.y = a0.dir.y; dir.normalize(); }
        else { const w = this.center(target, _v2).sub(origin).normalize(); dir.lerp(w, clamp(dt * 3, 0, 1)).normalize(); }
        const d = dir.clone(); rotY(d, offset);
        // compute hits
        let L = len;
        const cands = [];
        for (const e of this.hostiles(p.team)) {
          const cc = this.center(e, _v3).sub(origin);
          const t = cc.dot(d);
          if (t < 0 || t > len) continue;
          const perp = cc.addScaledVector(d, -t).length();
          if (perp < rad + e.radius + 0.4) cands.push({ e, t });
        }
        if (!p.mods.has('piercing') && cands.length) { cands.sort((x, y) => x.t - y.t); cands.length = 1; L = cands[0].t + 0.6; }
        tick -= dt;
        if (tick <= 0) {
          tick = 0.15;
          for (const cd of cands) this.hit(p, cd.e, 1, origin.clone().addScaledVector(d, cd.t), d, 1.5);
          const end = origin.clone().addScaledVector(d, L);
          this.emit(p.element, end, 6, { speed: 7, life: 0.4, size: 0.9 });
        }
        const k = self.t / dur;
        const grow = Math.min(1, self.t / 0.1) * (k > 0.85 ? (1 - k) / 0.15 : 1);
        const wob = 1 + Math.sin(self.t * 50) * 0.12;
        group.position.copy(origin);
        group.lookAt(_v2.copy(origin).add(d));
        outer.scale.set(rad * grow * wob, rad * grow * wob, L);
        core.scale.set(rad * 0.38 * grow, rad * 0.38 * grow, L);
        muzzle.scale.setScalar(rad * 1.8 * grow * wob);
        if (Math.random() < 0.6) this.emit(p.element, origin.clone().addScaledVector(d, rand(0, L)), 1, { speed: 2, life: 0.3, size: 0.5 });
        if (c.team === 'player' && Math.random() < 0.2) this.game.rig.addShake(0.05);
        return c.alive;
      },
    });
  }

  meteor(p, scale, i, count, st) {
    const c = p.caster;
    const a = this.aim(c, p, 26);
    const point = a.point.clone();
    if (count > 1) {
      const sp = st.spread ?? 5;
      if (st.line) point.copy(c.pos).addScaledVector(a.f, 6 + i * sp);
      else if (i > 0) { const ang = rand(0, TAU), r = rand(sp * 0.3, sp); point.x += Math.cos(ang) * r; point.z += Math.sin(ang) * r; }
    }
    if (i > 0 && p.mods.has('homing')) {
      const t = this.world.nearestHostile(point, p.team, 12, null, -1);
      if (t && Math.random() < 0.6) point.copy(t.pos);
    }
    point.y = this.world.getHeight(point.x, point.z);
    const R = 4.8 * scale;
    const fall = 0.85;
    this.fx.telegraph(point, R, fall, ELEMENTS[p.element].color);
    const start = point.clone().add(new THREE.Vector3(rand(-6, 6), 46 * Math.sqrt(scale), rand(-6, 6))).addScaledVector(a.f, -10);
    const g = new THREE.Group();
    const shell = new THREE.Mesh(G.ico, this.mat(p.element));
    const core = new THREE.Mesh(G.sphere, new THREE.MeshBasicMaterial({ color: this.isDark(p.element) ? 0x050008 : 0xffffff, transparent: true, opacity: 0.9, blending: this.isDark(p.element) ? THREE.NormalBlending : THREE.AdditiveBlending }));
    shell.scale.setScalar(1.5 * scale); core.scale.setScalar(0.8 * scale);
    g.add(shell, core);
    g.position.copy(start);
    this.sfx('whoosh', c, { element: p.element });
    this.add({
      mesh: g, dur: fall,
      update: (dt, self) => {
        const k = Math.min(1, self.t / fall);
        g.position.lerpVectors(start, point, k * k);
        shell.rotation.x += dt * 4; shell.rotation.y += dt * 3;
        this.emit(p.element, g.position, 4, { speed: 3, life: 0.6, size: 1.6 * Math.sqrt(scale), radius: scale });
      },
      end: (aborted) => {
        if (aborted) return;
        const E = ELEMENTS[p.element];
        this.fx.flash(point.clone().setY(point.y + 1), E.color, R * 0.9, 0.35);
        this.fx.ring(point, E.color, R * 1.3, 0.6);
        this.fx.ring(point, E.color2, R * 0.8, 0.45);
        if (p.element === 'holy' || p.element === 'lightning') this.fx.pillar(point, E.color, R * 0.35, 40, 0.5);
        this.emit(p.element, point.clone().setY(point.y + 0.5), 40, { speed: 14 * Math.sqrt(scale), life: 0.9, size: 1.2, up: 5 });
        this.particles.burst({ pos: point, count: Math.round(14 * this.pmul), color: 0x6a5a4a, speed: 9, up: 7, gravity: 18, life: 1.0, size: 0.5, shape: 3, additive: false });
        this.shake(c, 0.35 * Math.sqrt(scale));
        this.sfx('explosion', c, { element: p.element, big: scale > 1.5 });
        // crater
        const crater = new THREE.Mesh(G.disc, new THREE.MeshBasicMaterial({ color: 0x120a08, transparent: true, opacity: 0.55, depthWrite: false }));
        crater.position.copy(point).setY(point.y + 0.06); crater.scale.setScalar(R * 0.6);
        this.fx.spawn(crater, 3.5, (t) => { crater.material.opacity = 0.55 * (1 - t); });
        const center = point.clone().setY(point.y + 1);
        for (const e of this.hostiles(p.team)) {
          const d2 = (e.pos.x - point.x) ** 2 + (e.pos.z - point.z) ** 2;
          if (d2 < (R + e.radius) ** 2 && Math.abs(e.pos.y - point.y) < R + 3) {
            const kd = new THREE.Vector3(e.pos.x - point.x, 0, e.pos.z - point.z).normalize(); kd.y = 0.8;
            this.hit(p, e, d2 < (R * 0.4) ** 2 ? 1.25 : 1, center, kd, 10);
          }
        }
      },
    });
  }

  domain(p, scale, i, count, st, multi) {
    const c = p.caster;
    const R = 11 * scale * (multi > 1 ? 1.15 : 1);
    const dur = 7 * multi;
    const E = ELEMENTS[p.element];
    const g = new THREE.Group();
    const dome = new THREE.Mesh(G.dome, this.mat(p.element, { opacity: 0.4 }));
    dome.material.uniforms.rimPow.value = 2.5;
    const floor = new THREE.Mesh(G.disc, this.mat(p.element, { opacity: 0.55 }));
    floor.position.y = 0.08;
    const edge = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color: E.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    edge.position.y = 0.1; edge.scale.setScalar(1.0);
    const inner = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color: E.color2, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    inner.position.y = 0.12; inner.scale.setScalar(0.5);
    g.add(dome, floor, edge, inner);
    if (this.isDark(p.element)) {
      const shade = new THREE.Mesh(G.dome, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.BackSide }));
      shade.scale.setScalar(0.99); g.add(shade);
    }
    let tick = 0.2;
    if (c.team === 'player') { this.game.rig.kickFov(8); this.fx.slowMo(0.25, 0.4); }
    this.shake(c, 0.3);
    this.sfx('domain', c, { element: p.element, dur });
    this.fx.ring(c.pos, E.color, R * 1.2, 0.7);
    this.add({
      mesh: g, dur,
      update: (dt, self) => {
        g.position.copy(c.pos);
        g.position.y = this.world.getHeight(c.pos.x, c.pos.z);
        const k = self.t / dur;
        const open = 1 - Math.pow(1 - Math.min(1, self.t / 0.5), 3);
        const close = k > 0.92 ? (1 - k) / 0.08 : 1;
        const r = R * open * (0.3 + 0.7 * close);
        g.scale.set(r, r, r);
        floor.rotation.y += dt * 0.4; inner.rotation.y -= dt * 0.8;
        if (Math.random() < 0.8) {
          const ang = rand(0, TAU), rr = rand(0, r);
          this.emit(p.element, _v1.set(c.pos.x + Math.cos(ang) * rr, g.position.y + 0.3, c.pos.z + Math.sin(ang) * rr), 2, { speed: 1, up: 3, gravity: -2, life: 1.2, size: 0.6 });
        }
        tick -= dt;
        if (tick <= 0 && open > 0.9) {
          tick = 0.5;
          for (const e of this.hostiles(p.team)) {
            if (e.pos.distanceToSquared(g.position) < (r + e.radius) ** 2) this.hit(p, e, 1, this.center(e, new THREE.Vector3()), null, 0);
          }
          const healer = p.element === 'holy' || p.element === 'nature' || p.mods.has('lifesteal') || p.element === 'time';
          if (healer) for (const al of this.world.alliesOf(p.team)) if (al.pos.distanceToSquared(g.position) < r * r) al.heal(al.maxHp * 0.025);
        }
        return c.alive || c.team !== 'player';
      },
    });
  }

  summon(p, scale, i, count, st) {
    const c = p.caster;
    const ang = (i / Math.max(1, count)) * TAU + rand(-0.2, 0.2) + c.facing;
    const dist = count > 1 ? 2.5 + (count > 4 ? 1.5 : 0) : 2;
    const pos = c.pos.clone().add(new THREE.Vector3(Math.sin(ang) * dist, 0, Math.cos(ang) * dist));
    pos.y = this.world.getHeight(pos.x, pos.z);
    const E = ELEMENTS[p.element];
    this.fx.pillar(pos, E.color, 1.2 * scale, 14, 0.6);
    this.fx.ring(pos, E.color, 3 * scale, 0.5);
    this.emit(p.element, pos.clone().setY(pos.y + 1), 20, { speed: 6, size: 0.9 });
    this.sfx('summon', c, { element: p.element });
    const lifeMul = c.passive?.summon ? 1.6 : 1;
    this.game.spawnSummon({ team: p.team, element: p.element, caster: c, dmg: p.dmg * (c.passive?.summon ? 1.5 : 1), scale: scale > 1.5 ? 1.5 * (st.scale ?? 1) : (st.scale ?? 1), life: 16 * lifeMul, pos, mods: p.mods, payload: p });
  }

  blink(p, scale, i, count, st) {
    const c = p.caster;
    const exclude = p._blinkHit || (p._blinkHit = new Set());
    const range = 15 * Math.sqrt(scale);
    let target = null;
    if (p.mods.has('homing') || c.lockTarget || i > 0) target = this.world.nearestHostile(c.pos, c.team, range * 1.3, i > 0 ? null : fwd(c.facing, _v1), i > 0 ? -1 : 0.2, null, i > 0 ? exclude : null);
    if (!target) target = this.aim(c, p, range).target;
    const start = c.pos.clone();
    const dir = fwd(c.facing, new THREE.Vector3());
    let dest;
    if (target) {
      dir.set(target.pos.x - start.x, 0, target.pos.z - start.z).normalize();
      dest = target.pos.clone().addScaledVector(dir, (target.radius + 1.6));
    } else {
      if (count > 1) rotY(dir, (i % 2 ? 1 : -1) * 0.5);
      dest = start.clone().addScaledVector(dir, range * 0.8);
    }
    dest.y = this.world.getHeight(dest.x, dest.z);
    this.world.clampToWorld(dest);
    const dur = 0.12;
    c.invuln = Math.max(c.invuln || 0, dur + 0.25);
    c.facing = Math.atan2(dir.x, dir.z);
    if (c.team === 'player') { c.forceAction?.('dash', 0.25); this.game.rig.kickFov(6); }
    this.sfx('dash', c, { element: p.element });
    const E = ELEMENTS[p.element];
    // afterimage line
    const L = start.distanceTo(dest);
    const line = new THREE.Mesh(G.seg, this.mat(p.element));
    line.position.copy(start).setY(start.y + 1);
    line.lookAt(dest.clone().setY(dest.y + 1));
    line.scale.set(0.5 * scale, 1.2 * scale, L);
    this.fx.spawn(line, 0.45, (t) => { line.material.uniforms.opacity.value = 1 - t; line.scale.x = 0.5 * scale * (1 - t); line.material.uniforms.time.value += 0.016; });
    const hitSet = new Set();
    let done = false;
    this.add({
      dur: dur + 0.02,
      update: (dt, self) => {
        const k = Math.min(1, self.t / dur);
        if (!done) {
          c.pos.lerpVectors(start, dest, k);
          c.vel.set(0, 0, 0);
          this.emit(p.element, c.pos.clone().setY(c.pos.y + 1), 3, { speed: 2, life: 0.35, size: 0.8 });
        }
        if (k >= 1 && !done) {
          done = true;
          for (const e of this.hostiles(p.team)) {
            if (hitSet.has(e)) continue;
            // distance from segment
            const ab = _v1.copy(dest).sub(start); const ap = _v2.copy(e.pos).sub(start);
            const t = clamp(ap.dot(ab) / Math.max(0.001, ab.lengthSq()), 0, 1);
            const closest = _v3.copy(start).addScaledVector(ab, t);
            closest.y = e.pos.y;
            if (closest.distanceTo(e.pos) < 2.4 * scale + e.radius) {
              hitSet.add(e); exclude.add(e);
              const side = new THREE.Vector3(-dir.z, 0.3, dir.x);
              this.hit(p, e, 1, this.center(e, new THREE.Vector3()), side, 6);
              this.emit(p.element, this.center(e, new THREE.Vector3()), 10, { speed: 8 });
            }
          }
          this.fx.flash(dest.clone().setY(dest.y + 1), E.color, 1.6 * scale, 0.25);
          this.fx.ring(dest, E.color, 3 * scale, 0.35);
          if (hitSet.size && c.team === 'player') this.fx.hitStop(0.07);
        }
      },
    });
  }

  orbit(p, scale, i, count, st, multi) {
    const c = p.caster;
    const n = Math.round((st.count ?? 4) * (multi > 1 ? 1.5 : 1));
    const R = 2.6 * scale;
    const dur = 9;
    const g = new THREE.Group();
    const blades = [];
    for (let k = 0; k < n; k++) {
      const b = new THREE.Group();
      const m = new THREE.Mesh(G.blade, this.mat(p.element, { single: false }));
      m.scale.setScalar(scale);
      const core = new THREE.Mesh(G.blade, new THREE.MeshBasicMaterial({ color: this.isDark(p.element) ? 0x000000 : 0xffffff, transparent: true, opacity: 0.8, blending: this.isDark(p.element) ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false }));
      core.scale.setScalar(scale * 0.5);
      b.add(m, core);
      g.add(b);
      blades.push({ b, cd: new Map() });
    }
    let ang = rand(0, TAU);
    this.sfx('shield', c, { element: p.element });
    this.add({
      mesh: g, dur,
      update: (dt, self) => {
        ang += dt * 4.2;
        g.position.copy(c.pos); g.position.y += 1.0 * (c.scale || 1);
        const fadeIn = Math.min(1, self.t / 0.3);
        const hostiles = this.hostiles(p.team);
        blades.forEach((bl, k) => {
          const a = ang + (k / n) * TAU;
          const rr = R * fadeIn * (1 + Math.sin(self.t * 3 + k) * 0.08);
          bl.b.position.set(Math.cos(a) * rr, Math.sin(self.t * 4 + k) * 0.3, Math.sin(a) * rr);
          bl.b.rotation.set(0, -a, 0);
          const wp = _v1.copy(bl.b.position).add(g.position);
          if (Math.random() < 0.25) this.emit(p.element, wp, 1, { speed: 0.5, life: 0.3, size: 0.5 });
          for (const e of hostiles) {
            const dx = e.pos.x - wp.x, dz = e.pos.z - wp.z;
            if (dx * dx + dz * dz < (0.9 * scale + e.radius) ** 2 && Math.abs(e.pos.y + e.height * 0.5 - wp.y) < e.height) {
              const last = bl.cd.get(e) || -9;
              if (self.t - last > 0.35) {
                bl.cd.set(e, self.t);
                this.hit(p, e, 1, wp.clone(), _v2.set(dx, 0, dz).normalize(), 3);
                this.emit(p.element, wp, 5, { speed: 5 });
              }
            }
          }
        });
        const k = self.t / dur;
        if (k > 0.9) g.scale.setScalar((1 - k) / 0.1); else g.scale.setScalar(1);
        return c.alive || c.team !== 'player';
      },
    });
  }

  barrage(p, scale, i, count, st) {
    const c = p.caster;
    const n = 7;
    this.sfx('zap', c, { element: p.element });
    for (let k = 0; k < n; k++) {
      this.after(k * 0.055, () => {
        if (!c.alive && c.team === 'player') return;
        const a = this.aim(c, p, 30);
        const d = a.dir.clone();
        rotY(d, (k - (n - 1) / 2) * 0.09 + rand(-0.04, 0.04) + (count > 1 ? (i - (count - 1) / 2) * 0.15 : 0));
        d.y += rand(-0.03, 0.06);
        const origin = this.casterOrigin(c);
        origin.x += rand(-0.4, 0.4); origin.y += rand(-0.2, 0.4); origin.z += rand(-0.4, 0.4);
        this.spawnProjectile(p, origin, d, { speed: 34, target: p.mods.has('homing') ? a.target : null, radius: 0.45, life: 1.2 });
      });
    }
  }

  barrier(p, scale, i, count, st) {
    const c = p.caster;
    const E = ELEMENTS[p.element];
    let yaw, pos;
    if (st.ring) {
      yaw = c.facing + (i / count) * TAU;
      pos = c.pos.clone().addScaledVector(fwd(yaw, _v1), 4.2 * Math.sqrt(scale));
    } else {
      let f = fwd(c.facing, new THREE.Vector3());
      if (p.mods.has('homing')) { const t = this.world.nearestHostile(c.pos, c.team, 25, null, -1); if (t) f.set(t.pos.x - c.pos.x, 0, t.pos.z - c.pos.z).normalize(); }
      yaw = Math.atan2(f.x, f.z) + (count > 1 ? (i - (count - 1) / 2) * 0.7 : 0);
      pos = c.pos.clone().addScaledVector(fwd(yaw, _v1), 3.4);
    }
    pos.y = this.world.getHeight(pos.x, pos.z);
    const w = 7 * scale, h = 3.6 * Math.sqrt(scale);
    const g = new THREE.Group();
    const wall = new THREE.Mesh(G.wall, this.mat(p.element, { opacity: 0.85 }));
    wall.scale.set(w, h, 0.35);
    const edge = new THREE.Mesh(G.wall, new THREE.MeshBasicMaterial({ color: E.color, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }));
    edge.scale.set(w * 1.02, h * 1.02, 0.5);
    g.add(wall, edge);
    g.position.copy(pos); g.rotation.y = yaw;
    const dur = 8;
    const b = { pos: g.position, yaw, w, h, team: p.team, element: p.element, dead: false };
    this.barriers.push(b);
    if (i === 0) {
      const sh = c.maxHp * 0.25 * (scale > 1.5 ? 1.5 : 1) * (st.ring ? 1.6 : 1);
      c.shield = Math.max(c.shield || 0, sh); c.shieldT = dur;
      if (p.element === 'holy' || p.mods.has('lifesteal')) c.heal(c.maxHp * 0.15);
    }
    this.sfx('shield', c, { element: p.element });
    this.emit(p.element, pos.clone().setY(pos.y + 0.5), 20, { speed: 5, up: 4 });
    let tick = 0;
    this.add({
      mesh: g, dur,
      update: (dt, self) => {
        const rise = Math.min(1, self.t / 0.25);
        const k = self.t / dur;
        g.scale.set(1, rise * (k > 0.92 ? (1 - k) / 0.08 : 1), 1);
        tick -= dt;
        if (tick <= 0) {
          tick = 0.5;
          const nrm = fwd(yaw, new THREE.Vector3());
          for (const e of this.hostiles(p.team)) {
            const dx = e.pos.x - pos.x, dz = e.pos.z - pos.z;
            const cs = Math.cos(-yaw), sn = Math.sin(-yaw);
            const lx = dx * cs + dz * sn, lz = -dx * sn + dz * cs;
            if (Math.abs(lx) < w / 2 + e.radius && Math.abs(lz) < 1.4 + e.radius) this.hit(p, e, 1, this.center(e, new THREE.Vector3()), nrm.clone().multiplyScalar(Math.sign(lz) || 1), 9);
          }
        }
        return true;
      },
      end: () => { b.dead = true; },
    });
  }

  nova(p, scale, i, count, st) {
    const c = p.caster;
    const R = 11 * scale;
    const E = ELEMENTS[p.element];
    const center = c.pos.clone();
    const g = new THREE.Group();
    const shell = new THREE.Mesh(G.sphere, this.mat(p.element, { opacity: 0.7 }));
    shell.material.uniforms.rimPow.value = 3;
    const ring = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color: E.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.y = 0.2;
    g.add(shell, ring);
    g.position.copy(center); g.position.y += 0.5;
    const hitSet = new Set();
    const dur = 0.5;
    this.shake(c, 0.25 * Math.sqrt(scale));
    this.sfx('explosion', c, { element: p.element, big: scale > 1.5 });
    if (st.heal && i === 0) c.heal(c.maxHp * st.heal);
    this.emit(p.element, center.clone().setY(center.y + 1), 36, { speed: 16 * Math.sqrt(scale), life: 0.6, size: 0.9 });
    this.add({
      mesh: g, dur,
      update: (dt, self) => {
        const k = self.t / dur;
        const r = R * (1 - Math.pow(1 - k, 2.5));
        shell.scale.set(r, r * 0.45, r);
        ring.scale.setScalar(r);
        shell.material.uniforms.opacity.value = 0.7 * (1 - k);
        ring.material.opacity = 1 - k;
        for (const e of this.hostiles(p.team)) {
          if (hitSet.has(e)) continue;
          const dx = e.pos.x - center.x, dz = e.pos.z - center.z;
          if (dx * dx + dz * dz < (r + e.radius) ** 2 && Math.abs(e.pos.y - center.y) < 4 * scale) {
            hitSet.add(e);
            const kd = new THREE.Vector3(dx, 0, dz).normalize(); kd.y = 0.5;
            this.hit(p, e, 1, this.center(e, new THREE.Vector3()), kd, 14);
          }
        }
      },
    });
  }

  chain(p, scale, i, count, st) {
    const c = p.caster;
    const jumps = st.jumps ?? 5;
    const first = this.aim(c, p, 22).target || this.world.nearestHostile(c.pos, c.team, 18, null, -1);
    const hitSet = p._chainHit && count > 1 && i > 0 ? new Set() : new Set();
    const E = ELEMENTS[p.element];
    this.sfx('zap', c, { element: p.element });
    let from = this.casterOrigin(c);
    if (!first) {
      const to = c.pos.clone().addScaledVector(fwd(c.facing + (i - (count - 1) / 2) * 0.4, _v1), 12); to.y = this.world.getHeight(to.x, to.z) + 0.3;
      this.bolt(from, to, p.element, scale);
      this.emit(p.element, to, 10, { speed: 6 });
      return;
    }
    let cur = first;
    const step = (j) => {
      if (!cur || j >= jumps) return;
      hitSet.add(cur);
      const to = this.center(cur, new THREE.Vector3());
      this.bolt(from, to, p.element, scale);
      this.hit(p, cur, Math.max(0.5, 1 - j * 0.08), to.clone(), _v1.copy(to).sub(from).setY(0).normalize(), 2);
      this.emit(p.element, to, 10, { speed: 7, life: 0.4 });
      this.fx.flash(to, E.color, 0.9 * scale, 0.15);
      from = to;
      cur = this.world.nearestHostile(cur.pos, c.team, 10 * Math.sqrt(scale), null, -1, null, hitSet);
      this.after(0.07, () => step(j + 1));
    };
    step(0);
  }
  bolt(from, to, el, scale = 1) {
    const g = new THREE.Group();
    const segs = 8;
    const pts = [from.clone()];
    const d = to.clone().sub(from);
    const len = d.length();
    const side = new THREE.Vector3(-d.z, 0, d.x).normalize();
    for (let k = 1; k < segs; k++) {
      const pt = from.clone().addScaledVector(d, k / segs);
      pt.addScaledVector(side, rand(-1, 1) * len * 0.06); pt.y += rand(-1, 1) * len * 0.05;
      pts.push(pt);
    }
    pts.push(to.clone());
    const m1 = this.mat(el);
    const m2 = new THREE.MeshBasicMaterial({ color: this.isDark(el) ? 0x000000 : 0xffffff, transparent: true, blending: this.isDark(el) ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false });
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1];
      const L = a.distanceTo(b);
      for (const [m, w] of [[m1, 0.28 * scale], [m2, 0.08 * scale]]) {
        const s = new THREE.Mesh(G.seg, m);
        s.position.copy(a); s.lookAt(b); s.scale.set(w, w, L);
        g.add(s);
      }
    }
    this.fx.spawn(g, 0.25, (t) => { m1.uniforms.opacity.value = 1 - t; m2.opacity = 1 - t; m1.uniforms.time.value += 0.05; });
  }

  singularity(p, scale, i, count, st) {
    const c = p.caster;
    const a = this.aim(c, p, 20);
    const point = a.target ? a.target.pos.clone() : c.pos.clone().addScaledVector(a.f, 10);
    if (count > 1) { const ang = (i / count) * TAU; const sp = st.spread ?? 6; point.x += Math.cos(ang) * sp * (i ? 1 : 0); point.z += Math.sin(ang) * sp * (i ? 1 : 0); }
    point.y = this.world.getHeight(point.x, point.z) + 2.6 * Math.sqrt(scale);
    const s = scale * (count > 1 ? 0.75 : 1);
    const E = ELEMENTS[p.element];
    const g = new THREE.Group();
    const core = new THREE.Mesh(G.sphere, new THREE.MeshBasicMaterial({ color: 0x000000 }));
    const halo = new THREE.Mesh(G.sphere, this.mat(p.element, { opacity: 0.8 }));
    halo.material.uniforms.rimPow.value = 0.8;
    const disc = new THREE.Mesh(G.ring, this.mat(p.element));
    disc.rotation.x = 0.5;
    const disc2 = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color: E.color2, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    disc2.rotation.x = -0.3; disc2.rotation.z = 0.6;
    g.add(halo, core, disc, disc2);
    g.position.copy(point);
    const dur = 4;
    const pullR = 13 * s;
    let tick = 0;
    this.sfx('domain', c, { element: 'void', dur });
    this.add({
      mesh: g, dur,
      update: (dt, self) => {
        const open = Math.min(1, self.t / 0.4);
        const pulse = 1 + Math.sin(self.t * 12) * 0.06;
        core.scale.setScalar(1.1 * s * open * pulse);
        halo.scale.setScalar(1.5 * s * open);
        disc.scale.setScalar(4.2 * s * open); disc.rotation.z += dt * 3;
        disc2.scale.setScalar(3.2 * s * open); disc2.rotation.y += dt * 2;
        // inward spiral particles
        for (let k = 0; k < 2; k++) {
          const ang = rand(0, TAU), r = pullR * rand(0.5, 0.9);
          const pp = _v1.set(point.x + Math.cos(ang) * r, point.y + rand(-2, 2), point.z + Math.sin(ang) * r);
          const vv = _v2.copy(point).sub(pp).multiplyScalar(1.6);
          vv.x += -Math.sin(ang) * 6; vv.z += Math.cos(ang) * 6;
          this.particles.burst({ pos: pp, count: 1, color: E.color, color2: E.color2, speed: 0, dir: vv.clone().normalize(), spread: 0, life: 0.6, size: 0.6, sizeEnd: 0.1, drag: 0, shape: E.particle.shape });
          const last = this.particles.add.count - 1;
          if (last >= 0) { this.particles.add.vel[last * 3] = vv.x; this.particles.add.vel[last * 3 + 1] = vv.y; this.particles.add.vel[last * 3 + 2] = vv.z; }
        }
        for (const e of this.hostiles(p.team)) {
          const dx = point.x - e.pos.x, dz = point.z - e.pos.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < pullR * pullR) {
            const d = Math.sqrt(d2) || 1;
            const pull = (e.isBoss ? 3 : 16) * (1 - d / pullR) + 3;
            e.vel.x += (dx / d) * pull * dt * 4; e.vel.z += (dz / d) * pull * dt * 4;
            if (!e.isBoss && d > 1.5) e.vel.y = Math.max(e.vel.y, 1.2);
          }
        }
        tick -= dt;
        if (tick <= 0) {
          tick = 0.3;
          for (const e of this.hostiles(p.team)) if ((point.x - e.pos.x) ** 2 + (point.z - e.pos.z) ** 2 < (pullR * 0.6) ** 2) this.hit(p, e, 1, this.center(e, new THREE.Vector3()), null, 0);
        }
      },
      end: (aborted) => {
        if (aborted) return;
        this.fx.flash(point, E.color, 6 * s, 0.4);
        this.fx.ring(point.clone().setY(this.world.getHeight(point.x, point.z)), E.color, 10 * s, 0.6);
        this.emit(p.element, point, 50, { speed: 18 * Math.sqrt(s), life: 0.8, size: 1 });
        this.shake(c, 0.45);
        this.sfx('explosion', c, { element: p.element, big: true });
        for (const e of this.hostiles(p.team)) {
          const d2 = (point.x - e.pos.x) ** 2 + (point.z - e.pos.z) ** 2;
          if (d2 < (7 * s + e.radius) ** 2) {
            const kd = new THREE.Vector3(e.pos.x - point.x, 0.7, e.pos.z - point.z).normalize();
            this.hit(p, e, 6, this.center(e, new THREE.Vector3()), kd, 12);
          }
        }
      },
    });
  }
}

export { pick };
