import { bus } from '../core/EventBus.js';

// ================================================================================================
// Polish Patch 7.5 · Draw / Sheathe weapon (HUD ⚔ button or R).
// Sheathed: the weapon joint is re-parented to the back (blades, polearms, staffs, bows) or the hip
// (katana, daggers) and the hero walks and runs relaxed (no combat stance). Attacking or casting
// draws it instantly. No meshes are added — the existing weapon is only moved.
// ================================================================================================
const BACK = { pos: [0.16, 0.42, -0.2], rot: [0, 0, Math.PI - 0.55], parent: 'torso' };
const HIP_L = { pos: [-0.22, -0.02, 0.06], rot: [2.5, 0, 0.15], parent: 'hips' };
const HIP_R = { pos: [0.22, -0.02, 0.02], rot: [Math.PI, 0, -0.15], parent: 'hips' };
const MOUNT = { katana: [HIP_L], daggers: [HIP_R, HIP_L] };

export class Sheathe {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    exp.d.sheathed = exp.d.sheathed ?? true;
    this.rig = null;
    const pl = game.player, self = this;
    const sa = pl.startAttack; pl.startAttack = function (...a) { if (self.on) self.set(false, true); return sa.apply(this, a); };
    const cs = pl.castSkill; pl.castSkill = function (...a) { if (self.on) self.set(false, true); return cs.apply(this, a); };
    window.addEventListener('keydown', (e) => { if (game.mode === 'play' && e.code === 'KeyR' && e.target.tagName !== 'INPUT' && !e.repeat) this.set(!this.on); });
    const menu = document.querySelector('#ui-root [data-a="menu"]');
    if (menu) { const b = document.createElement('button'); b.className = 'btn sheathe-btn'; b.addEventListener('click', (e) => { e.stopPropagation(); this.set(!this.on); }); menu.parentElement.insertBefore(b, menu.parentElement.firstChild); this.btn = b; }
    this.sync();
    const help = document.querySelector('#ui-root .controls-help'); if (help) help.innerHTML = help.innerHTML.replace('R ult', 'R draw/sheathe · X ult');
  }
  get on() { return !!this.exp.d.sheathed; }
  set(sheathed, quiet = false) {
    if (this.on === sheathed) return;
    this.exp.d.sheathed = sheathed;
    this.apply(this.game.player.rig);
    const g = this.game, pl = g.player;
    g.audio?.play(sheathed ? 'guard' : 'swing', { heavy: false });
    if (!quiet) { pl.forceAction?.('parry', 0.28); bus.emit('toast', { text: sheathed ? '🗡 Weapon sheathed' : '⚔ Weapon drawn' }); }
    this.sync();
  }
  sync() { if (this.btn) { this.btn.textContent = this.on ? '⚔' : '🗡'; this.btn.title = this.on ? 'Draw weapon (R)' : 'Sheathe weapon (R)'; this.btn.classList.toggle('on', !this.on); } }
  apply(rig) {
    if (!rig?.joints) return;
    const pl = this.game.player, type = pl.weaponType, slots = MOUNT[type] || [BACK];
    ['weapon', 'weaponL'].forEach((name, i) => {
      const w = rig.joints[name]; if (!w) return;
      const U = w.userData;
      if (!U.home) U.home = { parent: w.parent, pos: w.position.clone(), rot: w.rotation.clone() };
      if (this.on) {
        const M = slots[i] || slots[0], P = rig.attach?.[M.parent] || rig.joints[M.parent]; if (!P) return;   // rig.attach: 3D-model bones
        P.add(w); w.position.set(...M.pos); w.rotation.set(...M.rot);
        if (name === 'weaponL' && slots.length < 2) w.visible = false;
      } else { U.home.parent.add(w); w.position.copy(U.home.pos); w.rotation.copy(U.home.rot); w.visible = true; }
    });
    if (this.on) { rig._wt = rig._wt ?? rig.weaponType; rig.weaponType = 'sheathed'; } else if (rig._wt !== undefined) { rig.weaponType = rig._wt; delete rig._wt; }
  }
  update() {
    const rig = this.game.player.rig;
    if (rig !== this.rig) { this.rig = rig; if (this.on) this.apply(rig); }   // the rig is rebuilt on gear changes
    if (this.on && rig) rig.style = null;                                     // relaxed walk / run, no combat stance
  }
}
