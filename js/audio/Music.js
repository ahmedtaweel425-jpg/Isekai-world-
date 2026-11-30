import { pick, clamp } from '../core/utils.js';

// Generative anime-style soundtrack: chord pads, arpeggios, bass, drums and a wandering melody.
// Mood: 'menu' | 'explore' | 'night' | 'battle' | 'boss'
const MOODS = {
  menu:    { bpm: 76,  prog: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], drums: 0, arp: 0.6, mel: 0.5, bass: 0.4 },
  explore: { bpm: 92,  prog: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], drums: 0.35, arp: 0.8, mel: 0.7, bass: 0.6 },
  kingdom: { bpm: 84,  prog: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], drums: 0.2, arp: 0.7, mel: 0.6, bass: 0.5, calm: true },
  night:   { bpm: 70,  prog: [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]], drums: 0, arp: 0.5, mel: 0.45, bass: 0.4 },
  battle:  { bpm: 138, prog: [[57, 60, 64], [55, 59, 62], [53, 57, 60], [52, 56, 59]], drums: 1, arp: 1, mel: 0.85, bass: 1 },
  academy: { bpm: 106, prog: [[60, 64, 67], [65, 69, 72], [62, 65, 69], [67, 71, 74]], drums: 0.25, arp: 0.9, mel: 0.6, bass: 0.45, calm: true, pluck: true },
  tragic:  { bpm: 132, prog: [[45, 48, 52], [41, 45, 48], [43, 47, 50], [44, 47, 52]], drums: 1, arp: 0.8, mel: 1, bass: 1, choir: true, scale: [0, 2, 3, 5, 7, 8, 11], taiko: true },
  boss:    { bpm: 150, prog: [[45, 48, 52], [46, 50, 53], [44, 48, 51], [52, 56, 59]], drums: 1, arp: 1, mel: 1, bass: 1 },
};
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const PENTA = [0, 3, 5, 7, 10];

export class Music {
  constructor(engine, mood = 'menu') {
    this.e = engine;
    this.mood = MOODS[mood] ? mood : 'menu';
    this.nextMood = this.mood;
    this.step = 0;
    this.nextTime = 0;
    this.melNote = 69;
    this.motif = [];
    this.out = null;
  }
  start(gain = 0.8) {
    const c = this.e.ctx;
    this.out = c.createGain(); this.out.gain.value = gain;
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 6000;
    this.out.connect(this.lp); this.lp.connect(this.e.musicGain);
    const s = c.createGain(); s.gain.value = 0.35; this.lp.connect(s); s.connect(this.e.verb);
    this.nextTime = c.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 30);
  }
  stop() { clearInterval(this.timer); this.timer = null; setTimeout(() => { try { this.lp.disconnect(); } catch { /* already gone */ } }, 600); }
  setMood(m) { if (MOODS[m]) this.nextMood = m; }
  update(dt, combat) {
    void dt;
    if (combat) this.setMood(combat);
  }
  schedule() {
    const c = this.e.ctx;
    if (!c || c.state !== 'running') return;
    while (this.nextTime < c.currentTime + 0.15) {
      this.playStep(this.step, this.nextTime);
      const M = MOODS[this.mood];
      this.nextTime += 60 / M.bpm / 4;
      this.step++;
      if (this.step % 16 === 0 && this.nextMood !== this.mood && this.step % 32 === 0) { this.mood = this.nextMood; this.motif = []; }
      if (this.step % 16 === 0 && this.nextMood !== this.mood && (this.nextMood === 'boss' || this.nextMood === 'battle')) { this.mood = this.nextMood; this.motif = []; }
    }
  }
  v(t, { f, type = 'sine', dur = 0.3, vol = 0.1, attack = 0.01, release = null, detune = 0, cutoff = null }) {
    const c = this.e.ctx;
    const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + (release || 0));
    let n = o;
    if (cutoff) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cutoff; o.connect(fl); n = fl; }
    n.connect(g); g.connect(this.out);
    o.start(t); o.stop(t + dur + (release || 0) + 0.05);
  }
  drum(t, kind, vol) {
    const c = this.e.ctx;
    if (kind === 'kick') {
      const o = c.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.3);
    } else {
      const s = c.createBufferSource(); s.buffer = this.e.noiseBuf;
      const fl = c.createBiquadFilter(); fl.type = kind === 'hat' ? 'highpass' : 'bandpass'; fl.frequency.value = kind === 'hat' ? 7000 : 1800;
      const g = c.createGain(); const d = kind === 'hat' ? 0.04 : 0.16;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      s.connect(fl); fl.connect(g); g.connect(this.out); s.start(t, Math.random()); s.stop(t + d + 0.02);
    }
  }
  playStep(step, t) {
    const S = this.e.state.settings; if (S.muted || !S.music || !(S.master ?? 1)) return;   // silent: keep time, build no nodes
    const M = MOODS[this.mood];
    const bar = Math.floor(step / 16) % 4;
    const s16 = step % 16;
    const chord = M.prog[bar];
    const beat = 60 / M.bpm;
    // pad on bar start
    if (s16 === 0) {
      for (const n of chord) {
        this.v(t, { f: mtof(n), type: 'sawtooth', dur: beat * 3.6, vol: 0.022, attack: 0.4, release: 0.6, detune: -8, cutoff: 1400 });
        this.v(t, { f: mtof(n), type: 'sawtooth', dur: beat * 3.6, vol: 0.022, attack: 0.4, release: 0.6, detune: 9, cutoff: 1400 });
      }
    }
    // tragic choir: vibrato sine voices an octave up, held across the bar
    if (M.choir && s16 === 0) for (const n of chord) for (const d of [-6, 7]) this.v(t, { f: mtof(n + 12), type: 'sine', dur: beat * 3.8, vol: 0.02, attack: 0.6, release: 0.8, detune: d });
    // bass
    if (M.bass && (s16 % 8 === 0 || (this.mood === 'battle' || this.mood === 'boss' || this.mood === 'tragic') && s16 % 4 === 2)) {
      this.v(t, { f: mtof(chord[0] - 12), type: this.mood === 'boss' || this.mood === 'tragic' ? 'sawtooth' : 'triangle', dur: beat * 0.45, vol: 0.12 * M.bass, cutoff: 600 });
    }
    // arpeggio
    const arpRate = this.mood === 'battle' || this.mood === 'boss' || this.mood === 'tragic' ? 1 : 2;
    if (M.arp && s16 % arpRate === 0) {
      const idx = (s16 / arpRate) % 4;
      const n = chord[idx % 3] + (idx === 3 ? 12 : 0) + 12;
      this.v(t, { f: mtof(n), type: M.pluck ? 'sine' : 'triangle', dur: beat * (M.pluck ? 0.14 : 0.22), vol: 0.035 * M.arp });
    }
    // drums
    if (M.drums) {
      if (s16 % 4 === 0) this.drum(t, 'kick', 0.5 * M.drums);
      if (s16 % 8 === 4) this.drum(t, 'snare', 0.22 * M.drums);
      if (s16 % 2 === 0) this.drum(t, 'hat', 0.05 * M.drums);
      if (this.mood === 'boss' && s16 === 14) this.drum(t, 'snare', 0.15);
      if (M.taiko && (s16 === 6 || s16 === 10)) this.drum(t, 'kick', 0.4);
    }
    // melody: motif-based random walk on A minor pentatonic
    if (M.mel && s16 % 2 === 0) {
      const mi = (Math.floor(step / 2)) % 16;
      if (this.motif.length < 16) {
        let note = null;
        if (Math.random() < (this.mood === 'night' ? 0.35 : 0.55)) {
          const SC = M.scale || PENTA, deg = SC.map((p) => 69 + p).concat(SC.map((p) => 81 + p));
          const cand = deg.filter((d) => Math.abs(d - this.melNote) <= 5);
          note = pick(cand.length ? cand : deg);
          if (s16 === 0) note = chord[0] + 24 > 84 ? chord[0] + 12 : chord[0] + 24;
          this.melNote = note;
        }
        this.motif.push(note);
      }
      const note = this.motif[mi];
      if (note) {
        const vary = bar === 3 && Math.random() < 0.3 ? 2 : 0;
        this.v(t, { f: mtof(note + vary + (M.calm ? 3 : 0)), type: this.mood === 'night' || M.calm ? 'sine' : 'square', dur: beat * 0.42, vol: (this.mood === 'night' ? 0.05 : 0.026) * M.mel, attack: 0.01, cutoff: 3200 });
        if (this.mood === 'night' || this.mood === 'menu' || M.calm) this.v(t, { f: mtof(note + 12), type: 'sine', dur: beat * 0.6, vol: 0.012 });
      }
    }
    if (s16 === 0) this.lp.frequency.setTargetAtTime(this.mood === 'night' ? 2400 : 7000, t, 0.5);
    void clamp;
  }
}
