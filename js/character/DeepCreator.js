import * as THREE from 'three';
import { BUILD_HOOK, MeshKit } from './CharacterBuilder.js';

// ================================================================================================
// Expansion Update 8 · Deep 3D Character Creator (layered on top of every original option).
// New look fields live in profile.look and are merged into the player rig at build time:
//   gender, height / build / torso / limbs / head sliders, face & eye shapes, separate left/right
//   eye colours (heterochromia) + glow, modular front & back hair with a highlight tint, colourable
//   accessories (horns, elf ears, tail, halo, eye patch, glasses, battle scars), layered outfit styles
//   with primary/secondary colours, and a custom mana-aura colour. A big 🎲 Randomize rolls every
//   trait. Extra parts are baked into the existing joint meshes, so they add no draw calls.
// ================================================================================================
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => +(a + Math.random() * (b - a)).toFixed(2);
const hex = () => '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0');
export const LOOK_DEFAULT = { gender: 'male', height: 1, build: 1, torso: 1, limbs: 1, head: 1, face: 'oval', eyeShape: 'round', eyeL: null, eyeR: null, eyeGlow: 1,
  front: 'none', back: 'none', hl: null, acc: {}, outfit: 'none', outA: '#2a3a6a', outB: '#e8c060', aura: null, cloth: null };
export const FACES = { oval: 'Oval', round: 'Round', sharp: 'Sharp', square: 'Square', soft: 'Soft' };
export const EYES = { round: 'Round', sharp: 'Sharp', sleepy: 'Sleepy', big: 'Big Anime', cat: 'Cat' };
export const FRONT = { none: 'Original', blunt: 'Blunt Bangs', side: 'Side-Swept', parted: 'Center Part', spiky: 'Spiky Fringe', curtain: 'Face-Framing Locks' };
export const BACK = { none: 'Original', bob: 'Short Bob', long: 'Long', veryLong: 'Floor-Length', lowTail: 'Low Ponytail', wild: 'Wild Spikes' };
export const ACCS = { horns: ['Demon Horns', '#2a1a24'], ears: ['Elf Ears', '#f2d2b6'], tail: ['Dragon / Beast Tail', '#8a2a2a'], halo: ['Divine Halo', '#ffe680'], patch: ['Eye Patch', '#1a1a1a'], glasses: ['Glasses', '#c0c8d8'], scars: ['Battle Scars', '#8a3038'] };
export const OUTFITS = { none: 'Original only', academy: 'Academy Uniform', kimono: 'Kimono', gothic: 'Gothic Dress', military: 'Military Coat', idol: 'Idol Stage Outfit' };
const SKINS = ['#fdf0e6', '#f6dcc6', '#f2d2b6', '#e8c09a', '#e0b18f', '#c58c66', '#a8714c', '#8d5a3e', '#5c3a28', '#3e2618', '#d8e6d0', '#cfc6e6', '#b89cb8', '#a85a6a', '#6a8ab0', '#e8e8f0'];

export class DeepCreator {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    const pl = game.player, rb = pl.rebuild.bind(pl);
    pl.rebuild = () => {
      const L = this.look;
      BUILD_HOOK.extra = { scale: L.height, bulk: L.build * (L.gender === 'female' ? 0.9 : 1), face: L.face, eyeShape: L.eyeShape, eyeL: L.eyeL, eyeR: L.eyeR, eyeGlow: L.eyeGlow, ...(L.cloth ? { clothColor: L.cloth } : {}) };
      BUILD_HOOK.post = (rig, a) => this.post(rig, a, L);
      try { rb(); } finally { BUILD_HOOK.extra = null; BUILD_HOOK.post = null; }
      if (L.aura && pl.rig?.aura) { const u = pl.rig.aura.material.uniforms; u.c1.value.set(L.aura); u.c2.value.set(L.aura).offsetHSL(0.08, 0, 0.15); }
    };
    this.patchCreator();
    pl.rebuild(); pl.recalc(false);
  }
  get look() { const p = this.game.state.profile; if (!p.look || !p.look._v) { p.look = Object.assign({}, LOOK_DEFAULT, p.look || {}, { _v: 1 }); p.look.acc = { ...(p.look.acc || {}) }; } return p.look; }   // one live object

  // ---------------------------------------------------------------------------------------------
  // extra geometry, baked with the rig (head / torso / hips / shoulder joints)
  post(rig, a, L) {
    const { part, spike, UNIT_SOFT: UNIT } = MeshKit, J = rig.joints, head = J.head, torso = J.torso, hips = J.hips, V = (x, y, z) => new THREE.Vector3(x, y, z);
    const hair = a.hairColor, hl = L.hl || hair, A = L.acc || {};
    // proportions
    head.scale.setScalar(L.head || 1);
    torso.scale.y = L.torso || 1;
    for (const k of ['legL', 'legR', 'shoulderL', 'shoulderR']) J[k].scale.y = L.limbs || 1;
    hips.position.y = 0.95 + 0.86 * ((L.limbs || 1) - 1);
    for (const k of ['handL', 'handR']) if (J[k]) J[k].scale.y = 1 / (L.limbs || 1);   // keep weapons and hands undistorted
    // gender
    if (L.gender === 'female') {
      for (const s of [-1, 1]) { part(head, UNIT.box, 0x101018, s * 0.08, 0.226, 0.19, 0.062, 0.009, 0.01, { rz: s * 0.22 }); part(torso, UNIT.sphere, a.armorColor, s * 0.065, 0.34, 0.085, 0.075, 0.07, 0.06); }
      part(hips, UNIT.sphere, a.clothColor, 0, -0.02, 0, 0.2 * a.bulk, 0.11, 0.14);
    }
    // modular front hair (bangs)
    const tip = (x, y, z, sx, sy, sz, o = {}) => { part(head, UNIT.box, hair, x, y, z, sx, sy, sz, o); part(head, UNIT.box, hl, x, y - sy * 0.45, z + 0.002, sx * 0.9, sy * 0.18, sz, o); };
    switch (L.front) {
      case 'blunt': for (let i = -2.5; i <= 2.5; i++) tip(i * 0.055, 0.31, 0.19, 0.056, 0.11, 0.03); break;
      case 'side': for (let i = -2; i <= 2; i++) tip(i * 0.06 + 0.02, 0.3 - i * 0.012, 0.19, 0.06, 0.13, 0.03, { rz: 0.45 }); break;
      case 'parted': for (const s of [-1, 1]) for (let i = 0; i < 3; i++) tip(s * (0.035 + i * 0.05), 0.31 - i * 0.015, 0.19, 0.05, 0.12, 0.03, { rz: s * -0.35 }); break;
      case 'spiky': for (let i = -2; i <= 2; i++) spike(head, UNIT.cone, i % 2 ? hl : hair, V(i * 0.055, 0.36, 0.17), V(i * 0.2, -1, 0.35), 0.16, 0.035); break;
      case 'curtain': for (const s of [-1, 1]) { tip(s * 0.17, 0.13, 0.12, 0.05, 0.3, 0.05); tip(s * 0.09, 0.3, 0.19, 0.07, 0.1, 0.03, { rz: s * -0.5 }); } break;
      default: break;
    }
    // modular back hair
    switch (L.back) {
      case 'bob': part(head, UNIT.sphere, hair, 0, 0.13, -0.06, 0.22, 0.17, 0.19); part(head, UNIT.sphere, hl, 0, 0.02, -0.06, 0.2, 0.06, 0.17); break;
      case 'long': part(head, UNIT.box, hair, 0, -0.08, -0.14, 0.34, 0.5, 0.07); part(head, UNIT.box, hl, 0, -0.3, -0.14, 0.32, 0.1, 0.075); break;
      case 'veryLong': part(head, UNIT.box, hair, 0, -0.32, -0.16, 0.34, 0.98, 0.07); part(head, UNIT.box, hl, 0, -0.76, -0.16, 0.3, 0.14, 0.075); break;
      case 'lowTail': part(head, UNIT.cyl, hair, 0, -0.18, -0.17, 0.06, 0.5, 0.06); part(head, UNIT.sphere, hl, 0, -0.44, -0.17, 0.07, 0.07, 0.07); part(head, UNIT.sphere, a.trimColor, 0, 0.05, -0.17, 0.05, 0.04, 0.05); break;
      case 'wild': for (let i = 0; i < 6; i++) spike(head, UNIT.cone, i % 2 ? hl : hair, V((i - 2.5) * 0.06, 0.25 - (i % 3) * 0.06, -0.15), V((i - 2.5) * 0.3, -0.4 - (i % 2) * 0.4, -1), 0.24, 0.05); break;
      default: break;
    }
    // fantasy accessories (colourable)
    if (A.horns) for (const s of [-1, 1]) spike(head, UNIT.cone, A.horns, V(s * 0.11, 0.36, -0.01), V(s * 0.45, 1, -0.35), 0.22, 0.04);
    if (A.ears) for (const s of [-1, 1]) spike(head, UNIT.cone, A.ears, V(s * 0.19, 0.2, -0.01), V(s, 0.45, -0.2), 0.2, 0.035, { flat: 0.45 });
    if (A.halo) { const g = new THREE.Group(); g.position.set(0, 0.55, -0.04); g.rotation.x = -0.3; head.add(g); part(g, new THREE.TorusGeometry(0.17, 0.014, 6, 28), A.halo, 0, 0, 0, 1, 1, 1, { rx: Math.PI / 2, glow: true, boost: 1.5 }); }
    if (A.patch) { part(head, UNIT.box, A.patch, -0.075, 0.19, 0.2, 0.085, 0.075, 0.014); part(head, UNIT.box, A.patch, 0, 0.24, 0.18, 0.4, 0.012, 0.012, { rz: -0.15 }); }
    if (A.glasses) { for (const s of [-1, 1]) part(head, new THREE.TorusGeometry(0.042, 0.006, 5, 20), A.glasses, s * 0.075, 0.19, 0.205, 1, 1, 1); part(head, UNIT.box, A.glasses, 0, 0.195, 0.207, 0.035, 0.008, 0.008); }
    if (A.scars) { part(head, UNIT.box, A.scars, 0.09, 0.13, 0.175, 0.09, 0.009, 0.008, { rz: 0.6 }); part(head, UNIT.box, A.scars, -0.03, 0.31, 0.19, 0.008, 0.09, 0.008, { rz: 0.3 }); part(torso, UNIT.box, A.scars, 0.05, 0.3, 0.13, 0.16, 0.012, 0.01, { rz: 0.5 }); }
    if (A.tail) {
      rig.tail = rig.tail || [];
      let parent = hips;
      for (let i = 0; i < 3; i++) {
        const j = MeshKit.joint(parent, 0, i ? -0.16 : -0.02, i ? -0.04 : -0.15); j.rotation.x = i ? 0.35 : 0.9;
        part(j, UNIT.sphere, A.tail, 0, -0.08, 0, 0.06 - i * 0.012, 0.11, 0.06 - i * 0.012);
        if (i === 2) spike(j, UNIT.cone, A.tail, V(0, -0.16, 0), V(0, -1, -0.2), 0.12, 0.035);
        rig.tail.push(j); parent = j;
      }
    }
    // layered outfit styles (primary / secondary)
    const P = L.outA, S = L.outB, b = a.bulk;
    switch (L.outfit) {
      case 'academy':
        part(torso, UNIT.cyl, P, 0, 0.27, 0, 0.215 * b, 0.4, 0.155); part(torso, UNIT.box, S, 0, 0.36, 0.158, 0.035, 0.18, 0.012); part(torso, UNIT.box, '#f0f0f0', 0, 0.47, 0.13, 0.12, 0.05, 0.03);
        part(hips, UNIT.sphere, P, 0, -0.08, 0, 0.23 * b, 0.13, 0.19); part(hips, UNIT.cyl, S, 0, -0.02, 0, 0.2 * b, 0.02, 0.15); break;
      case 'kimono':
        part(torso, UNIT.cyl, P, 0, 0.26, 0, 0.21 * b, 0.42, 0.15); part(torso, UNIT.cyl, S, 0, 0.12, 0, 0.215 * b, 0.1, 0.155);
        part(hips, UNIT.cyl, P, 0, -0.3, 0, 0.2 * b, 0.6, 0.16); for (const k of ['shoulderL', 'shoulderR']) part(J[k], UNIT.box, P, 0, -0.2, 0, 0.16, 0.34, 0.14); break;
      case 'gothic':
        part(torso, UNIT.cyl, S, 0, 0.22, 0, 0.17 * b, 0.26, 0.125); part(torso, UNIT.cyl, P, 0, 0.5, 0, 0.13, 0.05, 0.1);
        for (let i = 0; i < 3; i++) part(hips, UNIT.sphere, i % 2 ? S : P, 0, -0.08 - i * 0.12, 0, (0.24 + i * 0.05) * b, 0.1, 0.2 + i * 0.04); break;
      case 'military':
        part(torso, UNIT.cyl, P, 0, 0.25, 0, 0.215 * b, 0.44, 0.155); part(hips, UNIT.cyl, P, 0, -0.18, 0, 0.21 * b, 0.36, 0.16); part(torso, UNIT.cyl, S, 0, 0.06, 0, 0.22 * b, 0.04, 0.16);
        for (const k of ['shoulderL', 'shoulderR']) part(J[k], UNIT.box, S, 0, 0.04, 0, 0.13, 0.03, 0.12); for (let i = 0; i < 3; i++) part(torso, UNIT.sphere, S, 0.05, 0.38 - i * 0.09, 0.158, 0.013, 0.013, 0.006); break;
      case 'idol':
        part(torso, UNIT.cyl, P, 0, 0.27, 0, 0.19 * b, 0.36, 0.14); part(torso, UNIT.box, S, 0, 0.42, 0.15, 0.12, 0.06, 0.02, { rz: 0.785 });
        for (let i = 0; i < 2; i++) part(hips, UNIT.sphere, i ? S : P, 0, -0.06 - i * 0.08, 0, (0.26 + i * 0.03) * b, 0.09, 0.2); break;
      default: break;
    }
    rig._lookHeight = (L.height || 1) * (1 + 0.45 * ((L.limbs || 1) - 1));
  }

  // ---------------------------------------------------------------------------------------------
  randomLook() {
    const L = this.look, acc = {};
    for (const [k, [, c]] of Object.entries(ACCS)) if (Math.random() < 0.28) acc[k] = Math.random() < 0.5 ? c : hex();
    const het = Math.random() < 0.3, e1 = hex();
    Object.assign(L, {
      gender: pick(['male', 'female']), height: rnd(0.88, 1.15), build: rnd(0.85, 1.25), torso: rnd(0.9, 1.1), limbs: rnd(0.9, 1.12), head: rnd(0.92, 1.12),
      face: pick(Object.keys(FACES)), eyeShape: pick(Object.keys(EYES)), eyeL: e1, eyeR: het ? hex() : e1, eyeGlow: pick([0, 1, 1, 2]),
      front: pick(Object.keys(FRONT)), back: pick(Object.keys(BACK)), hl: Math.random() < 0.6 ? hex() : null, acc,
      outfit: pick(Object.keys(OUTFITS)), outA: hex(), outB: hex(), aura: Math.random() < 0.6 ? hex() : null, cloth: Math.random() < 0.5 ? hex() : null,
    });
    this.game.state.profile.skinColor = pick(SKINS);
  }
  patchCreator() {
    const cr = this.game.ui.creator, g = this.game, render = cr.render.bind(cr), self = this;
    const rnd0 = cr.randomize.bind(cr);
    cr.randomize = () => { self.randomLook(); rnd0(); };
    const rebuildSoon = () => { clearTimeout(cr._rb); cr._rb = setTimeout(() => { g.player.rebuild(); g.player.recalc(true); }, 40); };
    cr.render = () => {
      render();
      const L = self.look, body = cr.root.querySelector('.creator-body'); if (!body) return;
      const rb = cr.root.querySelector('[data-act=random]'); if (rb) { rb.textContent = '🎲 Randomize'; rb.classList.add('gold', 'randomize-btn'); rb.title = 'Roll every trait at once — then tweak anything'; }
      const seg = (k, table) => `<div class="seg">${Object.entries(table).map(([v, n]) => `<button class="${String(L[k]) === v ? 'on' : ''}" data-lk="${k}" data-lv="${v}">${n}</button>`).join('')}</div>`;
      const opts = (k, table) => `<div class="opt-grid" style="grid-template-columns:repeat(3,1fr)">${Object.entries(table).map(([v, n]) => `<div class="opt ${L[k] === v ? 'on' : ''}" data-lk="${k}" data-lv="${v}">${n}</div>`).join('')}</div>`;
      const slider = (k, label, a, b) => `<div class="setting"><span>${label}</span><input type="range" min="${a}" max="${b}" step="0.01" value="${L[k]}" data-ls="${k}"><span class="muted" data-lsv="${k}">${(+L[k]).toFixed(2)}</span></div>`;
      const color = (k, label, def) => `<label class="lk-color">${label}<input type="color" value="${L[k] || def}" data-lc="${k}"></label>`;
      const accRow = Object.entries(ACCS).map(([k, [n, c]]) => `<div class="lk-acc"><button class="btn small ${L.acc[k] ? 'on primary' : ''}" data-acc="${k}">${L.acc[k] ? '✔' : '○'} ${n}</button><input type="color" value="${L.acc[k] || c}" data-accc="${k}"></div>`).join('');
      const html = `
        <div class="creator-section deep"><label>✨ Gender & Body Proportions</label>${seg('gender', { male: '♂ Male', female: '♀ Female' })}
          ${slider('height', 'Height', 0.85, 1.2)}${slider('build', 'Build / Muscle', 0.8, 1.3)}${slider('torso', 'Torso Length', 0.85, 1.15)}${slider('limbs', 'Limb Length', 0.85, 1.2)}${slider('head', 'Head Size', 0.85, 1.2)}</div>
        <div class="creator-section deep"><label>Face Shape</label>${opts('face', FACES)}<label>Eye Shape</label>${opts('eyeShape', EYES)}
          <div class="row">${color('eyeL', 'Left Eye', cr.p.eyeColor)}${color('eyeR', 'Right Eye', cr.p.eyeColor)}<button class="btn small" data-lmatch>Match both</button></div>
          <label>Eye Glow</label>${seg('eyeGlow', { 0: 'Off', 1: 'Normal', 2: 'Bright' })}</div>
        <div class="creator-section deep"><label>Skin Tone (full palette)</label><div class="swatches">${SKINS.map((c) => `<div class="swatch ${cr.p.skinColor === c ? 'on' : ''}" style="background:${c}" data-skin="${c}"></div>`).join('')}<input type="color" value="${cr.p.skinColor}" data-skinpick></div></div>
        <div class="creator-section deep"><label>Modular Hair · Front (bangs)</label>${opts('front', FRONT)}<label>Back Hair</label>${opts('back', BACK)}
          <div class="row">${color('hl', 'Highlight / Gradient', cr.p.hairColor)}<button class="btn small" data-lclear="hl">No highlight</button></div></div>
        <div class="creator-section deep"><label>Fantasy Features & Accessories</label><div class="lk-accs">${accRow}</div></div>
        <div class="creator-section deep"><label>Outfit Style (layered over your armor)</label>${opts('outfit', OUTFITS)}
          <div class="row">${color('outA', 'Primary', '#2a3a6a')}${color('outB', 'Secondary', '#e8c060')}${color('cloth', 'Under-layer', '#2a2a3a')}</div>
          <div class="row">${color('aura', 'Mana Aura Color', '#88aaff')}<button class="btn small" data-lclear="aura">Element default</button></div></div>`;
      const nameSec = body.querySelector('.creator-section');
      nameSec.insertAdjacentHTML('afterend', html);
      const R = cr.root;
      R.querySelectorAll('[data-lk]').forEach((n) => n.addEventListener('click', () => { const v = n.dataset.lv; L[n.dataset.lk] = n.dataset.lk === 'eyeGlow' ? +v : v; g.audio.play('ui'); rebuildSoon(); cr.render(); }));
      R.querySelectorAll('[data-ls]').forEach((n) => n.addEventListener('input', () => { L[n.dataset.ls] = +n.value; R.querySelector(`[data-lsv="${n.dataset.ls}"]`).textContent = (+n.value).toFixed(2); rebuildSoon(); }));
      R.querySelectorAll('[data-lc]').forEach((n) => n.addEventListener('input', () => { L[n.dataset.lc] = n.value; rebuildSoon(); }));
      R.querySelectorAll('[data-lclear]').forEach((n) => n.addEventListener('click', () => { L[n.dataset.lclear] = null; rebuildSoon(); cr.render(); }));
      R.querySelector('[data-lmatch]')?.addEventListener('click', () => { L.eyeL = L.eyeR = cr.p.eyeColor; rebuildSoon(); cr.render(); });
      R.querySelectorAll('[data-acc]').forEach((n) => n.addEventListener('click', () => { const k = n.dataset.acc; L.acc[k] = L.acc[k] ? null : R.querySelector(`[data-accc="${k}"]`).value; rebuildSoon(); cr.render(); }));
      R.querySelectorAll('[data-accc]').forEach((n) => n.addEventListener('input', () => { if (L.acc[n.dataset.accc]) { L.acc[n.dataset.accc] = n.value; rebuildSoon(); } }));
      R.querySelectorAll('[data-skin]').forEach((n) => n.addEventListener('click', () => cr.set('skinColor', n.dataset.skin, true)));
      R.querySelector('[data-skinpick]')?.addEventListener('input', (e) => cr.set('skinColor', e.target.value));
      // 360° orbit by dragging the stage, zoom with the wheel or the slider
      const stage = R.querySelector('.creator-stage');
      if (stage && !stage.querySelector('.zoom-ctl')) {
        stage.insertAdjacentHTML('beforeend', `<div class="zoom-ctl panel"><span>🔍</span><input type="range" min="0.45" max="1.4" step="0.01" value="${g.rig.showcaseZoom || 1}" data-zoom></div>`);
        stage.querySelector('[data-zoom]').addEventListener('input', (e) => { g.rig.showcaseZoom = +e.target.value; });
        let drag = null;
        stage.addEventListener('pointerdown', (e) => { if (e.target.closest('.panel, button, input')) return; drag = e.clientX; });
        window.addEventListener('pointermove', (e) => { if (drag === null) return; g.rig.showcaseAngle += (e.clientX - drag) * 0.012; drag = e.clientX; });
        window.addEventListener('pointerup', () => { drag = null; });
        stage.addEventListener('wheel', (e) => { g.rig.showcaseZoom = Math.max(0.45, Math.min(1.4, (g.rig.showcaseZoom || 1) * (e.deltaY > 0 ? 1.08 : 0.92))); const z = stage.querySelector('[data-zoom]'); if (z) z.value = g.rig.showcaseZoom; e.preventDefault(); }, { passive: false });
      }
    };
  }
}
