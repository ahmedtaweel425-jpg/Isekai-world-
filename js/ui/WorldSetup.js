import { el } from '../core/utils.js';
import { TIER_KEYS, TIER_INFO } from '../engine/Renderer.js';
import { ART_STYLES, STYLE_KEYS } from '../engine/Visuals.js';
import { ORIGINS, DEATH_LAWS, THREATS } from '../expansion/Expansion.js';
import { SAVE_KEYS } from '../core/GameState.js';

// "New World Setup" — full start flow: mode, art style, graphics tier, origin, death law,
// threat tier and seed. Confirming creates a fresh world in that mode's own save slot and
// continues into the 3D character creator.
export class WorldSetup {
  constructor(game) {
    this.game = game;
    this.root = el('div', 'world-setup hidden');
    document.getElementById('ui-root').appendChild(this.root);
    const s = game.state.settings;
    this.c = { mode: 'story', style: s.artStyle || 'anime', tier: game.renderer.qualityName, origin: 'royal', death: 'standard', threat: 1, seed: '' };
  }
  isOpen() { return !this.root.classList.contains('hidden'); }
  open(fromMenu = false) {
    this.fromMenu = fromMenu;
    this.render();
    this.root.classList.remove('hidden');
  }
  close() { this.root.classList.add('hidden'); }
  has(mode) { try { return !!localStorage.getItem(SAVE_KEYS[mode]); } catch { return false; } }
  render() {
    const c = this.c;
    const card = (group, key, icon, name, desc, on) => `<button class="ws-card ${on ? 'on' : ''}" data-g="${group}" data-k="${key}"><b>${icon} ${name}</b><span>${desc}</span></button>`;
    this.root.innerHTML = `
      <div class="ws-panel">
        <div class="ws-head"><div class="h1">🌍 New World Setup</div><button class="btn small" data-close>✕</button></div>
        <div class="ws-body">
          <div class="ws-sec"><div class="h2">Game Mode</div><div class="ws-grid two">
            ${card('mode', 'story', '⚔', 'Story & Survival', 'Balanced progression from zero. Unregistered, one skill, no kingdom. No cheats.' + (this.has('story') ? ' <i>(replaces your Story save)</i>' : ''), c.mode === 'story')}
            ${card('mode', 'creative', '✨', 'Creative Sandbox', 'Separate save slot. Infinite stats, flight, spawners, all 1,500+ skills & artifacts.' + (this.has('creative') ? ' <i>(replaces your Creative save)</i>' : ''), c.mode === 'creative')}
          </div></div>
          <div class="ws-sec"><div class="h2">World Visual Art Style</div><div class="ws-grid">
            ${STYLE_KEYS.map((k) => card('style', k, ART_STYLES[k].icon, ART_STYLES[k].name, ART_STYLES[k].desc, c.style === k)).join('')}
          </div></div>
          <div class="ws-sec"><div class="h2">Graphics Tier</div><div class="ws-grid">
            ${TIER_KEYS.map((k, i) => card('tier', k, '◆'.repeat(i + 1), TIER_INFO[k].name, TIER_INFO[k].desc, c.tier === k)).join('')}
          </div></div>
          <div class="ws-sec"><div class="h2">Isekai Origin <span class="muted">— you are the sole Summoned Protagonist</span></div><div class="ws-grid two">
            ${Object.entries(ORIGINS).map(([k, o]) => card('origin', k, o.icon, o.name, o.desc, c.origin === k)).join('')}
          </div></div>
          <div class="ws-sec"><div class="h2">Death & Time Law</div><div class="ws-grid two">
            ${Object.entries(DEATH_LAWS).map(([k, o]) => card('death', k, o.icon, o.name, o.desc, c.death === k)).join('')}
          </div></div>
          <div class="ws-sec"><div class="h2">World Threat Tier</div><div class="seg ws-seg">
            ${THREATS.map((t, i) => `<button class="${c.threat === i ? 'on' : ''}" data-threat="${i}" title="${t.desc}">${t.name}</button>`).join('')}
          </div><div class="muted ws-note">${THREATS[c.threat].desc}</div></div>
          <div class="ws-sec"><div class="h2">World Seed</div>
            <div class="row"><input class="ws-seed" maxlength="24" placeholder="Random" value="${c.seed}"><button class="btn small" data-dice>🎲</button></div>
            <div class="muted ws-note">The same seed repeats the same spawns, loot rolls, NPC looks and world events.</div>
          </div>
        </div>
        <div class="ws-foot"><span class="muted">Next: full 3D Character Creator</span><button class="btn gold" data-go>Create World →</button></div>
      </div>`;
    const R = this.root;
    R.querySelector('[data-close]').onclick = () => { this.close(); if (!this.fromMenu) this.game.ui.menu.showTitle(); };
    R.querySelectorAll('.ws-card').forEach((b) => b.addEventListener('click', () => {
      this.game.audio.play('ui');
      c[b.dataset.g] = b.dataset.k;
      if (b.dataset.g === 'style') this.game.visuals.applyStyle(c.style);       // live preview behind the panel
      if (b.dataset.g === 'tier') this.game.setQuality(c.tier);
      this.keepScroll(() => this.render());
    }));
    R.querySelectorAll('[data-threat]').forEach((b) => b.addEventListener('click', () => { c.threat = +b.dataset.threat; this.keepScroll(() => this.render()); }));
    const seed = R.querySelector('.ws-seed');
    seed.addEventListener('input', () => { c.seed = seed.value.trim(); });
    R.querySelector('[data-dice]').onclick = () => { c.seed = Math.random().toString(36).slice(2, 10).toUpperCase(); seed.value = c.seed; };
    R.querySelector('[data-go]').onclick = () => this.create();
  }
  keepScroll(fn) { const b = this.root.querySelector('.ws-body'), y = b?.scrollTop || 0; fn(); const nb = this.root.querySelector('.ws-body'); if (nb) nb.scrollTop = y; }
  create() {
    const g = this.game, c = this.c;
    const seed = c.seed || Math.random().toString(36).slice(2, 10).toUpperCase();
    const setup = { mode: c.mode, style: c.style, tier: c.tier, origin: c.origin, death: c.death, threat: c.threat, seed, createdAt: Date.now() };
    g.state.settings.artStyle = c.style; g.state.settings.quality = c.tier; g.state.saveSettings();
    try { sessionStorage.setItem('isekai-setup', JSON.stringify(setup)); } catch { /* ignore */ }
    g.newGame(c.mode === 'creative' ? 'god' : 'new');
  }
}
