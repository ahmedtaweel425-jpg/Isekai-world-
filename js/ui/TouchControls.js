import { el } from '../core/utils.js';
import { SKILL_MAP } from '../skills/SkillDatabase.js';
import { drawSkillIcon } from '../skills/SkillIcons.js';

// Ergonomic mobile controls: floating left joystick, right-side camera swipe, action cluster + 6 skill buttons.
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
    const R = 52;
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
          input.setHold('dash', d > R * 1.6 && false);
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

    const btn = (label, cls, style, action, opts = {}) => {
      const b = el('div', 'tbtn ' + cls, (opts.icon ? '<canvas width="64" height="64"></canvas>' : '') + '<div class="cd"></div><span>' + label + '</span>');
      Object.assign(b.style, style);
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
    // Scale the whole button cluster to the screen height so short landscape phones don't get crowded.
    const fit = () => {
      const h = window.innerHeight, w = window.innerWidth;
      const k = Math.max(0.55, Math.min(1, h / 430, w / 760));
      document.documentElement.style.setProperty('--k', k.toFixed(3));
    };
    fit(); window.addEventListener('resize', fit); window.addEventListener('orientationchange', () => setTimeout(fit, 250));
    const s = (r, b, w) => ({ right: `calc(${r}px * var(--k, 1) + env(safe-area-inset-right))`, bottom: `calc(${b}px * var(--k, 1) + env(safe-area-inset-bottom))`, width: `calc(${w}px * var(--k, 1))`, height: `calc(${w}px * var(--k, 1))` });
    btn('ATK', 'attack', s(18, 28, 84), 'attack');
    btn('DASH', '', s(116, 18, 56), 'dash');
    btn('JUMP', '', s(112, 90, 50), 'jump');
    btn('PARRY', '', s(22, 126, 56), 'parry');
    this.ultBtn = btn('ULT', 'ultb', s(182, 106, 58), 'ult', { icon: true });
    btn('LOCK', '', s(96, 156, 44), 'lock');
    this.flyDown = btn('▼', '', s(186, 176, 40), 'descend');
    this.useBtn = btn('USE', '', s(250, 132, 50), 'interact');
    btn('RIDE', '', s(306, 132, 50), 'mount');
    btn('🧪', '', s(362, 132, 50), 'potion');
    this.skillBtns = [];
    for (let i = 0; i < 6; i++) {
      const col = i % 3, row = Math.floor(i / 3);
      const b = btn(String(i + 1), '', s(250 + col * 56, 18 + row * 56, 50), 'skill' + (i + 1), { icon: true });
      this.skillBtns.push({ b, cv: b.querySelector('canvas'), cd: b.querySelector('.cd'), id: undefined });
    }
  }
  setVisible(v) { this.root.style.display = v ? '' : 'none'; }
  update() {
    const pl = this.game.player, pr = pl.progress;
    this.skillBtns.forEach((s, i) => {
      const id = pr.active[i] || null;
      if (s.id !== id) { s.id = id; drawSkillIcon(s.cv, id ? SKILL_MAP.get(id) : null, 64); }
      const sk = id && SKILL_MAP.get(id);
      const cd = sk ? pl.cooldowns.get(sk.id) || 0 : 0;
      s.cd.style.height = sk && cd > 0 ? (cd / sk.cd * 100) + '%' : '0';
    });
    if (this._ult !== pr.ultimate) { this._ult = pr.ultimate; drawSkillIcon(this.ultBtn.querySelector('canvas'), SKILL_MAP.get(pr.ultimate), 64); }
    this.ultBtn.querySelector('.cd').style.height = (100 - pl.ult) + '%';
    this.ultBtn.classList.toggle('ready', pl.ult >= 100);
    this.flyDown.style.display = pl.flyingMode ? '' : 'none';
    this.useBtn.style.boxShadow = this.game.ui.hud.touchHint ? '0 0 18px #ffd36a' : '';
    this.useBtn.style.borderColor = this.game.ui.hud.touchHint ? '#ffd36a' : '';
  }
}
