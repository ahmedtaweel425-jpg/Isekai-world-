import { el } from '../core/utils.js';
import { SKILL_MAP } from '../skills/SkillDatabase.js';
import { drawSkillIcon } from '../skills/SkillIcons.js';
import { slotCount } from '../core/Progression.js';

// Mobile controls: floating left joystick, right-side camera swipe, and a compact bottom-right arc
// around the Attack button. Skill slots appear as they unlock; USE / RIDE only show when useful.
// All positions are polar offsets from the Attack button's centre, scaled by --k (screen height).
const C = { x: 60, y: 60 };          // Attack button centre, measured from the bottom-right corner
const polar = (deg, r) => { const a = deg * Math.PI / 180; return [-Math.cos(a) * r, Math.sin(a) * r]; }; // [left, up]
const LAYOUT = {
  attack: [0, 0, 78],
  dash: [...polar(185, 84), 46], jump: [...polar(150, 84), 46], parry: [...polar(115, 84), 46], ult: [...polar(78, 92), 50],
  skills: [178, 152, 126, 100].map((d) => [...polar(d, 150), 46]),
  use: [215, 8, 54], potion: [215, 64, 38], ride: [215, 110, 40], lock: [215, 154, 36], descend: [270, 64, 38],
};

export class TouchControls {
  constructor(game) {
    this.game = game;
    const input = game.input;
    const root = el('div', 'touch');
    root.innerHTML = '<div class="zone-cam"></div><div class="zone-left"></div><div class="joy-base hidden"></div><div class="joy-knob hidden"></div>';
    document.getElementById('ui-root').appendChild(root);
    this.root = root;
    const zoneL = root.querySelector('.zone-left'), zoneC = root.querySelector('.zone-cam');
    const base = root.querySelector('.joy-base'), knob = root.querySelector('.joy-knob');
    let joyId = null, jx = 0, jy = 0;
    const R = 48;
    zoneL.addEventListener('touchstart', (e) => {
      e.preventDefault(); game.audio.init();
      const t = e.changedTouches[0]; joyId = t.identifier; jx = t.clientX; jy = t.clientY;
      base.style.left = knob.style.left = jx + 'px'; base.style.top = knob.style.top = jy + 'px';
      base.classList.remove('hidden'); knob.classList.remove('hidden');
    }, { passive: false });
    const move = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) {
          let dx = t.clientX - jx, dy = t.clientY - jy;
          const d = Math.hypot(dx, dy);
          if (d > R) { dx = dx / d * R; dy = dy / d * R; }
          knob.style.left = (jx + dx) + 'px'; knob.style.top = (jy + dy) + 'px';
          input.touchMove.x = dx / R; input.touchMove.y = -dy / R;
        } else if (t.identifier === this.camId) {
          input.lookDX += (t.clientX - this.cx) * 1.9; input.lookDY += (t.clientY - this.cy) * 1.5;
          this.cx = t.clientX; this.cy = t.clientY;
        }
      }
    };
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) { joyId = null; input.touchMove.x = input.touchMove.y = 0; base.classList.add('hidden'); knob.classList.add('hidden'); }
        if (t.identifier === this.camId) this.camId = null;
      }
    };
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', end); window.addEventListener('touchcancel', end);
    zoneC.addEventListener('touchstart', (e) => { e.preventDefault(); game.audio.init(); const t = e.changedTouches[0]; this.camId = t.identifier; this.cx = t.clientX; this.cy = t.clientY; }, { passive: false });

    // Scale the whole cluster to the screen so short landscape phones stay uncluttered.
    const fit = () => {
      const k = Math.max(0.6, Math.min(1, window.innerHeight / 400, window.innerWidth / 700));
      document.documentElement.style.setProperty('--k', k.toFixed(3));
    };
    fit(); window.addEventListener('resize', fit); window.addEventListener('orientationchange', () => setTimeout(fit, 250));

    const place = ([left, up, w]) => ({
      right: `calc(${(C.x + left - w / 2).toFixed(1)}px * var(--k, 1) + env(safe-area-inset-right))`,
      bottom: `calc(${(C.y + up - w / 2).toFixed(1)}px * var(--k, 1) + env(safe-area-inset-bottom))`,
      width: `calc(${w}px * var(--k, 1))`, height: `calc(${w}px * var(--k, 1))`,
    });
    const btn = (label, cls, spot, action, opts = {}) => {
      const b = el('div', 'tbtn ' + cls, (opts.icon ? '<canvas width="64" height="64"></canvas>' : '') + '<div class="cd"></div><span>' + label + '</span>');
      Object.assign(b.style, place(spot));
      b.addEventListener('touchstart', (e) => {
        e.preventDefault(); e.stopPropagation(); game.audio.init();
        b.classList.add('pressed');
        if (opts.fn) opts.fn(); else { input.virtualPress(action); input.setHold(action, true); }
      }, { passive: false });
      const up = (e) => { e.preventDefault(); b.classList.remove('pressed'); if (!opts.fn) input.setHold(action, false); };
      b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
      root.appendChild(b);
      return b;
    };
    btn('ATK', 'attack', LAYOUT.attack, 'attack');
    btn('DASH', 'small', LAYOUT.dash, 'dash');
    btn('JUMP', 'small', LAYOUT.jump, 'jump');
    btn('PARRY', 'small', LAYOUT.parry, 'parry');
    this.ultBtn = btn('ULT', 'ultb', LAYOUT.ult, 'ult', { icon: true });
    this.useBtn = btn('USE', 'ctx', LAYOUT.use, 'interact');
    btn('🧪', 'mini', LAYOUT.potion, 'potion');
    this.rideBtn = btn('RIDE', 'ctx mini', LAYOUT.ride, 'mount');
    btn('LOCK', 'mini', LAYOUT.lock, 'lock');
    this.flyDown = btn('▼', 'mini', LAYOUT.descend, 'descend');
    this.skillBtns = LAYOUT.skills.map((spot, i) => {
      const b = btn(String(i + 1), 'skill', spot, 'skill' + (i + 1), { icon: true });
      return { b, cv: b.querySelector('canvas'), cd: b.querySelector('.cd'), id: undefined };
    });
  }
  setVisible(v) { this.root.style.display = v ? '' : 'none'; }
  show(b, on) { const d = on ? '' : 'none'; if (b.style.display !== d) b.style.display = d; }
  update() {
    const g = this.game, pl = g.player, pr = pl.progress;
    const n = Math.min(4, slotCount(g.state));
    this.skillBtns.forEach((s, i) => {
      this.show(s.b, i < n);
      const id = pr.active[i] || null;
      if (s.id !== id) { s.id = id; drawSkillIcon(s.cv, id ? SKILL_MAP.get(id) : null, 64); }
      const sk = id && SKILL_MAP.get(id);
      const cd = sk ? pl.cooldowns.get(sk.id) || 0 : 0;
      s.cd.style.height = sk && cd > 0 ? (cd / sk.cd * 100) + '%' : '0';
    });
    this.show(this.ultBtn, !!pr.ultimate);
    if (pr.ultimate && this._ult !== pr.ultimate) { this._ult = pr.ultimate; drawSkillIcon(this.ultBtn.querySelector('canvas'), SKILL_MAP.get(pr.ultimate), 64); }
    this.ultBtn.querySelector('.cd').style.height = (100 - pl.ult) + '%';
    this.ultBtn.classList.toggle('ready', pl.ult >= 100);
    this.show(this.flyDown, !!pl.flyingMode);
    // contextual buttons: USE only near an NPC / door / node / tameable beast, RIDE only when you own a mount
    this.show(this.useBtn, !!g.ui.hud.touchHint);
    this.show(this.rideBtn, !!(pl.mounted || g.party?.d?.mount));
    this.rideBtn.querySelector('span').textContent = pl.mounted ? 'OFF' : 'RIDE';
  }
}
