import { xpNeed } from '../progression/XpCurve.js';
// Persistent game state: settings, player profile (appearance), progression and loadout.
// Story and Creative worlds live in independent save slots; the last one played is "active".
export const SAVE_KEYS = { story: 'isekai-chronicles-save-v2', creative: 'isekai-chronicles-save-creative' };
const ACTIVE_KEY = 'isekai-active-world';
export const activeWorld = () => { try { return localStorage.getItem(ACTIVE_KEY) === 'creative' ? 'creative' : 'story'; } catch { return 'story'; } };
export const setActiveWorld = (m) => { try { localStorage.setItem(ACTIVE_KEY, m === 'creative' ? 'creative' : 'story'); } catch { /* ignore */ } };
const SETTINGS_KEY = 'isekai-chronicles-settings-v1';
const EXTRA = ['inv', 'guild', 'party', 'kingdom', 'travel', 'dungeons', 'bosses', 'tourney', 'divine', 'setup', 'expansion'];
// Manual save slots: 3 per world mode (save fix). Slots from before the fix used one shared key
// with no mode stored ("legacy"): they are kept untouched and only loaded after a confirmation.
const LEGACY_SLOT_KEY = (i) => `isekai-chronicles-slot-${i}`;
const SLOT_KEY = (mode, i) => `isekai-chronicles-slot-${mode}-${i}`;
const BACKUP_KEY = (mode) => `isekai-chronicles-backup-${mode}`;      // previous autosave, kept before a load/import replaces it
export const SAVE_FORMAT = 4;
export const GAME_ID = 'chrono-sovereign';
export const MODE_NAME = { story: 'Story & Survival', creative: 'Creative Sandbox' };
const MODES = ['story', 'creative'];
const LEGACY_GAME_IDS = ['isekai-chronicles'];          // game id written by exports before the save fix
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v) => typeof v === 'number' && Number.isFinite(v);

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
    // a brand-new Story player needs no setup screens: the world is ready with the standard rules (PLAY on the title)
    if (!save && !this.setup && this.worldMode === 'story') this.setup = { mode: 'story', style: this.settings.artStyle || 'anime', tier: this.settings.quality, origin: 'royal', death: 'standard', threat: 1, seed: Math.random().toString(36).slice(2, 10).toUpperCase(), createdAt: Date.now() };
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
        ...Object.fromEntries(EXTRA.map((k) => [k, this[k]])), version: SAVE_FORMAT, worldMode: this.worldMode, savedAt: Date.now(),
      }));
      this.hasSave = true;
      return true;
    } catch { return false; }
  }
  raw() { try { return localStorage.getItem(this.key); } catch { return null; } }
  exportJSON() {
    const data = JSON.parse(this.raw() || '{}');
    return JSON.stringify({ game: GAME_ID, format: SAVE_FORMAT, mode: this.worldMode, exportedAt: new Date().toISOString(), data }, null, 1);
  }
  // ---- Save validation (Task 2) ------------------------------------------------------------------
  // Checks the structure and types of one save's data (an autosave, a slot or an export's `data`).
  // Only fields the game reads on load are checked; unknown extra fields are allowed so older and
  // newer saves stay loadable. Throws a short, player-facing Error.
  static checkData(d) {
    const bad = (f) => { throw new Error(`This save file is damaged (${f}).`); };
    if (!isObj(d) || !isObj(d.profile) || !isObj(d.progress)) throw new Error('Not a valid Chrono Sovereign save file.');
    if (d.version !== undefined) {
      if (!Number.isInteger(d.version) || d.version < 1) bad('version');
      if (d.version > SAVE_FORMAT) throw new Error('This save was made by a newer version of the game and cannot be loaded here.');
    }
    if (d.worldMode !== undefined && !MODES.includes(d.worldMode)) bad('world mode');
    if (d.savedAt !== undefined && !num(d.savedAt)) bad('save time');
    const P = d.profile, D = defaultProfile();
    for (const k of Object.keys(D)) if (P[k] !== undefined && typeof P[k] !== typeof D[k]) bad(`profile.${k}`);
    const G = d.progress;
    if (!Number.isInteger(G.level) || G.level < 1 || G.level > 100000) bad('progress.level');
    for (const k of ['xp', 'gold', 'kills', 'playTime']) if (G[k] !== undefined && !num(G[k])) bad(`progress.${k}`);
    if (G.unlocked !== undefined && !(Array.isArray(G.unlocked) && G.unlocked.every((x) => typeof x === 'string'))) bad('progress.unlocked');
    for (const k of ['active', 'passive']) if (G[k] !== undefined && !(Array.isArray(G[k]) && G[k].length <= 16 && G[k].every((x) => x === null || typeof x === 'string'))) bad(`progress.${k}`);
    if (G.ultimate !== undefined && G.ultimate !== null && typeof G.ultimate !== 'string') bad('progress.ultimate');
    if (G.zeroStart !== undefined && typeof G.zeroStart !== 'boolean') bad('progress.zeroStart');
    if (d.creative !== undefined && typeof d.creative !== 'boolean') bad('creative');
    if (d.creativeOpts !== undefined && d.creativeOpts !== null && !isObj(d.creativeOpts)) bad('creativeOpts');
    if (d.world !== undefined && d.world !== null && !(isObj(d.world) && [d.world.x, d.world.z].every((v) => v === undefined || v === null || num(v)) && (d.world.time === undefined || num(d.world.time)))) bad('world position');
    for (const k of EXTRA) if (d[k] !== undefined && d[k] !== null && !isObj(d[k])) bad(k);
    const I = d.inv;
    if (I) {
      if (I.items !== undefined && !(isObj(I.items) && Object.values(I.items).every(num))) bad('inventory items');
      if (I.gear !== undefined && !(Array.isArray(I.gear) && I.gear.every((g) => isObj(g) && typeof g.uid === 'string' && (g.stats === undefined || isObj(g.stats))))) bad('inventory gear');
      if (I.equip !== undefined && !(isObj(I.equip) && Object.values(I.equip).every((v) => typeof v === 'string'))) bad('equipment');
    }
    if (d.party) { for (const k of ['active', 'pets', 'heroes']) if (d.party[k] !== undefined && !Array.isArray(d.party[k])) bad(`party.${k}`); if (d.party.recruited !== undefined && !isObj(d.party.recruited)) bad('party.recruited'); }
    if (d.guild) { for (const k of ['points', 'rank']) if (d.guild[k] !== undefined && !num(d.guild[k])) bad(`guild.${k}`); for (const k of ['active', 'board']) if (d.guild[k] !== undefined && !Array.isArray(d.guild[k])) bad(`guild.${k}`); }
    return d;
  }
  // Which world a stored save (slot) belongs to: 'story' | 'creative' | null (unknown). Never guessed
  // from the "creative" (God Mode) flag — a Story world can have God Mode on.
  static modeOf(d) { if (d?.worldMode !== undefined && !MODES.includes(d.worldMode)) throw new Error('This save has an unknown world mode.'); return d?.worldMode || null; }
  // Classify and fully check an imported file. Returns { data, mode, legacy }. Accepted shapes:
  //  1. Current export  { game:'chrono-sovereign', format:1..SAVE_FORMAT (≥4), mode, exportedAt, data }
  //  2. Pre-fix export  { game:'isekai-chronicles', exportedAt, data(version ≤ 3, no worldMode) }  → legacy
  //  3. Bare pre-fix save object (version ≤ 3, no worldMode, no wrapper; the old importer took it) → legacy
  // Anything else is rejected.
  static parseFile(obj) {
    const NOT = 'This is not a Chrono Sovereign save file.';
    if (!isObj(obj)) throw new Error(NOT);
    const wrapped = ['data', 'game', 'format', 'mode', 'exportedAt'].some((k) => k in obj);
    if (wrapped) {
      if (obj.format !== undefined || obj.game === GAME_ID || obj.mode !== undefined) {           // current format
        if (obj.game === undefined) throw new Error('This save file has no game identifier, so it cannot be trusted.');
        if (obj.game !== GAME_ID) throw new Error('This save file is from a different game.');
        if (obj.format === undefined) throw new Error('This save file has no format version.');
        if (!Number.isInteger(obj.format) || obj.format < 4) throw new Error('This save file has an unknown format version.');
        if (obj.format > SAVE_FORMAT) throw new Error('This save was made by a newer version of the game and cannot be imported here.');
        if (!MODES.includes(obj.mode)) throw new Error('This save file does not say which world it belongs to.');
        if (typeof obj.exportedAt !== 'string' || Number.isNaN(Date.parse(obj.exportedAt))) throw new Error('This save file is damaged (export time).');
        const d = GameState.checkData(obj.data);
        if (d.version !== undefined && d.version > obj.format) throw new Error('This save file is damaged (version mismatch).');
        if (d.worldMode !== undefined && d.worldMode !== obj.mode) throw new Error('This save file is damaged (its world mode does not match its data).');
        return { data: d, mode: obj.mode, legacy: false };
      }
      if (LEGACY_GAME_IDS.includes(obj.game)) {                                                   // pre-fix export
        const d = GameState.checkData(obj.data);
        if ((d.version !== undefined && d.version > 3) || d.worldMode !== undefined) throw new Error('This save file is damaged (version mismatch).');
        return { data: d, mode: null, legacy: true };
      }
      if (obj.game !== undefined) throw new Error('This save file is from a different game.');
      throw new Error(NOT);
    }
    if (obj.worldMode !== undefined || (obj.version !== undefined && obj.version > 3)) {
      throw new Error('This is raw browser save data, not an exported save file. Use ⬇ Export JSON to make one.');
    }
    return { data: GameState.checkData(obj), mode: null, legacy: true };                         // bare pre-fix save
  }
  // Read and check a save file WITHOUT changing anything. Returns { data, mode, legacy, match, name, level }.
  inspectJSON(text) {
    if (typeof text !== 'string' || !text.trim()) throw new Error('The file is empty.');
    if (text.length > 20e6) throw new Error('The file is too large to be a save.');
    let obj; try { obj = JSON.parse(text); } catch { throw new Error('The file is not valid JSON.'); }
    const { data, mode, legacy } = GameState.parseFile(obj);
    return { data, mode, legacy, match: mode === this.worldMode, name: data.profile.name || 'Hero', level: data.progress.level };
  }
  // Write checked data into the CURRENT world's autosave. A save of the other mode is refused; a
  // legacy save needs allowLegacy (the caller asked the player first). The replaced autosave is backed
  // up first. All-or-nothing: if the browser refuses a write, the backup is put back as it was.
  _writeCurrent(data, mode, allowLegacy) {
    if (mode && mode !== this.worldMode) throw new Error(`This is a ${MODE_NAME[mode]} save. You are in ${MODE_NAME[this.worldMode]} — switch worlds from the title screen to use it.`);
    if (!mode && !allowLegacy) throw new Error('This save is from an older version and needs confirmation.');
    const out = JSON.stringify({ ...data, worldMode: this.worldMode });
    const BK = BACKUP_KEY(this.worldMode), prev = this.raw(), prevBackup = localStorage.getItem(BK);
    try {
      if (prev) localStorage.setItem(BK, prev);
      localStorage.setItem(this.key, out);
    } catch {
      // the failed setItem left the autosave as it was; only the backup needs putting back
      try { if (prevBackup !== null) localStorage.setItem(BK, prevBackup); else localStorage.removeItem(BK); } catch { /* ignore */ }
      throw new Error('Not enough browser storage to load this save. Nothing was changed.');
    }
  }
  importJSON(text, allowLegacy = false) { const r = this.inspectJSON(text); this._writeCurrent(r.data, r.mode, allowLegacy); return r.data; }
  static info(s, legacy = false) { return s ? { name: s.profile?.name, level: s.progress?.level, at: s.savedAt, kingdom: s.kingdom?.founded ? s.kingdom.name : null, tier: s.divine?.tier || 0, mode: legacy ? null : (s.worldMode || null), legacy } : null; }
  slotInfo(i) { try { return GameState.info(JSON.parse(localStorage.getItem(SLOT_KEY(this.worldMode, i)))); } catch { return null; } }
  saveToSlot(i) {
    const r = this.raw(); if (!r) return false;
    const d = JSON.parse(r); d.worldMode = this.worldMode; d.version = SAVE_FORMAT; d.savedAt = d.savedAt || Date.now();
    localStorage.setItem(SLOT_KEY(this.worldMode, i), JSON.stringify(d)); return true;
  }
  loadSlot(i) {
    const r = localStorage.getItem(SLOT_KEY(this.worldMode, i)); if (!r) return false;
    let d; try { d = JSON.parse(r); } catch { throw new Error('This slot is damaged and cannot be loaded.'); }
    GameState.checkData(d); this._writeCurrent(d, GameState.modeOf(d) || this.worldMode, false); return true;
  }
  deleteSlot(i) { localStorage.removeItem(SLOT_KEY(this.worldMode, i)); }
  // legacy (pre-fix) shared slots — read-only except an explicit, confirmed load or delete
  legacySlotInfo(i) { try { return GameState.info(JSON.parse(localStorage.getItem(LEGACY_SLOT_KEY(i))), true); } catch { return null; } }
  loadLegacySlot(i) { const r = localStorage.getItem(LEGACY_SLOT_KEY(i)); if (!r) return false; let d; try { d = JSON.parse(r); } catch { throw new Error('This old slot is damaged and cannot be loaded.'); } GameState.checkData(d); this._writeCurrent(d, null, true); return true; }
  deleteLegacySlot(i) { localStorage.removeItem(LEGACY_SLOT_KEY(i)); }
  resetProgress() { this.progress = defaultProgress(); this.world = null; this.needsReset = true; }
  xpToNext(level = this.progress.level) { return xpNeed(level); }   // Task 6.1 curve (js/progression/XpCurve.js)
}

// A custom World Seed makes every random roll in this world repeatable (spawns, loot, NPC looks, events…).
function seedRandom(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  Math.random = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
