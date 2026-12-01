import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { Enemy } from '../world/Enemy.js';

// ================================================================================================
// Expansion 8.1 · Look options.
//   "Smooth Procedural" (default) — every character and monster is code-built from soft shapes.
//   "3D Models" — real model files: an anime VRM character (pixiv, redistribution allowed) for the
//   hero (and, on PC Ultra, heroines in your party), Quaternius' CC0 animated robot for golems and
//   the animated glTF Fox (PixelMannen CC0 · tomkranis CC-BY 4.0) for wolves.
// The VRM is driven by the game's own procedural animation: every pose (combos, stances, skill
// casts, dashes) is copied onto its humanoid bones each frame, so all combat animations carry over.
// Switch on the title screen or in the pause menu; the game reloads with the chosen look.
// ================================================================================================
const ASSET = 'assets/models/';
const QdL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2);   // T-pose arm → arm down
const QdR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
const QdLi = QdL.clone().invert(), QdRi = QdR.clone().invert();
const MAP = [['hips', 'hips', 0], ['torso', 'spine', 0], ['head', 'head', 0], ['legL', 'leftUpperLeg', 0], ['kneeL', 'leftLowerLeg', 0], ['legR', 'rightUpperLeg', 0], ['kneeR', 'rightLowerLeg', 0],
  ['shoulderL', 'leftUpperArm', 1], ['elbowL', 'leftLowerArm', 2], ['handL', 'leftHand', 2], ['shoulderR', 'rightUpperArm', 3], ['elbowR', 'rightLowerArm', 4], ['handR', 'rightHand', 4]];
export const CREDITS = '3D models: VRM sample "VRM1_Constraint_Twist_Sample" © pixiv Inc. · "RobotExpressive" by Quaternius (CC0) · "Fox" by PixelMannen (CC0), rigging & animation by tomkranis (CC-BY 4.0)';

export class ModelLook {
  constructor(game, exp) {
    this.game = game; this.exp = exp; this.vrms = []; this.t = 0;
    this.on = game.state.settings.look === 'models';
    this.patchMenus();
    if (this.on) this.load();
  }

  // ---------------------------------------------------------------------------------------------
  // look switch (title screen + pause menu)
  seg() { const L = this.game.state.settings.look === 'models' ? 'models' : 'procedural'; return `<div class="seg look-seg"><button class="${L === 'procedural' ? 'on' : ''}" data-look="procedural">✨ Smooth Procedural</button><button class="${L === 'models' ? 'on' : ''}" data-look="models">🎎 3D Models</button></div>`; }
  bindSeg(root) {
    root.querySelectorAll('[data-look]').forEach((b) => b.addEventListener('click', () => {
      const g = this.game, s = g.state.settings; if ((s.look || 'procedural') === b.dataset.look) return;
      s.look = b.dataset.look; g.state.saveSettings();
      if (g.mode === 'play' || g.mode === 'paused') { g.save?.(); g.reloadToContinue(); } else location.reload();
    }));
  }
  patchMenus() {
    const M = this.game.ui.menu, st = M.showTitle.bind(M), op = M.open.bind(M);
    M.showTitle = (...a) => { st(...a); const q = M.title.querySelector('.title-foot'); if (q && !M.title.querySelector('.look-seg')) { q.insertAdjacentHTML('beforebegin', `<div class="row" style="justify-content:center;margin-top:6px"><span class="muted" style="font-size:12px">Character look:</span>${this.seg()}</div>`); this.bindSeg(M.title); } };
    M.open = (...a) => {
      op(...a);
      const ed = [...(M.pause?.querySelectorAll('.setting') || [])].find((x) => x.textContent.includes('Edition'));
      if (ed && !M.pause.querySelector('.look-seg')) { ed.insertAdjacentHTML('afterend', `<div class="setting"><span>Character Look</span>${this.seg()}</div>${this.on ? `<div class="muted" style="font-size:10.5px">${CREDITS}</div>` : ''}`); this.bindSeg(M.pause); }
    };
  }

  // ---------------------------------------------------------------------------------------------
  async load() {
    bus.emit('toast', { text: '🎎 Loading 3D models…' });
    try {
      const [{ GLTFLoader }, VRM, SU] = await Promise.all([import('../../vendor/jsm/loaders/GLTFLoader.js'), import('../../vendor/vrm/three-vrm.module.js'), import('../../vendor/jsm/utils/SkeletonUtils.js')]);
      this.VRM = VRM; this.SU = SU;
      const L = new GLTFLoader(); L.register((p) => new VRM.VRMLoaderPlugin(p)); this.loader = L;
      const [buf, robot, fox] = await Promise.all([fetch(ASSET + 'heroine.vrm').then((r) => { if (!r.ok) throw new Error('vrm ' + r.status); return r.arrayBuffer(); }), L.loadAsync(ASSET + 'robot.glb'), L.loadAsync(ASSET + 'fox.glb')]);
      this.buf = buf; this.robot = robot; this.fox = fox;
      this.patchEnemies();
      this.playerVRM = await this.parseVRM();
      const pl = this.game.player, rb = pl.rebuild.bind(pl);
      pl.rebuild = () => { rb(); this.attach(pl.rig, this.playerVRM); };
      pl.rebuild();
      this.ready = true;
      bus.emit('toast', { text: '🎎 3D Model look ready.', cls: 'levelup' });
    } catch (e) { console.warn('ModelLook', e); bus.emit('toast', { text: '⚠ 3D models could not load — keeping the procedural look.' }); }
  }
  parseVRM() {
    return new Promise((res, rej) => this.loader.parse(this.buf.slice(0), '', (gltf) => {
      const vrm = gltf.userData.vrm; if (!vrm) return rej(new Error('no vrm'));
      this.VRM.VRMUtils.removeUnnecessaryVertices?.(gltf.scene); this.VRM.VRMUtils.removeUnnecessaryJoints?.(gltf.scene);
      vrm.scene.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } });
      const box = new THREE.Box3().setFromObject(vrm.scene); vrm._h = Math.max(0.5, box.max.y - box.min.y);
      this.vrms.push(vrm); res(vrm);
    }, rej));
  }
  // put a VRM inside a procedural rig and let the rig's animation drive its bones
  attach(rig, vrm, tint = null) {
    if (!rig || !vrm) return;
    const keep = new Set(); for (const n of ['weapon', 'weaponL']) rig.joints[n]?.traverse((o) => keep.add(o));
    rig.root.traverse((o) => { if (o.isMesh && !keep.has(o) && o !== rig.aura) o.visible = false; });
    rig.setOutline = () => {};
    const sc = vrm.scene; sc.removeFromParent();
    const k = 1.85 / vrm._h; sc.scale.setScalar(k); sc.position.set(0, 0, 0); sc.rotation.set(0, 0, 0);
    rig.body.add(sc);
    const B = (n) => vrm.humanoid.getNormalizedBoneNode(n);
    rig.vrm = vrm; rig.attach = { torso: B('chest') || B('spine'), hips: B('hips'), handR: B('rightHand') };
    for (const [jn, bn, qi] of [['weapon', 'rightHand', QdRi], ['weaponL', 'leftHand', QdLi]]) {
      const w = rig.joints[jn], bone = B(bn); if (!w || !bone) continue;
      const piv = new THREE.Group(); piv.quaternion.copy(qi); piv.scale.setScalar(1 / k); bone.add(piv);
      piv.add(w); w.userData.home = null;
    }
    if (tint) vrm.scene.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (/hair/i.test(m.name) && m.color) m.color.lerp(new THREE.Color(tint), 0.55); });
    const J = rig.joints, an = rig.animate, q = new THREE.Quaternion();
    let blink = 2 + Math.random() * 3;
    rig.animate = (dt, s) => {
      an(dt, s);
      for (const [jn, bn, mode] of MAP) {
        const j = J[jn], b = B(bn); if (!j || !b) continue;
        q.copy(j.quaternion);
        if (mode === 0) b.quaternion.copy(q);
        else if (mode === 1) b.quaternion.copy(q).multiply(QdL);
        else if (mode === 2) b.quaternion.copy(QdLi).multiply(q).multiply(QdL);
        else if (mode === 3) b.quaternion.copy(q).multiply(QdR);
        else b.quaternion.copy(QdRi).multiply(q).multiply(QdR);
      }
      blink -= dt; const E = vrm.expressionManager;
      if (E) { const v = blink < 0.12 ? 1 : 0; E.setValue('blink', v); if (blink < 0) blink = 2.5 + Math.random() * 3.5; }
      vrm.update(dt);
    };
    rig.dispose = () => {};
  }

  // ---------------------------------------------------------------------------------------------
  // animated glTF monsters
  patchEnemies() {
    const self = this, proto = Enemy.prototype, orig = proto._buildModel;
    proto._buildModel = function (T, opts) {
      if (!T.boss && T.model === 'wolf') return self.animRig(self.fox, 1.8, { idle: 'Survey', walk: 'Walk', run: 'Run', attack: 'Run' }, 'length');
      if (!T.boss && T.model === 'golem') return self.animRig(self.robot, 2.3, { idle: 'Idle', walk: 'Walking', run: 'Running', attack: 'Punch', dead: 'Death', hurt: 'No' });
      return orig.call(this, T, opts);
    };
  }
  animRig(gltf, size, clips, fit = 'height') {
    if (!gltf._box) {   // measure the real skinned pose (bind-pose bounds can be off by the armature scale)
      const b = new THREE.Box3(), v = new THREE.Vector3(); gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => { if (!o.isMesh) return; if (o.isSkinnedMesh) o.skeleton.update(); const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i += 7) { if (o.isSkinnedMesh) o.getVertexPosition(i, v); else v.fromBufferAttribute(P, i); b.expandByPoint(v.applyMatrix4(o.matrixWorld)); } });
      const s = b.getSize(new THREE.Vector3()); gltf._box = { h: s.y, len: Math.max(s.x, s.z) };
    }
    const scene = this.SU.clone(gltf.scene), f = size / (fit === 'length' ? gltf._box.len : gltf._box.h);
    scene.scale.setScalar(f);
    scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.add(scene);
    const mixer = new THREE.AnimationMixer(scene), acts = {};
    const act = (n) => { if (!n) return null; if (!acts[n]) { const c = THREE.AnimationClip.findByName(gltf.animations, n); acts[n] = c ? mixer.clipAction(c) : null; } return acts[n]; };
    let cur = null;
    const play = (n, once = false) => {
      if (cur === n) return; const a = act(n); if (!a) return;
      a.reset(); if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } a.fadeIn(0.2).play();
      if (cur) act(cur)?.fadeOut(0.2); cur = n;
    };
    play(clips.idle);
    const h = fit === 'length' ? size * 0.65 : size;
    return {
      root, body, height: h, joints: { body, head: body },
      animate(dt, s) {
        const a = s.action && s.action !== 'none' ? s.action : null;
        if (s.dead) { if (clips.dead) play(clips.dead, true); else body.rotation.z += (Math.PI / 2 - body.rotation.z) * Math.min(1, dt * 6); }
        else if (a === 'hurt' && clips.hurt) play(clips.hurt, true);
        else if (a && a !== 'hurt') play(clips.attack);
        else play((s.move || 0) > 0.55 ? clips.run : (s.move || 0) > 0.05 ? clips.walk : clips.idle);
        mixer.update(dt * (s.speed && (s.move || 0) > 0.05 ? Math.min(1.6, 0.6 + s.speed * 0.12) : 1));
      },
      dispose() { mixer.stopAllAction(); },
    };
  }

  // ---------------------------------------------------------------------------------------------
  // heroines in the party also get a model on PC Ultra (memory-heavy, so Mobile Lite keeps them procedural)
  update(dt) {
    if (!this.ready || this.game.edition?.key === 'mobile') return;
    this.t -= dt; if (this.t > 0 || this.busy) return; this.t = 1;
    for (const e of this.game.party?.ents.values() || []) {
      if (!e.key?.startsWith('hr_') || e.rig?.vrm || e.rig?._vrmTried || e.removeMe) continue;
      e.rig._vrmTried = true; this.busy = true;
      const reuse = this.vrms.find((v) => v !== this.playerVRM && !v.scene.parent?.parent?.parent);
      (reuse ? Promise.resolve(reuse) : this.vrms.length < 4 ? this.parseVRM() : Promise.resolve(null))
        .then((v) => { if (v && !e.removeMe) this.attach(e.rig, v, e.C?.app?.hairColor); }).finally(() => { this.busy = false; });
      break;
    }
  }
}
