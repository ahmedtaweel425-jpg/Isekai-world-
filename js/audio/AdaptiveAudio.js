import { bus } from '../core/EventBus.js';
import { Music } from './Music.js';
import { archetypeOf } from '../combat/AnimeCombat.js';

// ================================================================================================
// Expansion Update 6 — Procedural Web Audio SFX & Dynamic Adaptive BGM.
// Builds on the existing zero-asset AudioEngine (oscillators + filtered noise, no files):
//   • Crossfading adaptive soundtrack: explore / night / town / academy / battle / boss / tragic.
//     Tragic plays for corrupted heroines, the Demon King & Dragon Lord duels and the Four Gods.
//   • Weapon-specific swings (blade slash, spear thrust, heavy whoosh, dagger flick, bowstring, staff
//     chime), crisp impacts, a heavy thud on hit-stop, class dashes, element accents on skill release,
//     portal hum near dungeons, deep dragon / demon roars, Fate & Chrono chimes, gate halt / pass,
//     and a heartbeat + distortion sting when a heroine turns into a Yandere boss.
//   • A HUD 🔊 button with master / music / SFX sliders. Audio unlocks on the first tap or key.
// Every sound is a handful of short-lived nodes; nothing runs while muted or before the first tap.
// ================================================================================================
const RANK = { menu: 0, explore: 1, night: 1, kingdom: 1, academy: 1, battle: 2, boss: 3, tragic: 4 };
const APEX = ['wb_demonlord', 'fate_dragonlord'];

class AdaptiveBGM {
  constructor(engine) { this.e = engine; this.cur = null; this.mood = null; this.pend = null; this.pendT = 0; }
  update(dt, mood) {
    if (!mood) return;
    if (!this.cur) return this.fade(mood, true);
    if (mood === this.mood) { this.pend = null; return; }
    if (mood !== this.pend) { this.pend = mood; this.pendT = 0; }
    this.pendT += dt;
    // escalate fast (battle / boss), calm down slowly so music doesn't flicker between fights
    const need = (RANK[mood] ?? 1) > (RANK[this.mood] ?? 1) ? 0.25 : 5;
    if (this.pendT >= need) this.fade(mood);
  }
  fade(mood, first = false) {
    const c = this.e.ctx, t = c.currentTime, old = this.cur;
    if (old) { old.out.gain.cancelScheduledValues(t); old.out.gain.setTargetAtTime(0.0001, t, 0.55); setTimeout(() => old.stop(), 3200); }
    const m = new Music(this.e, mood); m.start(first ? 0.8 : 0.0001);
    if (!first) m.out.gain.setTargetAtTime(0.8, t + 0.15, 0.6);
    this.cur = m; this.mood = mood; this.pend = null;
  }
  setMood(m) { this.update(99, m); }
}

export class AdaptiveAudio {
  constructor(game, exp) {
    this.game = game; this.exp = exp; this.a = game.audio;
    this.last = new Map(); this.portalT = 0; this.suppressSwing = false;
    this.installEngine();
    this.unlock();
    this.hud();
    this.hooks();
  }
  get ok() { const a = this.a; return a.ctx && a.ctx.state === 'running' && !this.game.state.settings.muted; }

  // ---------------------------------------------------------------------------------------------
  installEngine() {
    const a = this.a, swap = () => {
      if (a.music && !(a.music instanceof AdaptiveBGM)) { a.music.stop?.() ?? clearInterval(a.music.timer); try { a.music.lp?.disconnect(); } catch { /* fine */ } }
      if (!(a.music instanceof AdaptiveBGM)) a.music = new AdaptiveBGM(a);
      if (!this.dist) { const n = 256, curve = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / n * 2 - 1; curve[i] = Math.tanh(x * 6); } this.dist = curve; }
      this.buildHum();
    };
    const init = a.init.bind(a);
    a.init = () => { const fresh = !a.ctx; init(); if (a.ctx && fresh) swap(); };
    if (a.ctx) swap();
    // custom sounds go through the engine's play() so throttling, panning and mute all apply
    const play = a.play.bind(a);
    a.play = (name, o = {}) => { if (name === 'swing' && this.suppressSwing) return; return play(name, o); };
  }
  unlock() {
    const go = () => { this.a.init(); if (this.a.ctx?.state === 'suspended') this.a.ctx.resume(); };
    for (const ev of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(ev, go, { capture: true, passive: true });
  }
  // a fresh output bus for one custom sound (respects master / SFX volume and mute)
  out(name, gap = 40, vol = 1, verb = 0.25, pos = null) {
    if (!this.ok) return null;
    const now = performance.now(); if (now - (this.last.get(name) || 0) < gap) return null; this.last.set(name, now);
    let pan = 0;
    if (pos && this.a.listener) { const L = this.a.listener, dx = pos.x - L.pos.x, dz = pos.z - L.pos.z, d = Math.hypot(dx, dz); if (d > 90) return null; vol *= 1 / (1 + d / 18); pan = (dx * Math.cos(L.yaw) - dz * Math.sin(L.yaw)) / (d + 4); }
    return this.a._out(vol, pan, verb);
  }
  shaper(dest) { const ws = this.a.ctx.createWaveShaper(); ws.curve = this.dist; ws.connect(dest); return ws; }

  // ---------------------------------------------------------------------------------------------
  // Sound library
  sfx(name, o = {}) {
    const a = this.a;
    switch (name) {
      case 'w_blade': { const out = this.out(name, 45, 1, 0.15); if (!out) return; a.noise(out, { f: 3200, f2: 900, q: 2.5, dur: 0.15, vol: 0.32, attack: 0.012 }); a.tone(out, { f: 2600, type: 'triangle', dur: 0.06, vol: 0.03 }); a.tone(out, { f: 3900, type: 'sine', dur: 0.05, vol: 0.02, at: 0.01 }); if (o.heavy) a.noise(out, { f: 1600, f2: 4000, q: 1, dur: 0.3, vol: 0.25, at: 0.02 }); break; }
      case 'w_spear': { const out = this.out(name, 40, 1, 0.12); if (!out) return; a.noise(out, { f: 1800, f2: 3400, q: 3, dur: 0.09, vol: 0.34, attack: 0.006 }); a.tone(out, { f: 420, f2: 900, type: 'square', dur: 0.05, vol: 0.03 }); break; }
      case 'w_heavy': { const out = this.out(name, 60, 1, 0.2); if (!out) return; a.noise(out, { f: 420, f2: 120, type: 'lowpass', q: 1, dur: 0.38, vol: 0.45, attack: 0.06 }); a.tone(out, { f: 72, f2: 44, dur: 0.32, vol: 0.28, attack: 0.05 }); break; }
      case 'w_dagger': { const out = this.out(name, 35, 1, 0.1); if (!out) return; for (const at of [0, 0.06]) a.noise(out, { f: 4200, f2: 2200, q: 3, dur: 0.06, vol: 0.22, attack: 0.004, at }); break; }
      case 'w_bow': { const out = this.out(name, 60, 1, 0.12); if (!out) return; a.tone(out, { f: 190, f2: 92, type: 'triangle', dur: 0.14, vol: 0.32, attack: 0.003 }); a.noise(out, { f: 5000, type: 'highpass', dur: 0.03, vol: 0.18 }); a.noise(out, { f: 1800, f2: 5200, q: 2, dur: 0.24, vol: 0.14, at: 0.03 }); break; }
      case 'w_staff': { const out = this.out(name, 60, 1, 0.4); if (!out) return; [1047, 1568, 2093].forEach((f, i) => a.tone(out, { f, type: 'sine', dur: 0.35, vol: 0.07, at: i * 0.035 })); a.noise(out, { f: 600, f2: 2600, q: 2, dur: 0.22, vol: 0.12 }); break; }
      case 'impact': { const out = this.out(name, 30, 0.9, 0.08, o.pos); if (!out) return;
        if (o.arch === 'heavy') { a.tone(out, { f: 95, f2: 40, dur: 0.2, vol: 0.45 }); a.noise(out, { f: 900, f2: 200, type: 'lowpass', dur: 0.16, vol: 0.35 }); }
        else if (o.arch === 'blade' || o.arch === 'dagger') { a.noise(out, { f: 5200, f2: 2600, q: 2, dur: 0.05, vol: 0.35, attack: 0.002 }); a.tone(out, { f: 1900, f2: 1500, type: 'triangle', dur: 0.08, vol: 0.06 }); }
        else { a.noise(out, { f: 3800, f2: 1400, q: 1.5, dur: 0.06, vol: 0.3, attack: 0.002 }); a.tone(out, { f: 220, f2: 90, dur: 0.08, vol: 0.2 }); }
        break; }
      case 'hitstop': { const out = this.out(name, 120, 1, 0.3); if (!out) return; a.tone(out, { f: 62, f2: 28, dur: 0.45, vol: 0.7, attack: 0.003 }); a.tone(out, { f: 124, f2: 50, type: 'triangle', dur: 0.2, vol: 0.25 }); a.noise(out, { f: 500, f2: 90, type: 'lowpass', dur: 0.32, vol: 0.5 }); break; }
      case 'dash': { const out = this.out('dash_' + o.style, 80, 1, 0.2); if (!out) return;
        if (o.style === 'ninja') { a.noise(out, { f: 2400, f2: 6500, q: 1, dur: 0.14, vol: 0.28 }); a.noise(out, { f: 300, type: 'lowpass', dur: 0.25, vol: 0.12 }); }
        else if (o.style === 'arcane') { [1568, 1976, 2349, 2637].forEach((f, i) => a.tone(out, { f, type: 'sine', dur: 0.22, vol: 0.06, at: i * 0.03 })); a.noise(out, { f: 900, f2: 3000, q: 2, dur: 0.3, vol: 0.12 }); }
        else if (o.style === 'guardian') { a.tone(out, { f: 80, f2: 45, dur: 0.22, vol: 0.4 }); a.noise(out, { f: 600, f2: 1800, q: 1, dur: 0.24, vol: 0.25 }); }
        break; }
      case 'el': { const out = this.out('el_' + o.el, 90, 1, 0.35); if (!out) return;
        if (o.el === 'fire' || o.el === 'plasma') for (let i = 0; i < 7; i++) a.noise(out, { f: 1500 + Math.random() * 3000, q: 4, dur: 0.035, vol: 0.22, at: Math.random() * 0.45 });
        else if (o.el === 'lightning') { for (let i = 0; i < 5; i++) a.tone(out, { f: 1200 + Math.random() * 1800, f2: 200, type: 'square', dur: 0.04, vol: 0.06, at: i * 0.045 }); a.noise(out, { f: 7000, type: 'highpass', dur: 0.12, vol: 0.2 }); }
        else [1319, 1760, 2093, 2637, 3136].forEach((f, i) => a.tone(out, { f, type: 'sine', dur: 0.55, vol: 0.05, at: i * 0.04 }));
        if (o.ult) a.tone(out, { f: 55, f2: 110, type: 'sawtooth', dur: 0.9, vol: 0.12, attack: 0.05 });
        break; }
      case 'roar': { const out = this.out('roar_' + o.kind, 1500, 1, 0.55); if (!out) return; const c = a.ctx, t = c.currentTime;
        const ws = this.shaper(out), g = c.createGain(); g.gain.value = 0.0001; g.connect(ws);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.kind === 'dragon' ? 0.35 : 0.28, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
        const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = o.kind === 'dragon' ? 24 : 38; lg.gain.value = 0.18; lfo.connect(lg); lg.connect(g.gain);
        for (const [f, det] of o.kind === 'dragon' ? [[62, 0], [64, 12], [31, 0]] : [[55, -15], [58, 18], [110, 7]]) { const os = c.createOscillator(); os.type = 'sawtooth'; os.frequency.setValueAtTime(f * 1.25, t); os.frequency.exponentialRampToValueAtTime(f * 0.7, t + 2.2); os.detune.value = det; os.connect(g); os.start(t); os.stop(t + 2.4); }
        lfo.start(t); lfo.stop(t + 2.4);
        a.noise(out, { f: 500, f2: 140, type: 'lowpass', q: 2, dur: 2.2, vol: 0.4, attack: 0.25 });
        break; }
      case 'fate': { const out = this.out(name, 400, 1, 0.8); if (!out) return; [1318.5, 1568, 1975.5, 2637, 3136].forEach((f, i) => a.tone(out, { f, type: i % 2 ? 'triangle' : 'sine', dur: 1.8, vol: 0.06, attack: 0.04, at: i * 0.09 })); a.noise(out, { f: 8000, type: 'highpass', dur: 1.2, vol: 0.05, attack: 0.3 }); break; }
      case 'regress': { const out = this.out(name, 800, 1, 0.9); if (!out) return; a.noise(out, { f: 6000, f2: 1200, type: 'highpass', dur: 1.4, vol: 0.3, attack: 1.2 }); [2637, 2093, 1568, 1175, 880].forEach((f, i) => a.tone(out, { f, type: 'sine', dur: 1.2, vol: 0.07, at: 0.6 + i * 0.12 })); a.tone(out, { f: 70, f2: 35, dur: 1.6, vol: 0.5, at: 1.3 }); break; }
      case 'gate_halt': { const out = this.out(name, 1200, 1, 0.2); if (!out) return; a.tone(out, { f: 330, type: 'square', dur: 0.18, vol: 0.08 }); a.tone(out, { f: 247, type: 'square', dur: 0.32, vol: 0.08, at: 0.2 }); for (const at of [0, 0.12]) a.noise(out, { f: 700, q: 6, dur: 0.05, vol: 0.3, at: at + 0.55 }); break; }
      case 'gate_pass': { const out = this.out(name, 1200, 1, 0.4); if (!out) return; [784, 988, 1175, 1568].forEach((f, i) => a.tone(out, { f, type: 'triangle', dur: 0.7, vol: 0.09, at: i * 0.08 })); for (let i = 0; i < 8; i++) a.noise(out, { f: 2500, q: 5, dur: 0.03, vol: 0.12, at: 0.35 + i * 0.07 }); break; }
      case 'yandere': { const out = this.out(name, 2500, 1, 0.5); if (!out) return; const c = a.ctx, t = c.currentTime;
        for (const at of [0, 0.28, 0.95, 1.23, 1.9, 2.18]) a.tone(out, { f: 62, f2: 40, dur: 0.18, vol: 0.6, at });
        const ws = this.shaper(out), g = c.createGain(); g.connect(ws); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 1.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
        for (const f of [110, 116.5, 155.6, 233]) { const os = c.createOscillator(); os.type = 'sawtooth'; os.frequency.value = f; os.connect(g); os.start(t); os.stop(t + 2.9); }
        a.noise(out, { f: 300, f2: 4000, q: 1, dur: 1.7, vol: 0.25, attack: 1.5 });
        break; }
      default: break;
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Portal hum: one persistent low drone whose level follows the nearest dungeon portal
  buildHum() {
    const a = this.a, c = a.ctx; if (this.hum || !c) return;
    const g = c.createGain(); g.gain.value = 0; g.connect(a.sfxGain);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.connect(g);
    for (const [f, type] of [[55, 'sine'], [82.5, 'triangle'], [110.6, 'sine']]) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(lp); o.start(); }
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.35; lg.gain.value = 180; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    this.hum = g;
  }

  // ---------------------------------------------------------------------------------------------
  hooks() {
    const g = this.game, exp = this.exp, pl = g.player, self = this;
    // adaptive music moods
    const mm = g.musicMood.bind(g);
    g.musicMood = () => {
      const m = mm(); if (m === 'menu') return m;
      for (const e of g.world.hostilesOf('player')) {
        if (!e.alive || e.pos.distanceToSquared(pl.pos) > 95 * 95) continue;
        if (e.fateTag || APEX.includes(e.worldBoss?.id) || String(e.type).startsWith('god_')) return 'tragic';
      }
      if (m === 'boss' || m === 'battle') return m;
      const A = exp.academy; if (A?.campus && A.A.choice === 'enrolled' && A.near(90)) return 'academy';
      if (exp.rules?.cityAt(pl.pos.x, pl.pos.z)) return 'kingdom';
      return m;
    };
    // weapon swings (replace the generic whoosh for the player's combo)
    const sa = pl.startAttack;
    pl.startAttack = function () {
      self.suppressSwing = true;
      try { sa.call(this); } finally { self.suppressSwing = false; }
      const arch = archetypeOf(this.weaponType);
      self.sfx('w_' + arch, { heavy: this.actionData?.step?.heavy });
    };
    // crisp impacts when the player's attacks land
    const W = g.world, dmg = W.damage.bind(W);
    W.damage = (t, amount, o = {}) => {
      const hp = t.hp, r = dmg(t, amount, o);
      if (o.source === pl && t.team === 'enemy' && hp > t.hp && o.melee) this.sfx('impact', { pos: t.pos, arch: archetypeOf(pl.weaponType) });
      return r;
    };
    const C5 = exp.combat5;
    if (C5) {
      const hs = C5.hitStop.bind(C5); C5.hitStop = () => { if (C5.stopT <= 0) this.sfx('hitstop'); hs(); };
      const wu = C5.windup.bind(C5); C5.windup = (p, skill) => { this.castEl = skill.element; wu(p, skill); };
      const rel = C5.release.bind(C5); C5.release = (c, isUlt, form) => { rel(c, isUlt, form); if (c === pl) this.sfx('el', { el: this.castEl, ult: isUlt }); };
      const df = C5.dashFx.bind(C5); C5.dashFx = (p, st) => { df(p, st); this.sfx('dash', { style: st }); };
    }
    // roars for dragons and demons
    bus.on('bossIntro', ({ name = '', title = '' }) => {
      const s = (name + ' ' + title).toLowerCase();
      if (/dragon|wyrm|ignivar|aethelgard|astrea/.test(s)) this.sfx('roar', { kind: 'dragon' });
      else if (/demon|vaelthrax|azgaroth|lilith|abyss|legion/.test(s)) this.sfx('roar', { kind: 'demon' });
    });
    // Tree of Fates, Chrono Regression, yandere corruption
    const F = exp.fates;
    if (F) {
      const disc = F.discover.bind(F);
      F.discover = () => { const n = Object.keys(F.meta.discovered).length; disc(); if (Object.keys(F.meta.discovered).length > n && n > 0) this.sfx('fate'); };
      const reg = F.regress.bind(F); F.regress = (id) => { this.sfx('regress'); return reg(id); };
      const cor = F.corrupt.bind(F); F.corrupt = (list) => { this.sfx('yandere'); return cor(list); };
      const rd = F.ui.render.bind(F.ui); F.ui.render = () => { if (F.ui.tab === 'tree' && this.lastTab !== 'tree') this.sfx('fate'); this.lastTab = F.ui.tab; rd(); };
    }
    const death = exp.onPlayerDeath.bind(exp);
    exp.onPlayerDeath = (p) => { const r = death(p); if (r && exp.setup.death === 'chrono') this.sfx('regress'); return r; };
    // gate checkpoints
    const R = exp.rules;
    if (R) {
      const cp = R.checkpoint.bind(R); R.checkpoint = (C) => { if (!R.d.access[C.key]) this.sfx('gate_halt'); return cp(C); };
      const sp = R.setPortcullis.bind(R);
      R.setPortcullis = (C, open) => { const was = C.portOpen; sp(C, open); if (open && was === false && C.gates.some((G) => Math.hypot(pl.pos.x - G.x, pl.pos.z - G.z) < 60)) this.sfx('gate_pass'); };
    }
  }

  // ---------------------------------------------------------------------------------------------
  hud() {
    const g = this.game, st = g.state.settings, menu = document.querySelector('#ui-root [data-a="menu"]');
    if (!menu) return;
    const b = document.createElement('button'); b.className = 'btn audio-btn'; b.title = 'Sound & music';
    const pop = document.createElement('div'); pop.className = 'audio-pop panel hidden';
    const icon = () => { b.textContent = st.muted ? '🔇' : (st.master ?? 1) < 0.35 ? '🔈' : '🔊'; };
    const slider = (k, label) => `<label>${label}<input type="range" min="0" max="1" step="0.05" value="${st[k] ?? 1}" data-k="${k}"></label>`;
    pop.innerHTML = `<div class="h2">🎵 Sound</div>${slider('master', 'Master')}${slider('music', 'Music')}${slider('sfx', 'Effects')}<button class="btn small" data-mute></button><div class="muted ap-mood"></div>`;
    const sync = () => { icon(); pop.querySelector('[data-mute]').textContent = st.muted ? '🔇 Unmute' : '🔊 Mute all'; };
    b.addEventListener('click', (e) => { e.stopPropagation(); this.a.init(); pop.classList.toggle('hidden'); pop.querySelector('.ap-mood').textContent = `Now playing: ${this.a.music?.mood || '—'} theme`; });
    pop.addEventListener('click', (e) => e.stopPropagation());
    pop.querySelectorAll('input').forEach((r) => r.addEventListener('input', () => { st[r.dataset.k] = parseFloat(r.value); g.state.saveSettings(); this.a.applyVolumes(); icon(); }));
    pop.querySelector('[data-mute]').addEventListener('click', () => { this.a.toggleMute(); sync(); });
    document.addEventListener('pointerdown', (e) => { if (!pop.contains(e.target) && e.target !== b) pop.classList.add('hidden'); });
    menu.before(b); menu.parentElement.parentElement.appendChild(pop);
    sync(); this.syncIcon = sync;
  }

  // ---------------------------------------------------------------------------------------------
  update(dt) {
    if (!this.hum || !this.a.ctx) return;
    this.portalT -= dt; if (this.portalT > 0) return; this.portalT = 0.3;
    const p = this.game.player.pos, P = this.exp.rules?.portals || [];
    let best = 99; for (const x of P) { if (!x.grp.visible) continue; const d = Math.hypot(p.x - x.D.x, p.z - x.D.z); if (d < best) best = d; }
    const v = this.game.mode === 'play' && !this.game.dungeon?.active && best < 40 ? (1 - best / 40) * 0.16 : 0;
    this.hum.gain.setTargetAtTime(v, this.a.ctx.currentTime, 0.4);
    if (this.syncIcon && this._muted !== this.game.state.settings.muted) { this._muted = this.game.state.settings.muted; this.syncIcon(); }
  }
}
