import { SAVE_KEYS, setActiveWorld, MODE_NAME } from '../core/GameState.js';
import { EDITIONS, switchEdition } from '../core/Edition.js';
import { ART_STYLES, STYLE_KEYS } from '../engine/Visuals.js';
import { TIER_KEYS, TIER_INFO } from '../engine/Renderer.js';
import { el } from '../core/utils.js';
import { bus } from '../core/EventBus.js';
import { ask, tell } from './Ask.js';
import { openCredits } from './Credits.js';

// Title screen, pause menu and settings.
export class Menu {
  constructor(game) {
    this.game = game;
    this.title = el('div', 'title-screen hidden');
    this.pause = el('div', 'overlay hidden');
    document.getElementById('ui-root').append(this.title, this.pause);
  }
  showTitle() {
    const g = this.game;
    this.title.innerHTML = `
      <div class="title-logo">CHRONO<br>SOVEREIGN<small class="title-sub">SHATTERED FATES</small></div>
      <div class="title-tag">4 KINGDOMS · 1,500+ SKILLS · RULE YOUR OWN REALM</div>
      ${this.hasWorld('story') ? '<button class="btn primary" data-t="cont-story">▶ Continue Story & Survival</button>' : '<button class="btn gold play-now" data-t="play">▶ PLAY</button>'}
      ${this.hasWorld('creative') ? '<button class="btn" data-t="cont-creative">✨ Continue Creative Sandbox</button>' : ''}
      <button class="btn ${this.hasWorld('story') ? 'gold' : ''}" data-t="setup">🌍 ${this.hasWorld('story') ? 'New World Setup' : 'Custom World & Hero'}</button>
      <div class="row title-links"><button class="btn small" data-t="opts" aria-expanded="false">⚙ Graphics</button><button class="btn small" data-t="credits">Credits</button></div>
      <div class="title-opts hidden">
        <div class="row" style="justify-content:center">${this.editionSeg()}</div>
        <div class="row" style="justify-content:center">${this.qualitySeg()}</div>
      </div>`;
    this.title.classList.remove('hidden');
    this.bindQuality(this.title);
    this.title.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => {
      g.audio.init();
      g.audio.play('ui');
      const t = b.dataset.t;
      if (t === 'credits') { openCredits(g); return; }
      if (t === 'opts') { const o = this.title.querySelector('.title-opts'); b.setAttribute('aria-expanded', String(!o.classList.toggle('hidden'))); this.title.classList.toggle('opts-open', !o.classList.contains('hidden')); return; }
      this.title.classList.add('hidden');
      if (t === 'play') { g.quickPlay(); return; }
      if (t === 'setup') { g.ui.worldSetup.open(false); return; }
      const mode = t === 'cont-creative' ? 'creative' : 'story';
      if (mode === g.state.worldMode && g.state.hasSave) g.startPlay();
      else { setActiveWorld(mode); g.reloadToContinue(); }
    }));
  }
  editionSeg() {
    const cur = this.game.edition?.key;
    return `<div class="seg edition-seg">${Object.values(EDITIONS).map((E) => `<button class="${cur === E.key ? 'on' : ''}" data-edition="${E.key}" title="${E.desc}">${E.icon} ${E.name}</button>`).join('')}</div>`;
  }
  hasWorld(m) { try { return !!localStorage.getItem(SAVE_KEYS[m]); } catch { return false; } }
  styleSeg() {
    const cur = this.game.visuals?.styleKey;
    return `<div class="seg tiers">${STYLE_KEYS.map((k) => `<button class="${cur === k ? 'on' : ''}" data-style="${k}" title="${ART_STYLES[k].desc}">${ART_STYLES[k].icon} ${ART_STYLES[k].name}</button>`).join('')}</div>`;
  }
  qualitySeg() {
    const q = this.game.state.settings.quality;
    const cur = this.game.renderer.qualityName;
    return `<div class="seg tiers" data-quality>${TIER_KEYS.map((k) => `<button class="${cur === k ? 'on' : ''}" data-q="${k}" title="${TIER_INFO[k].desc}">${TIER_INFO[k].name}</button>`).join('')}</div>`;
  }
  bindQuality(root) {
    root.querySelectorAll('[data-edition]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.edition === this.game.edition?.key) return;
      switchEdition(this.game, b.dataset.edition);
    }));
    root.querySelectorAll('[data-style]').forEach((b) => b.addEventListener('click', () => {
      this.game.visuals.applyStyle(b.dataset.style);
      root.querySelectorAll('[data-style]').forEach((x) => x.classList.toggle('on', x === b));
    }));
    root.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
      this.game.setQuality(b.dataset.q);
      root.querySelectorAll('[data-q]').forEach((x) => x.classList.toggle('on', x.dataset.q === b.dataset.q));
    }));
  }
  open() {
    const g = this.game, s = g.state.settings, k = g.kingdom;
    this.pause.innerHTML = `
      <div class="menu panel scroll">
        <div class="h1">⏸ Paused</div>
        <button class="btn primary" data-m="resume">▶ Resume</button>
        <div class="three">
          <button class="btn" data-m="map">🗺 World Map</button><button class="btn" data-m="bag">🎒 Inventory</button><button class="btn" data-m="guild">📜 Guild</button>
          <button class="btn" data-m="party">👥 Party</button><button class="btn" data-m="kingdom">👑 Kingdom</button><button class="btn" data-m="grimoire">📖 Grimoire</button>
        </div>
        <div class="three">
          <button class="btn" data-m="tourney">🏟 Tournament</button><button class="btn" data-m="divine">✨ Reincarnation</button><button class="btn" data-m="creator">🎭 Character</button>
        </div>
        <div class="three">
          <button class="btn" data-m="classui">⚔ Class & Core (K)</button><button class="btn" data-m="royal">👑 Governance (O)</button><button class="btn" data-m="factions">🏛 Factions (Y)</button>
          <button class="btn" data-m="artifacts">🏺 Artifacts (L)</button><button class="btn" data-m="party">👥 Squad (P)</button>
        </div>
        <button class="btn ${g.state.creative ? 'on' : ''}" data-m="creative">✨ Isekai God Mode: ${g.state.creative ? 'ON' : 'OFF'}</button>
        <div class="muted" style="font-size:13px">${k.founded ? `👑 ${k.d.name} · Day ${k.d.day} · 👥 ${k.population} · 💰 Treasury ${Math.round(k.d.treasury)}` : '👑 No kingdom yet — raise the banner at the Sovereign Frontier'}<br>⚔ Kills: ${g.player.progress.kills} · Lv.${g.player.level} · Guild ${g.guild.rankName}-Rank · Skills learned: ${g.player.progress.unlocked.length}</div>
        <div class="h2" style="margin-top:8px">Settings</div>
        <div class="setting"><span>Edition</span>${this.editionSeg()}</div>
        <div class="muted" style="font-size:11px">${this.game.edition?.desc || ''} Same saves, continents & quests in both — switching reloads the game.</div>
        <div class="setting"><span>Graphics Tier</span>${this.qualitySeg()}</div>
        <div class="setting"><span>Art Style</span>${this.styleSeg()}</div>
        <div class="setting"><span>Master Volume</span><div class="row" style="flex-wrap:nowrap"><input type="range" min="0" max="1" step="0.05" value="${s.master ?? 1}" data-s="master"><button class="btn small ${s.muted ? 'danger' : ''}" data-m="mute">${s.muted ? '🔇 Muted' : '🔊'}</button></div></div>
        <div class="setting"><span>Music</span><input type="range" min="0" max="1" step="0.05" value="${s.music}" data-s="music"></div>
        <div class="setting"><span>Sound FX</span><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-s="sfx"></div>
        <div class="setting"><span>Sensitivity</span><input type="range" min="0.3" max="2.5" step="0.1" value="${s.sensitivity}" data-s="sensitivity"></div>
        <div class="setting"><span>Invert Y</span><div class="seg"><button class="${!s.invertY ? 'on' : ''}" data-b="invertY:false">Off</button><button class="${s.invertY ? 'on' : ''}" data-b="invertY:true">On</button></div></div>
        <div class="setting"><span>Show FPS</span><div class="seg"><button class="${!s.showFps ? 'on' : ''}" data-b="showFps:false">Off</button><button class="${s.showFps ? 'on' : ''}" data-b="showFps:true">On</button></div></div>
        <div class="setting"><span>Touch Controls</span><div class="seg">${['auto', 'on', 'off'].map((v) => `<button class="${s.touch === v ? 'on' : ''}" data-b="touch:${v}">${v}</button>`).join('')}</div></div>
        <div class="h2" style="margin-top:8px">Save / Load</div>
        <div class="muted" style="font-size:12px">Autosaves every minute to this browser. Use slots for backups, and Export to keep a file you can import on any device.</div>
        <div style="font-size:12px;margin:2px 0">Current world: <b>${g.state.worldMode === 'creative' ? '✨' : '⚔'} ${MODE_NAME[g.state.worldMode]}</b> <span class="muted">— these slots belong to this world only</span></div>
        ${[1, 2, 3].map((i) => this.slotRow(g.state.slotInfo(i), i, `${g.state.worldMode === 'creative' ? '✨' : '⚔'} Slot ${i}`, 'slot')).join('')}
        ${(() => { const L = [1, 2, 3].map((i) => [i, g.state.legacySlotInfo(i)]).filter(([, inf]) => inf); return L.length ? `<div class="muted" style="font-size:11px;margin-top:4px">📦 Old slots (from an earlier version — world unknown). Loading one asks first and replaces your current ${MODE_NAME[g.state.worldMode]} save; the old slot is kept.</div>${L.map(([i, inf]) => this.slotRow(inf, i, `📦 Old ${i}`, 'legacy')).join('')}` : ''; })()}
        <div class="row"><button class="btn" style="flex:1" data-m="save">💾 Save Now</button><button class="btn" style="flex:1" data-m="export">⬇ Export JSON</button><button class="btn" style="flex:1" data-m="import">⬆ Import JSON</button></div>
        <input type="file" accept=".json,application/json" data-file class="hidden">
        <button class="btn gold" data-m="worldsetup">🌍 New World Setup</button>
        <button class="btn" data-m="credits">Credits</button>
        <div class="muted" style="font-size:11px">World: ${g.state.worldMode === 'creative' ? '✨ Creative Sandbox' : '⚔ Story & Survival'}${g.state.setup ? ` · Seed ${g.state.setup.seed} · ${['Peaceful', 'Standard', 'Perilous', 'Calamity', 'Apocalypse'][g.state.setup.threat ?? 1]} · ${g.state.setup.death === 'chrono' ? 'Chrono Regression' : 'Standard Save'}` : ''}</div>
      </div>`;
    this.pause.classList.remove('hidden');
    this.bindQuality(this.pause);
    this.pause.querySelectorAll('[data-s]').forEach((r) => r.addEventListener('input', () => { s[r.dataset.s] = parseFloat(r.value); g.audio.applyVolumes(); g.state.saveSettings(); }));
    this.pause.querySelectorAll('[data-b]').forEach((b) => b.addEventListener('click', () => {
      const [key, v] = b.dataset.b.split(':');
      s[key] = v === 'true' ? true : v === 'false' ? false : v;
      g.state.saveSettings(); g.applyTouchMode(); this.open();
    }));
    this.pause.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
      g.audio.play('ui');
      switch (b.dataset.m) {
        case 'resume': g.ui.closeAll(); break;
        case 'creator': this.close(); g.ui.openCreator(false); break;
        case 'grimoire': this.close(); g.ui.openGrimoire(); break;
        case 'map': g.ui.openMap(); break;
        case 'tourney': g.ui.openTournament(); break;
        case 'divine': g.ui.openDivine(); break;
        case 'mute': g.audio.toggleMute(); this.open(); break;
        case 'export': g.exportSave(); break;
        case 'import': this.pause.querySelector('[data-file]').click(); break;
        case 'bag': g.ui.openInventory(); break;
        case 'guild': g.ui.openGuild(); break;
        case 'party': g.ui.openParty(); break;
        case 'kingdom': g.ui.openKingdom(); break;
        case 'creative': g.setCreative(!g.state.creative); this.open(); break;
        case 'save': g.save(); bus.emit('toast', { text: '💾 Game saved.' }); break;
        case 'classui': g.ui.openWin(g.expansion.classes.ui, 'class'); break;
        case 'royal': g.ui.openWin(g.expansion.royal.ui, 'rule'); break;
        case 'artifacts': g.ui.openWin(g.expansion.artifacts.ui, 'equip'); break;
        case 'factions': g.ui.openWin(g.expansion.factions.ui, 'tower'); break;
        case 'credits': openCredits(g); break;
        case 'worldsetup': this.pause.classList.add('hidden'); g.ui.worldSetup.open(true); break;
        case 'reset': ask('Start a new reincarnation? Current progress will be erased.', { yes: 'Start over', danger: true }).then((y) => { if (y) g.newGame(g.state.creative ? 'god' : 'new'); }); break;
        default: break;
      }
    }));
    const W = MODE_NAME[g.state.worldMode];
    this.pause.querySelectorAll('[data-slot-save]').forEach((b) => b.addEventListener('click', async () => {
      const i = b.dataset.slotSave;
      if (g.state.slotInfo(+i) && !await ask(`Overwrite ${W} slot ${i}?`, { yes: 'Overwrite', danger: true })) return;
      g.save(); g.state.saveToSlot(+i); bus.emit('toast', { text: `💾 Saved to ${W} slot ${i}` }); this.open();
    }));
    this.pause.querySelectorAll('[data-slot-load]').forEach((b) => b.addEventListener('click', async () => { if (await ask(`Load ${W} slot ${b.dataset.slotLoad}? Unsaved progress will be lost.`, { yes: 'Load' })) { try { g.state.loadSlot(+b.dataset.slotLoad); g.reloadToContinue(); } catch (e) { tell(e.message); } } }));
    this.pause.querySelectorAll('[data-legacy-load]').forEach((b) => b.addEventListener('click', async () => {
      const i = +b.dataset.legacyLoad, inf = g.state.legacySlotInfo(i); if (!inf) return;
      if (!await ask(`Old slot ${i}: ${inf.name} Lv.${inf.level}\n\nThis slot is from an earlier version, so the game can't tell which world it came from.\n\nLoad it into ${W}? Your current ${W} save will be replaced (the old slot is kept).`, { yes: 'Load' })) return;
      try { g.state.loadLegacySlot(i); g.reloadToContinue(); } catch (e) { tell(e.message); }
    }));
    this.pause.querySelectorAll('[data-legacy-del]').forEach((b) => b.addEventListener('click', async () => {
      const i = +b.dataset.legacyDel, inf = g.state.legacySlotInfo(i);
      if (inf && await ask(`Delete old slot ${i} (${inf.name} Lv.${inf.level}) permanently?`, { yes: 'Delete', danger: true })) { g.state.deleteLegacySlot(i); this.open(); }
    }));
    this.pause.querySelector('[data-file]').addEventListener('change', (e) => {
      const f = e.target.files[0]; if (!f) return;
      e.target.value = '';
      f.text().then(async (t) => {
        let r; try { r = g.state.inspectJSON(t); } catch (err) { tell('Import failed: ' + err.message + '\nNo saves were changed.'); return; }
        const who = `${r.name} Lv.${r.level}`;
        if (r.mode && !r.match) { tell(`Import blocked: "${who}" is a ${MODE_NAME[r.mode]} save, but you are in ${W}.\n\nOpen ${MODE_NAME[r.mode]} from the title screen and import it there. No saves were changed.`); return; }
        const q = r.legacy
          ? `"${who}" is from an earlier version, so the game can't tell which world it came from.\n\nImport it into ${W}? Your current ${W} save will be replaced.`
          : `Import "${who}" (${W})? Your current ${W} save will be replaced.`;
        if (!await ask(q, { yes: 'Import' })) return;
        try { g.state.importJSON(t, r.legacy); g.reloadToContinue(); } catch (err) { tell('Import failed: ' + err.message + '\nNo saves were changed.'); }
      });
    });
    this.pause.addEventListener('click', (e) => { if (e.target === this.pause) g.ui.closeAll(); }, { once: true });
  }
  slotRow(inf, i, label, kind) {
    const body = inf ? `${inf.name} Lv.${inf.level}${inf.tier ? ' ✦T' + inf.tier : ''}${inf.kingdom ? ' · ' + inf.kingdom : ''} <span class="muted">${inf.at ? new Date(inf.at).toLocaleString() : ''}</span>` : '<span class="muted">empty</span>';
    const btns = kind === 'slot'
      ? `<button class="btn small" style="flex:0 0 auto;width:auto" data-slot-save="${i}">Save</button>${inf ? `<button class="btn small" style="flex:0 0 auto;width:auto" data-slot-load="${i}">Load</button>` : ''}`
      : `<button class="btn small" style="flex:0 0 auto;width:auto" data-legacy-load="${i}">Load…</button><button class="btn small danger" style="flex:0 0 auto;width:auto" data-legacy-del="${i}">✕</button>`;
    return `<div class="row" style="flex-wrap:nowrap"><span style="flex:1;min-width:0;font-size:12px">${label}: ${body}</span>${btns}</div>`;
  }
  close() { this.pause.classList.add('hidden'); }
  isOpen() { return !this.pause.classList.contains('hidden'); }
}
