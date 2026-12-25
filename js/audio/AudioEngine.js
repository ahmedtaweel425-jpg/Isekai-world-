import { Music } from './Music.js';
import { rand, clamp } from '../core/utils.js';

// Fully procedural Web Audio SFX. No audio files.
export class AudioEngine {
  constructor(state) {
    this.state = state;
    this.ctx = null;
    this.last = new Map();
    this.listener = null;
    this.music = null;
  }
  // silence while the tab is in the background
  hush(on) { const c = this.ctx; if (!c) return; try { (on ? c.suspend() : c.resume())?.catch?.(() => {}); } catch { /* ignore */ } }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.ratio.value = 6;
    this.master = c.createGain(); this.master.gain.value = 0.9;
    this.sfxGain = c.createGain(); this.musicGain = c.createGain();
    this.sfxGain.connect(this.comp); this.musicGain.connect(this.comp);
    this.comp.connect(this.master); this.master.connect(c.destination);
    // shared reverb send
    this.verb = c.createConvolver();
    this.verb.buffer = this._impulse(2.2);
    this.verbGain = c.createGain(); this.verbGain.gain.value = 0.25;
    this.verb.connect(this.verbGain); this.verbGain.connect(this.comp);
    const len = c.sampleRate * 2;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    this.music = new Music(this);
    this.music.start();
  }
  _impulse(sec) {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec);
    const b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    return b;
  }
  applyVolumes() {
    if (!this.ctx) return;
    const st = this.state.settings;
    const m = st.muted ? 0 : (st.master ?? 1);
    this.sfxGain.gain.value = st.sfx * m;
    this.musicGain.gain.value = st.music * 0.6 * m;
  }
  get now() { return this.ctx.currentTime; }

  // ---------------------------------------------------------------- primitives
  _out(vol, pan = 0, verb = 0.2) {
    const c = this.ctx;
    const g = c.createGain(); g.gain.value = vol;
    let node = g;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); node = p; }
    node.connect(this.sfxGain);
    if (verb > 0) { const s = c.createGain(); s.gain.value = verb; node.connect(s); s.connect(this.verb); }
    return g;
  }
  tone(dest, { f = 440, f2 = null, type = 'sine', dur = 0.2, vol = 0.3, attack = 0.005, at = 0, detune = 0 }) {
    const c = this.ctx, t = this.now + at;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dest, { dur = 0.2, vol = 0.3, type = 'bandpass', f = 1000, f2 = null, q = 1, attack = 0.005, at = 0 }) {
    const c = this.ctx, t = this.now + at;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = rand(0.8, 1.2);
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dest);
    s.start(t, rand(0, 1.5)); s.stop(t + dur + 0.05);
  }

  // ---------------------------------------------------------------- element colour for casts/hits
  elementVoice(out, el, big, at = 0) {
    const k = big ? 1.6 : 1;
    switch (el) {
      case 'fire': this.noise(out, { f: 900, f2: 180, type: 'lowpass', dur: 0.6 * k, vol: 0.5, attack: 0.04, at }); this.tone(out, { f: 110, f2: 55, type: 'sawtooth', dur: 0.4, vol: 0.12, at }); break;
      case 'ice': [1568, 2093, 2637, 3136].forEach((f, i) => this.tone(out, { f, type: 'sine', dur: 0.5, vol: 0.08, at: at + i * 0.04 })); this.noise(out, { f: 6000, type: 'highpass', dur: 0.3, vol: 0.12, at }); break;
      case 'lightning': for (let i = 0; i < 6; i++) this.noise(out, { f: rand(2000, 5000), q: 2, dur: 0.05, vol: 0.4, at: at + i * rand(0.02, 0.05) }); this.tone(out, { f: 80, f2: 40, type: 'square', dur: 0.25, vol: 0.12, at }); break;
      case 'void': case 'gravity': this.tone(out, { f: 160, f2: 30, type: 'sine', dur: 0.9 * k, vol: 0.45, attack: 0.05, at }); this.tone(out, { f: 240, f2: 45, type: 'triangle', dur: 0.8, vol: 0.15, at, detune: 30 }); break;
      case 'spatial': this.tone(out, { f: 300, f2: 2400, type: 'sine', dur: 0.35, vol: 0.2, at }); this.tone(out, { f: 2400, f2: 300, type: 'sine', dur: 0.35, vol: 0.12, at: at + 0.05 }); break;
      case 'time': for (let i = 0; i < 4; i++) this.tone(out, { f: i % 2 ? 1800 : 1400, type: 'square', dur: 0.03, vol: 0.12, at: at + i * 0.09 }); this.tone(out, { f: 523, type: 'sine', dur: 0.8, vol: 0.12, at }); break;
      case 'holy': [880, 1108.7, 1318.5, 1760].forEach((f, i) => this.tone(out, { f, type: 'sine', dur: 1.0 * k, vol: 0.1, attack: 0.01, at: at + i * 0.03 })); break;
      case 'blood': this.noise(out, { f: 400, f2: 120, type: 'lowpass', q: 6, dur: 0.4, vol: 0.45, at }); this.tone(out, { f: 70, f2: 40, dur: 0.3, vol: 0.3, at }); break;
      case 'shadow': this.tone(out, { f: 98, type: 'sawtooth', dur: 0.6, vol: 0.12, at, detune: -20 }); this.tone(out, { f: 98, type: 'sawtooth', dur: 0.6, vol: 0.12, at, detune: 25 }); this.noise(out, { f: 300, type: 'lowpass', dur: 0.6, vol: 0.2, at }); break;
      case 'wind': this.noise(out, { f: 400, f2: 2500, q: 3, dur: 0.5 * k, vol: 0.35, attack: 0.08, at }); break;
      case 'earth': this.tone(out, { f: 90, f2: 35, dur: 0.5, vol: 0.5, at }); this.noise(out, { f: 600, f2: 100, type: 'lowpass', dur: 0.5, vol: 0.35, at }); break;
      case 'plasma': this.tone(out, { f: 200, f2: 1600, type: 'square', dur: 0.3, vol: 0.12, at }); this.tone(out, { f: 400, f2: 3200, type: 'sawtooth', dur: 0.25, vol: 0.06, at: at + 0.03 }); break;
      case 'soul': this.tone(out, { f: 660, f2: 440, type: 'sine', dur: 0.9, vol: 0.15, attack: 0.15, at }); this.tone(out, { f: 990, f2: 660, type: 'sine', dur: 0.9, vol: 0.08, attack: 0.2, at }); break;
      case 'chaos': for (let i = 0; i < 5; i++) this.tone(out, { f: rand(100, 1500), type: ['square', 'sawtooth', 'triangle'][i % 3], dur: 0.08, vol: 0.1, at: at + i * 0.05 }); this.noise(out, { f: 800, q: 8, dur: 0.4, vol: 0.2, at }); break;
      case 'nature': [659, 784, 988].forEach((f, i) => this.tone(out, { f, type: 'triangle', dur: 0.35, vol: 0.12, at: at + i * 0.06 })); this.noise(out, { f: 3000, type: 'highpass', dur: 0.2, vol: 0.08, at }); break;
      default: this.noise(out, { f: 1200, dur: 0.2, vol: 0.2, at });
    }
  }

  toggleMute() { this.state.settings.muted = !this.state.settings.muted; this.state.saveSettings(); this.applyVolumes(); return this.state.settings.muted; }
  play(name, o = {}) {
    if (!this.ctx || this.ctx.state !== 'running' || this.state.settings.muted) return;
    const nowMs = performance.now();
    const minGap = { hit: 35, crit: 50, zap: 60, coin: 40, swing: 50, explosion: 70, glint: 120 }[name] || 20;
    if (nowMs - (this.last.get(name) || 0) < minGap) return;
    this.last.set(name, nowMs);
    let vol = 1, pan = 0;
    if (o.pos && this.listener) {
      const dx = o.pos.x - this.listener.pos.x, dz = o.pos.z - this.listener.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 90) return;
      vol = 1 / (1 + d / 18);
      const yaw = this.listener.yaw;
      pan = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / (d + 4);
    }
    if (o.quiet) vol *= 0.5;
    const out = this._out(vol, pan, o.big ? 0.5 : 0.18);
    switch (name) {
      case 'swing': this.noise(out, { f: o.low ? 500 : 1500, f2: o.low ? 200 : 600, q: 1.5, dur: o.heavy || o.low ? 0.28 : 0.16, vol: 0.32, attack: 0.02 }); break;
      case 'hit': this.tone(out, { f: 150, f2: 60, dur: 0.12, vol: 0.4 }); this.noise(out, { f: 2500, f2: 800, dur: 0.08, vol: 0.3 }); break;
      case 'crit': this.tone(out, { f: 200, f2: 50, type: 'square', dur: 0.18, vol: 0.25 }); this.noise(out, { f: 4000, f2: 1000, dur: 0.15, vol: 0.4 }); this.tone(out, { f: 1760, type: 'sine', dur: 0.25, vol: 0.12 }); break;
      case 'cast': this.elementVoice(out, o.element, o.big); if (o.big) this.tone(out, { f: 55, f2: 110, type: 'sawtooth', dur: 1.2, vol: 0.2, attack: 0.2 }); break;
      case 'explosion': this.tone(out, { f: o.big ? 70 : 110, f2: 30, dur: o.big ? 1.0 : 0.6, vol: 0.6 }); this.noise(out, { f: 1800, f2: 120, type: 'lowpass', dur: o.big ? 1.1 : 0.6, vol: 0.55 }); this.elementVoice(out, o.element, false, 0.02); break;
      case 'whoosh': this.noise(out, { f: 300, f2: 1600, q: 2, dur: 0.8, vol: 0.25, attack: 0.5 }); break;
      case 'beam': this.tone(out, { f: 220, type: 'sawtooth', dur: o.dur || 1, vol: 0.12, attack: 0.05 }); this.tone(out, { f: 330, type: 'square', dur: o.dur || 1, vol: 0.05, attack: 0.05, detune: 12 }); this.elementVoice(out, o.element, false); break;
      case 'zap': this.tone(out, { f: 900, f2: 200, type: 'square', dur: 0.1, vol: 0.1 }); this.elementVoice(out, o.element, false); break;
      case 'domain': this.tone(out, { f: 55, type: 'sawtooth', dur: Math.min(3, o.dur || 2), vol: 0.18, attack: 0.3 }); this.tone(out, { f: 82.4, type: 'sine', dur: Math.min(3, o.dur || 2), vol: 0.2, attack: 0.3 }); this.elementVoice(out, o.element, true, 0.1); break;
      case 'summon': [220, 277, 330, 440].forEach((f, i) => this.tone(out, { f, type: 'triangle', dur: 0.5, vol: 0.1, at: i * 0.07 })); this.elementVoice(out, o.element, false); break;
      case 'shield': this.tone(out, { f: 440, f2: 880, type: 'triangle', dur: 0.4, vol: 0.18 }); this.tone(out, { f: 660, f2: 1320, type: 'sine', dur: 0.5, vol: 0.1, at: 0.05 }); break;
      case 'dash': this.noise(out, { f: 800, f2: 3000, q: 1, dur: 0.18, vol: 0.35 }); break;
      case 'jump': this.noise(out, { f: 500, f2: 1200, dur: 0.12, vol: 0.15 }); break;
      case 'parry': this.tone(out, { f: 2093, type: 'triangle', dur: 0.6, vol: 0.3 }); this.tone(out, { f: 3136, type: 'sine', dur: 0.8, vol: 0.18, at: 0.02 }); this.noise(out, { f: 5000, type: 'highpass', dur: 0.2, vol: 0.3 }); break;
      case 'guard': this.noise(out, { f: 3000, q: 4, dur: 0.06, vol: 0.18 }); break;
      case 'glint': this.tone(out, { f: 3520, type: 'sine', dur: 0.18, vol: 0.12 }); break;
      case 'hurt': this.tone(out, { f: 220, f2: 110, type: 'sawtooth', dur: 0.2, vol: 0.15 }); break;
      case 'death': this.tone(out, { f: o.low ? 160 : 300, f2: 50, type: 'sawtooth', dur: 0.5, vol: 0.15 }); this.noise(out, { f: 600, f2: 100, type: 'lowpass', dur: 0.4, vol: 0.2 }); break;
      case 'roar': this.tone(out, { f: 90, f2: 60, type: 'sawtooth', dur: 1.4, vol: 0.3, attack: 0.1 }); this.tone(out, { f: 93, f2: 58, type: 'sawtooth', dur: 1.4, vol: 0.3, attack: 0.1 }); this.noise(out, { f: 400, f2: 200, type: 'lowpass', q: 3, dur: 1.4, vol: 0.4, attack: 0.1 }); break;
      case 'levelup': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(out, { f, type: 'triangle', dur: 0.5, vol: 0.18, at: i * 0.08 })); break;
      case 'coin': this.tone(out, { f: 1319, type: 'square', dur: 0.06, vol: 0.06 }); this.tone(out, { f: 1760, type: 'square', dur: 0.1, vol: 0.06, at: 0.05 }); break;
      case 'ui': this.tone(out, { f: 880, type: 'sine', dur: 0.06, vol: 0.12 }); break;
      case 'deny': this.tone(out, { f: 180, type: 'square', dur: 0.1, vol: 0.08 }); break;
      default: break;
    }
  }
  update(dt, listenerPos, yaw, combat) {
    if (!this.ctx) return;
    this.listener = { pos: listenerPos, yaw };
    this.music?.update(dt, combat);
  }
}
