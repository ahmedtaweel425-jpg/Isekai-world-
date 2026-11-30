// Persistent game state: settings, player profile (appearance), progression and loadout.
// Story and Creative worlds live in independent save slots; the last one played is "active".
export const SAVE_KEYS = { story: 'isekai-chronicles-save-v2', creative: 'isekai-chronicles-save-creative' };
const ACTIVE_KEY = 'isekai-active-world';
export const activeWorld = () => { try { return localStorage.getItem(ACTIVE_KEY) === 'creative' ? 'creative' : 'story'; } catch { return 'story'; } };
export const setActiveWorld = (m) => { try { localStorage.setItem(ACTIVE_KEY, m === 'creative' ? 'creative' : 'story'); } catch { /* ignore */ } };
const SETTINGS_KEY = 'isekai-chronicles-settings-v1';
const EXTRA = ['inv', 'guild', 'party', 'kingdom', 'travel', 'dungeons', 'bosses', 'tourney', 'divine', 'setup', 'expansion'];
const SLOT_KEY = (i) => `isekai-chronicles-slot-${i}`;

export const defaultProfile = () => ({
  name: 'Summoned Hero',
  race: 'human',
  hairStyle: 'spiky',
  hairColor: '#2b2b44',
  eyeColor: '#38c8ff',
  skinColor: '#f2d2b6',
  horns: 'none',
  wings: 'none',
  halo: false,
  scar: 'none',
  armor: 'knight',
  armorColor: '#3c4a8a',
  trimColor: '#e8c060',
  cape: 'long',
  capeColor: '#8a1c3c',
  classId: 'swordsman',
  aura: 'auto',
});

export const defaultProgress = () => ({
  level: 1, xp: 0, gold: 250,
  unlocked: [],          // skill ids learned in normal mode
  active: [null, null, null, null, null, null],
  passive: [null, null, null, null],
  ultimate: null,
  kills: 0,
  playTime: 0,
  zeroStart: true,      // story mode: start from zero (1 skill, unregistered, no kingdom)
});

export const defaultSettings = () => ({
  quality: (matchMedia('(pointer: coarse)').matches ? 'mortal' : 'adventurer'), artStyle: 'anime',
  master: 1, muted: false, music: 0.45, sfx: 0.7, sensitivity: 1, invertY: false, showFps: false, touch: 'auto',
});

export class GameState {
  constructor() {
    this.settings = Object.assign(defaultSettings(), this._read(SETTINGS_KEY) || {});
    this.worldMode = activeWorld();
    this.key = SAVE_KEYS[this.worldMode];
    const save = this._read(this.key);
    this.hasSave = !!save;
    this.profile = Object.assign(defaultProfile(), save?.profile || {});
    this.progress = Object.assign(defaultProgress(), save?.progress || {});
    this.creative = save?.creative ?? false;
    this.creativeOpts = Object.assign({ infinite: true, flight: false, speed: false, oneHit: false }, save?.creativeOpts || {});
    this.world = save?.world || null; // {x,z,time}
    for (const k of EXTRA) this[k] = save?.[k] || null;
    if (!save) { try { this.setup = JSON.parse(sessionStorage.getItem('isekai-setup')) || null; } catch { this.setup = null; } }
    if (this.worldMode === 'creative') this.creative = true;   // Creative Sandbox world: everything unlocked
    else if (save?.setup) this.creative = false;             // Story worlds made by the World Setup never use cheats
    if (this.setup?.seed) seedRandom(this.setup.seed);
    if (save && save.progress && save.progress.zeroStart === undefined) {
      // Older save. A hero who has barely started gets the new zero-to-hero start; anyone further along keeps their progress.
      const fresh = (save.progress.level || 1) <= 2 && !(save.guild?.points) && !save.kingdom?.founded && !this.creative;
      this.progress.zeroStart = fresh;
      if (fresh) {
        Object.assign(this.progress, { unlocked: [], active: [null, null, null, null, null, null], ultimate: null });
        if (this.guild) this.guild.registered = false;
      }
    }
  }
  _read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
  saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch { /* ignore */ } }
  save(extra = {}) {
    this.world = extra.world || this.world;
    try {
      localStorage.setItem(this.key, JSON.stringify({
        profile: this.profile, progress: this.progress, creative: this.creative,
        creativeOpts: this.creativeOpts, world: this.world,
        ...Object.fromEntries(EXTRA.map((k) => [k, this[k]])), version: 3, savedAt: Date.now(),
      }));
      this.hasSave = true;
      return true;
    } catch { return false; }
  }
  raw() { try { return localStorage.getItem(this.key); } catch { return null; } }
  exportJSON() { return JSON.stringify({ game: 'isekai-chronicles', exportedAt: new Date().toISOString(), data: JSON.parse(this.raw() || '{}') }, null, 1); }
  static validate(obj) {
    const d = obj?.data || obj;
    if (!d || typeof d !== 'object' || !d.profile || !d.progress || typeof d.progress.level !== 'number') throw new Error('Not a valid Isekai Chronicles save file.');
    return d;
  }
  importJSON(text) { const d = GameState.validate(JSON.parse(text)); localStorage.setItem(this.key, JSON.stringify(d)); return d; }
  slotInfo(i) { try { const s = JSON.parse(localStorage.getItem(SLOT_KEY(i))); return s ? { name: s.profile?.name, level: s.progress?.level, at: s.savedAt, kingdom: s.kingdom?.founded ? s.kingdom.name : null, tier: s.divine?.tier || 0 } : null; } catch { return null; } }
  saveToSlot(i) { const r = this.raw(); if (r) localStorage.setItem(SLOT_KEY(i), r); }
  loadSlot(i) { const r = localStorage.getItem(SLOT_KEY(i)); if (!r) return false; GameState.validate(JSON.parse(r)); localStorage.setItem(this.key, r); return true; }
  deleteSlot(i) { localStorage.removeItem(SLOT_KEY(i)); }
  resetProgress() { this.progress = defaultProgress(); this.world = null; this.needsReset = true; }
  xpToNext(level = this.progress.level) { return Math.floor(80 * Math.pow(level, 1.45) + 40); }
}

// A custom World Seed makes every random roll in this world repeatable (spawns, loot, NPC looks, events…).
function seedRandom(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  Math.random = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
