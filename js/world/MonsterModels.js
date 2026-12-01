import * as THREE from 'three';
import { MeshKit } from '../character/CharacterBuilder.js';
import { damp } from '../core/utils.js';

const { part, spike, bake, UNIT_SOFT: UNIT } = MeshKit;   // smooth creature shapes (Expansion 8.1)

// Non-humanoid procedural creature rigs. Each returns { root, body, animate(dt, s), height, joints }.

export function buildSlime(color = 0x5ad0ff, scale = 1, eye = 0xffffff) {
  const root = new THREE.Group();
  const body = MeshKit.joint(root, 0, 0, 0);
  body.scale.setScalar(scale);
  part(body, UNIT.sphere, color, 0, 0.55, 0, 0.75, 0.6, 0.75);
  part(body, UNIT.sphere, 0xffffff, -0.25, 0.85, 0.35, 0.12, 0.08, 0.06, { glow: true });
  for (const s of [-1, 1]) {
    part(body, UNIT.sphere, 0x101018, s * 0.22, 0.65, 0.66, 0.09, 0.13, 0.05, { glow: true });
    part(body, UNIT.sphere, eye, s * 0.2, 0.69, 0.7, 0.03, 0.04, 0.02, { glow: true });
  }
  spike(body, UNIT.cone, color, new THREE.Vector3(0, 1.08, 0), new THREE.Vector3(0.2, 1, 0), 0.25, 0.12);
  bake(root, true);
  let t = Math.random() * 10;
  return {
    root, body, height: 1.2 * scale, joints: { body },
    animate(dt, s) {
      t += dt * (s.move > 0.1 ? 9 : 3);
      const sq = Math.sin(t) * (s.move > 0.1 ? 0.18 : 0.06);
      let atk = 0;
      if (s.action === 'slash1' || s.action === 'stab') atk = Math.sin(s.actionT * Math.PI) * 0.4;
      body.scale.set(scale * (1 + sq - atk * 0.3), scale * (1 - sq + atk), scale * (1 + sq - atk * 0.3));
      body.position.y = Math.max(0, Math.sin(t)) * (s.move > 0.1 ? 0.35 : 0) * scale + atk * 0.5;
      if (s.dead) { body.scale.y = damp(body.scale.y, 0.05, 6, dt); }
    },
  };
}

export function buildWolf(color = 0x6a6a7a, scale = 1, eye = 0xff3030, opts = {}) {
  const root = new THREE.Group();
  const body = MeshKit.joint(root, 0, 0.9, 0);
  body.scale.setScalar(scale);
  part(body, UNIT.sphere, color, 0, 0, 0, 0.42, 0.4, 0.85);
  part(body, UNIT.sphere, color, 0, 0.15, 0.45, 0.45, 0.45, 0.5);
  const head = MeshKit.joint(body, 0, 0.25, 0.95);
  part(head, UNIT.sphere, color, 0, 0, 0, 0.3, 0.28, 0.32);
  part(head, UNIT.box, color, 0, -0.06, 0.32, 0.2, 0.16, 0.36);
  part(head, UNIT.sphere, 0x101010, 0, -0.02, 0.5, 0.05, 0.05, 0.05);
  for (const s of [-1, 1]) {
    spike(head, UNIT.cone4, color, new THREE.Vector3(s * 0.14, 0.2, -0.05), new THREE.Vector3(s * 0.3, 1, -0.2), 0.22, 0.08, { flat: 0.5 });
    part(head, UNIT.sphere, eye, s * 0.13, 0.06, 0.25, 0.05, 0.035, 0.03, { glow: true, boost: 1.6 });
  }
  if (opts.horns) for (const s of [-1, 1]) spike(head, UNIT.cone, 0xe8dcc0, new THREE.Vector3(s * 0.15, 0.2, 0.05), new THREE.Vector3(s * 0.6, 0.8, 0.5), 0.5, 0.07);
  for (let i = 0; i < 4; i++) spike(body, UNIT.cone4, opts.spikeColor || 0x2a2a3a, new THREE.Vector3(0, 0.35, 0.4 - i * 0.3), new THREE.Vector3(0, 1, -0.5), 0.25, 0.06, { flat: 0.4 });
  const legs = [];
  for (const [x, z] of [[0.25, 0.55], [-0.25, 0.55], [0.25, -0.55], [-0.25, -0.55]]) {
    const l = MeshKit.joint(body, x, -0.15, z);
    part(l, UNIT.cyl, color, 0, -0.3, 0, 0.1, 0.6, 0.1);
    part(l, UNIT.sphere, 0x2a2a2a, 0, -0.65, 0.05, 0.11, 0.07, 0.15);
    legs.push(l);
  }
  const tail = MeshKit.joint(body, 0, 0.1, -0.8);
  spike(tail, UNIT.cone, color, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.5, -1), 0.7, 0.12);
  bake(root, true);
  let ph = 0;
  return {
    root, body, height: 1.5 * scale, joints: { body, head, tail },
    animate(dt, s) {
      ph += dt * (2 + (s.speed || 0) * 1.4);
      const mv = Math.min(1, s.move || 0);
      legs.forEach((l, i) => { l.rotation.x = Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.8 * mv; });
      tail.rotation.y = Math.sin(ph * 0.7) * 0.4;
      let pitch = 0, lunge = 0;
      if (s.action === 'slash1' || s.action === 'stab') { const k = s.actionT; pitch = k < 0.4 ? -0.3 * (k / 0.4) : 0.4 * Math.sin((k - 0.4) / 0.6 * Math.PI); lunge = k > 0.4 ? Math.sin((k - 0.4) / 0.6 * Math.PI) * 0.5 : 0; }
      if (s.action === 'roar') { head.rotation.x = damp(head.rotation.x, -0.7, 10, dt); } else head.rotation.x = damp(head.rotation.x, pitch * -1 + Math.sin(ph * 0.5) * 0.05, 12, dt);
      body.rotation.x = damp(body.rotation.x, pitch * 0.5, 12, dt);
      body.position.y = 0.9 * scale + Math.abs(Math.sin(ph)) * 0.08 * mv * scale + lunge * 0.3 * scale;
      body.position.z = lunge * scale;
      if (s.dead) { body.rotation.z = damp(body.rotation.z, Math.PI / 2, 6, dt); body.position.y = 0.4 * scale; }
    },
  };
}

export function buildGolem(color = 0x8a8078, core = 0x60e0ff, scale = 1) {
  const root = new THREE.Group();
  const body = MeshKit.joint(root, 0, 0, 0);
  body.scale.setScalar(scale);
  const torso = MeshKit.joint(body, 0, 1.6, 0);
  part(torso, UNIT.box, color, 0, 0.5, 0, 1.5, 1.2, 1.0, { ry: 0.05 });
  part(torso, UNIT.box, color, 0, -0.2, 0, 1.0, 0.6, 0.8);
  part(torso, UNIT.oct, core, 0, 0.5, 0.52, 0.25, 0.3, 0.1, { glow: true, boost: 1.8 });
  for (let i = 0; i < 4; i++) part(torso, UNIT.box, 0x5a8a4a, -0.5 + i * 0.35, 1.12, -0.2, 0.3, 0.1, 0.4);
  const head = MeshKit.joint(torso, 0, 1.25, 0.1);
  part(head, UNIT.box, color, 0, 0.15, 0, 0.55, 0.45, 0.55);
  for (const s of [-1, 1]) part(head, UNIT.box, core, s * 0.13, 0.18, 0.28, 0.1, 0.06, 0.02, { glow: true, boost: 2 });
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = MeshKit.joint(torso, s * 0.95, 0.8, 0);
    part(sh, UNIT.sphere, color, 0, 0, 0, 0.42, 0.42, 0.42);
    part(sh, UNIT.box, color, 0, -0.6, 0, 0.45, 0.9, 0.45);
    part(sh, UNIT.box, color, 0, -1.25, 0.05, 0.6, 0.55, 0.6);
    arms.push(sh);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const l = MeshKit.joint(body, s * 0.4, 1.4, 0);
    part(l, UNIT.box, color, 0, -0.7, 0, 0.5, 1.4, 0.55);
    legs.push(l);
  }
  bake(root, true);
  let ph = 0;
  return {
    root, body, height: 3.4 * scale, joints: { torso, head },
    animate(dt, s) {
      ph += dt * (s.speed || 0) * 1.0;
      const mv = Math.min(1, s.move || 0);
      legs[0].rotation.x = Math.sin(ph) * 0.5 * mv; legs[1].rotation.x = -Math.sin(ph) * 0.5 * mv;
      let ax = Math.sin(ph) * 0.3 * mv, slam = 0;
      if (s.action === 'slash3' || s.action === 'slash1' || s.action === 'stab') { const k = s.actionT; slam = k < 0.45 ? -2.6 * (k / 0.45) : -2.6 + 3.0 * Math.min(1, (k - 0.45) / 0.15); }
      arms[0].rotation.x = damp(arms[0].rotation.x, slam || ax, 18, dt); arms[1].rotation.x = damp(arms[1].rotation.x, slam || -ax, 18, dt);
      torso.rotation.x = damp(torso.rotation.x, slam ? -slam * 0.12 : 0.05, 10, dt);
      torso.position.y = 1.6 + Math.abs(Math.sin(ph)) * 0.05;
      if (s.dead) { body.rotation.x = damp(body.rotation.x, -Math.PI / 2, 4, dt); }
    },
  };
}

export function buildDragon(color = 0x8a2a2a, belly = 0xe8b080, scale = 1, eye = 0xffd040) {
  const root = new THREE.Group();
  const body = MeshKit.joint(root, 0, 2.2, 0);
  body.scale.setScalar(scale);
  part(body, UNIT.sphere, color, 0, 0, 0, 1.2, 1.1, 2.2);
  part(body, UNIT.sphere, belly, 0, -0.35, 0.2, 0.95, 0.8, 1.8);
  for (let i = 0; i < 6; i++) spike(body, UNIT.cone4, 0x2a1010, new THREE.Vector3(0, 1.0 - Math.abs(i - 2) * 0.05, 1.4 - i * 0.6), new THREE.Vector3(0, 1, -0.4), 0.6, 0.18, { flat: 0.35 });
  // neck chain
  const neck = [];
  let parent = body;
  for (let i = 0; i < 4; i++) {
    const n = MeshKit.joint(parent, 0, i === 0 ? 0.5 : 0.1, i === 0 ? 1.9 : 0.55);
    n.rotation.x = i === 0 ? -0.6 : 0.15;
    part(n, UNIT.sphere, color, 0, 0, 0.3, 0.5 - i * 0.05, 0.5 - i * 0.05, 0.45);
    spike(n, UNIT.cone4, 0x2a1010, new THREE.Vector3(0, 0.4, 0.2), new THREE.Vector3(0, 1, -0.5), 0.4, 0.12, { flat: 0.3 });
    neck.push(n); parent = n;
  }
  const head = MeshKit.joint(parent, 0, 0.1, 0.6);
  head.rotation.x = 0.4;
  part(head, UNIT.box, color, 0, 0.1, 0.3, 0.8, 0.55, 1.0);
  part(head, UNIT.box, color, 0, 0.0, 0.95, 0.6, 0.35, 0.7);
  for (const s of [-1, 1]) {
    part(head, UNIT.sphere, eye, s * 0.33, 0.28, 0.6, 0.1, 0.07, 0.08, { glow: true, boost: 1.8 });
    spike(head, UNIT.cone, 0xe8dcc0, new THREE.Vector3(s * 0.28, 0.35, 0.0), new THREE.Vector3(s * 0.3, 0.5, -1), 1.0, 0.12);
    spike(head, UNIT.cone, 0xe8dcc0, new THREE.Vector3(s * 0.2, -0.05, 1.25), new THREE.Vector3(0, -1, 0.2), 0.18, 0.04);
  }
  const jaw = MeshKit.joint(head, 0, -0.15, 0.4);
  part(jaw, UNIT.box, belly, 0, -0.1, 0.45, 0.55, 0.18, 0.9);
  // wings
  const wings = [];
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.lineTo(1.2, 1.4); shape.lineTo(4.2, 1.8); shape.quadraticCurveTo(3.6, 0.6, 4.0, -0.4); shape.quadraticCurveTo(3.0, -0.2, 2.7, -1.4);
  shape.quadraticCurveTo(2.0, -0.6, 1.4, -1.6); shape.quadraticCurveTo(0.9, -0.8, 0.2, -1.2); shape.lineTo(0, 0);
  const mem = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false });
  for (const s of [1, -1]) {
    const w = MeshKit.joint(body, s * 0.7, 0.8, 0.6);
    w.scale.x = s;
    part(w, mem, 0x5a1a1a, 0, 0, 0, 1, 1, 1, { rx: Math.PI / 2 });
    spike(w, UNIT.cyl, 0x2a1010, new THREE.Vector3(0, 0, 0), new THREE.Vector3(1.2, 0, 1.4), 1.85, 0.09);
    spike(w, UNIT.cyl, 0x2a1010, new THREE.Vector3(1.2, 0, 1.4), new THREE.Vector3(3, 0, 0.4), 3.05, 0.07);
    wings.push(w);
  }
  // legs
  const legs = [];
  for (const [x, z] of [[0.8, 1.2], [-0.8, 1.2], [0.8, -1.2], [-0.8, -1.2]]) {
    const l = MeshKit.joint(body, x, -0.5, z);
    part(l, UNIT.cyl, color, 0, -0.6, 0, 0.3, 1.2, 0.3);
    part(l, UNIT.box, color, 0, -1.3, 0.2, 0.45, 0.3, 0.7);
    for (let k = -1; k <= 1; k++) spike(l, UNIT.cone, 0xe8dcc0, new THREE.Vector3(k * 0.15, -1.35, 0.55), new THREE.Vector3(0, -0.3, 1), 0.25, 0.05);
    legs.push(l);
  }
  // tail
  const tail = [];
  parent = body;
  for (let i = 0; i < 7; i++) {
    const t = MeshKit.joint(parent, 0, i === 0 ? 0.1 : 0, i === 0 ? -2.0 : -0.6);
    t.rotation.x = i === 0 ? 0.25 : 0.05;
    const r = 0.55 - i * 0.07;
    part(t, UNIT.sphere, color, 0, 0, -0.3, r, r, 0.45);
    spike(t, UNIT.cone4, 0x2a1010, new THREE.Vector3(0, r * 0.8, -0.3), new THREE.Vector3(0, 1, -0.5), 0.35 - i * 0.03, 0.1, { flat: 0.3 });
    tail.push(t); parent = t;
  }
  spike(parent, UNIT.cone4, 0x2a1010, new THREE.Vector3(0, 0, -0.6), new THREE.Vector3(0, 0, -1), 0.8, 0.35, { flat: 0.2 });
  bake(root, true);
  let ph = 0, tt = 0;
  return {
    root, body, height: 5 * scale, joints: { body, head, jaw }, mouth: jaw,
    animate(dt, s) {
      tt += dt; ph += dt * (s.speed || 0) * 0.5;
      const mv = Math.min(1, s.move || 0);
      legs.forEach((l, i) => { l.rotation.x = Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5 * mv; });
      tail.forEach((t, i) => { t.rotation.y = Math.sin(tt * 1.5 - i * 0.5) * 0.15; });
      const flap = s.flying ? Math.sin(tt * 4) * 0.7 : Math.sin(tt * 1.2) * 0.1 + 0.9;
      wings.forEach((w) => { w.rotation.z = (s.flying ? flap * 0.6 : 0.2) * Math.sign(w.scale.x); w.rotation.y = (s.flying ? 0 : 0.9) * Math.sign(w.scale.x) * -1; });
      let open = 0.05, rear = 0;
      if (s.action === 'cast' || s.action === 'castUp' || s.action === 'roar') open = 0.7;
      if (s.action === 'slash1' || s.action === 'slash3') { rear = Math.sin(s.actionT * Math.PI) * 0.35; }
      jaw.rotation.x = damp(jaw.rotation.x, open, 10, dt);
      head.rotation.x = damp(head.rotation.x, 0.4 + (s.action === 'roar' ? -0.5 : 0) + rear, 8, dt);
      body.rotation.x = damp(body.rotation.x, -rear, 8, dt);
      body.position.y = 2.2 * scale + Math.sin(tt * 1.5) * 0.06 * scale + (s.flying ? 4 * scale : 0);
      if (s.dead) { body.rotation.z = damp(body.rotation.z, Math.PI / 2, 2, dt); body.position.y = 1.2 * scale; }
    },
  };
}

export function buildGriffin(scale = 1, body = 0xc8a060, head = 0xf4f0e8) {
  const root = new THREE.Group();
  const b = MeshKit.joint(root, 0, 1.15, 0);
  b.scale.setScalar(scale);
  part(b, UNIT.sphere, body, 0, 0, -0.1, 0.5, 0.48, 0.95);
  part(b, UNIT.sphere, head, 0, 0.18, 0.55, 0.52, 0.55, 0.5);
  const hd = MeshKit.joint(b, 0, 0.55, 0.95);
  part(hd, UNIT.sphere, head, 0, 0, 0, 0.3, 0.32, 0.32);
  spike(hd, UNIT.cone, 0xffc020, new THREE.Vector3(0, -0.02, 0.22), new THREE.Vector3(0, -0.4, 1), 0.35, 0.1);
  for (const s of [-1, 1]) { part(hd, UNIT.sphere, 0x101010, s * 0.15, 0.08, 0.2, 0.05, 0.05, 0.04, { glow: true }); spike(hd, UNIT.cone4, head, new THREE.Vector3(s * 0.12, 0.25, -0.1), new THREE.Vector3(s * 0.4, 0.6, -1), 0.3, 0.06, { flat: 0.4 }); }
  const legs = [];
  for (const [x, z] of [[0.28, 0.55], [-0.28, 0.55], [0.28, -0.6], [-0.28, -0.6]]) {
    const l = MeshKit.joint(b, x, -0.2, z);
    part(l, UNIT.cyl, z > 0 ? 0xe8c070 : body, 0, -0.4, 0, 0.11, 0.8, 0.11);
    part(l, UNIT.sphere, 0xffc020, 0, -0.82, 0.05, 0.12, 0.06, 0.16);
    legs.push(l);
  }
  const wings = [];
  for (const s of [1, -1]) {
    const w = MeshKit.joint(b, s * 0.35, 0.35, 0.3);
    w.scale.x = s;
    for (let k = 0; k < 7; k++) {
      const f = k / 6;
      spike(w, UNIT.sphereLo, k > 4 ? 0x8a6a40 : head, new THREE.Vector3(0.1 + f * 1.3, 0.1 + f * 0.3, 0), new THREE.Vector3(0.6 + f, -0.2, -0.9), 0.9 + f * 0.4, 0.09, { flat: 0.25 });
    }
    wings.push(w);
  }
  const tail = MeshKit.joint(b, 0, 0.1, -1.0);
  spike(tail, UNIT.cyl, body, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.3, -1), 0.8, 0.05);
  part(tail, UNIT.sphere, 0x8a6a40, 0, -0.25, -0.8, 0.12, 0.12, 0.2);
  bake(root, true);
  let ph = 0, t = 0;
  return {
    root, body: b, height: 2 * scale, joints: { body: b, head: hd },
    animate(dt, s) {
      t += dt; ph += dt * (2 + (s.speed || 0) * 1.2);
      const mv = Math.min(1, s.move || 0);
      legs.forEach((l, i) => { l.rotation.x = s.flying ? 0.6 : Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.7 * mv; });
      const flap = s.flying ? Math.sin(t * 6) * 0.7 : 0.15 + Math.sin(t * 1.5) * 0.05;
      wings.forEach((w) => { w.rotation.z = (s.flying ? flap : 0.1) * Math.sign(w.scale.x); w.rotation.y = (s.flying ? 0 : 1.1) * Math.sign(w.scale.x); });
      let lunge = 0;
      if (s.action === 'stab' || s.action === 'slash1') lunge = Math.sin(s.actionT * Math.PI);
      hd.rotation.x = damp(hd.rotation.x, lunge * 0.6, 12, dt);
      b.position.y = 1.15 * scale + (s.flying ? Math.sin(t * 3) * 0.1 : Math.abs(Math.sin(ph)) * 0.06 * mv);
      b.position.z = lunge * 0.6 * scale;
      if (s.dead) { b.rotation.z = damp(b.rotation.z, Math.PI / 2, 5, dt); b.position.y = 0.5 * scale; }
    },
  };
}

export function buildRam(scale = 1) {
  const root = new THREE.Group();
  const b = MeshKit.joint(root, 0, 0, 0);
  b.scale.setScalar(scale);
  part(b, UNIT.box, 0x4a2a1a, 0, 1, 0, 2.6, 0.6, 5);
  for (const [x, z] of [[1.4, 1.6], [-1.4, 1.6], [1.4, -1.6], [-1.4, -1.6]]) part(b, UNIT.cyl, 0x2a1a10, x, 0.7, z, 0.7, 0.25, 0.7, { rz: Math.PI / 2 });
  for (const s of [-1, 1]) part(b, UNIT.box, 0x2a1a10, s * 1.1, 2.4, 0, 0.3, 2.6, 4.4);
  part(b, UNIT.box, 0x3a1010, 0, 3.8, 0, 2.8, 0.3, 5, { rx: 0.05 });
  const log = MeshKit.joint(b, 0, 2, 0);
  part(log, UNIT.cyl, 0x6a4a2a, 0, 0, 0.5, 0.45, 6, 0.45, { rx: Math.PI / 2 });
  part(log, UNIT.cone, 0x5a5a64, 0, 0, 3.8, 0.6, 1, 0.6, { rx: Math.PI / 2 });
  spike(log, UNIT.cone, 0xff3030, new THREE.Vector3(0, 0.4, 3.4), new THREE.Vector3(0, 1, 0.3), 0.6, 0.15, { glow: true });
  bake(root, true);
  return {
    root, body: b, height: 4 * scale,
    animate(dt, s) { log.position.z = (s.action === 'stab' ? Math.sin(s.actionT * Math.PI) * 1.5 : 0); if (s.dead) b.rotation.z = damp(b.rotation.z, 0.5, 3, dt); },
  };
}

export function buildCatapult(scale = 1) {
  const root = new THREE.Group();
  const b = MeshKit.joint(root, 0, 0, 0);
  b.scale.setScalar(scale);
  part(b, UNIT.box, 0x3a2418, 0, 0.8, 0, 3, 0.5, 4);
  for (const [x, z] of [[1.5, 1.4], [-1.5, 1.4], [1.5, -1.4], [-1.5, -1.4]]) part(b, UNIT.cyl, 0x2a1a10, x, 0.6, z, 0.6, 0.25, 0.6, { rz: Math.PI / 2 });
  for (const s of [-1, 1]) part(b, UNIT.box, 0x2a1a10, s * 1, 2, 0.4, 0.3, 2.4, 0.3);
  part(b, UNIT.box, 0x1a1010, 0, 1.2, -1.2, 2.4, 0.8, 1);
  const arm = MeshKit.joint(b, 0, 2.8, 0.4);
  part(arm, UNIT.box, 0x6a4a2a, 0, 0, -1.6, 0.35, 0.35, 4);
  part(arm, UNIT.sphere, 0x2a1a10, 0, 0.3, -3.5, 0.6, 0.3, 0.6);
  part(arm, UNIT.sphere, 0xff5020, 0, 0.6, -3.5, 0.4, 0.4, 0.4, { glow: true });
  arm.rotation.x = 0.5;
  bake(root, true);
  return {
    root, body: b, height: 4 * scale,
    animate(dt, s) { const k = s.action === 'cast' ? s.actionT : 0; arm.rotation.x = damp(arm.rotation.x, k > 0.4 && k < 0.7 ? -1.4 : 0.5, k > 0.4 ? 30 : 3, dt); if (s.dead) b.rotation.z = damp(b.rotation.z, 0.6, 3, dt); },
  };
}
