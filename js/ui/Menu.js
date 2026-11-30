import { el } from '../core/utils.js';
import { bus } from '../core/EventBus.js';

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
      <div class="title-logo">ISEKAI<br>CHRONICLES</div>
      <div class="title-tag">4 KINGDOMS · 1,500+ SKILLS · RULE YOUR OWN REALM</div>
      ${g.state.hasSave ? '<button class="btn primary" data-t="continue">▶ Continue Adventure</button>' : ''}
      <button class="btn ${g.state.hasSave ? '' : 'primary'}" data-t="new">✦ New Reincarnation</button>
      <button class="btn gold" data-t="god">✨ Start in Isekai God Mode</button>
      <div class="row" style="justify-content:center;margin-top:10px">${this.qualitySeg()}</div>
      <div class="title-foot">Phase 2 · Open World · Kingdoms & Governance · Guild · Companions · Taming & Mounts · Crafting — all visuals & audio procedurally generated.</div>`;
    this.title.classList.remove('hidden');
    this.bindQuality(this.title);
    this.title.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => {
      g.audio.init();
      g.audio.play('ui');
      const t = b.dataset.t;
      if (t !== 'continue' && g.state.hasSave) { g.newGame(t); return; }
      this.title.classList.add('hidden');
      if (t === 'continue') g.startPlay();
      else { g.state.creative = t === 'god'; g.ui.openCreator(true); }
    }));
  }
  qualitySeg() {
    const q = this.game.state.settings.quality;
    return `<div class="seg" data-quality>${['low', 'medium', 'high'].map((k) => `<button class="${q === k ? 'on' : ''}" data-q="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>`;
  }
  bindQuality(root) {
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
        <button class="btn ${g.state.creative ? 'on' : ''}" data-m="creative">✨ Isekai God Mode: ${g.state.creative ? 'ON' : 'OFF'}</button>
        <div class="muted" style="font-size:13px">${k.founded ? `👑 ${k.d.name} · Day ${k.d.day} · 👥 ${k.population} · 💰 Treasury ${Math.round(k.d.treasury)}` : '👑 No kingdom yet — raise the banner at the Sovereign Frontier'}<br>⚔ Kills: ${g.player.progress.kills} · Lv.${g.player.level} · Guild ${g.guild.rankName}-Rank · Skills learned: ${g.player.progress.unlocked.length}</div>
        <div class="h2" style="margin-top:8px">Settings</div>
        <div class="setting"><span>Graphics</span>${this.qualitySeg()}</div>
        <div class="setting"><span>Master Volume</span><div class="row" style="flex-wrap:nowrap"><input type="range" min="0" max="1" step="0.05" value="${s.master ?? 1}" data-s="master"><button class="btn small ${s.muted ? 'danger' : ''}" data-m="mute">${s.muted ? '🔇 Muted' : '🔊'}</button></div></div>
        <div class="setting"><span>Music</span><input type="range" min="0" max="1" step="0.05" value="${s.music}" data-s="music"></div>
        <div class="setting"><span>Sound FX</span><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-s="sfx"></div>
        <div class="setting"><span>Sensitivity</span><input type="range" min="0.3" max="2.5" step="0.1" value="${s.sensitivity}" data-s="sensitivity"></div>
        <div class="setting"><span>Invert Y</span><div class="seg"><button class="${!s.invertY ? 'on' : ''}" data-b="invertY:false">Off</button><button class="${s.invertY ? 'on' : ''}" data-b="invertY:true">On</button></div></div>
        <div class="setting"><span>Show FPS</span><div class="seg"><button class="${!s.showFps ? 'on' : ''}" data-b="showFps:false">Off</button><button class="${s.showFps ? 'on' : ''}" data-b="showFps:true">On</button></div></div>
        <div class="setting"><span>Touch Controls</span><div class="seg">${['auto', 'on', 'off'].map((v) => `<button class="${s.touch === v ? 'on' : ''}" data-b="touch:${v}">${v}</button>`).join('')}</div></div>
        <div class="h2" style="margin-top:8px">Save / Load</div>
        <div class="muted" style="font-size:12px">Autosaves every minute to this browser. Use slots for backups, and Export to keep a file you can import on any device.</div>
        ${[1, 2, 3].map((i) => { const inf = g.state.slotInfo(i); return `<div class="row" style="flex-wrap:nowrap"><span style="flex:1;font-size:12px">Slot ${i}: ${inf ? `${inf.name} Lv.${inf.level}${inf.tier ? ' ✦T' + inf.tier : ''}${inf.kingdom ? ' · ' + inf.kingdom : ''} <span class="muted">${inf.at ? new Date(inf.at).toLocaleString() : ''}</span>` : '<span class="muted">empty</span>'}</span><button class="btn small" data-slot-save="${i}">Save</button>${inf ? `<button class="btn small" data-slot-load="${i}">Load</button>` : ''}</div>`; }).join('')}
        <div class="row"><button class="btn" style="flex:1" data-m="save">💾 Save Now</button><button class="btn" style="flex:1" data-m="export">⬇ Export JSON</button><button class="btn" style="flex:1" data-m="import">⬆ Import JSON</button></div>
        <input type="file" accept=".json,application/json" data-file class="hidden">
        <button class="btn danger" data-m="reset">↺ New Game</button>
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
        case 'reset': if (confirm('Start a new reincarnation? Current progress will be erased.')) { g.newGame(g.state.creative ? 'god' : 'new'); } break;
        default: break;
      }
    }));
    this.pause.querySelectorAll('[data-slot-save]').forEach((b) => b.addEventListener('click', () => { g.save(); g.state.saveToSlot(+b.dataset.slotSave); bus.emit('toast', { text: `💾 Saved to slot ${b.dataset.slotSave}` }); this.open(); }));
    this.pause.querySelectorAll('[data-slot-load]').forEach((b) => b.addEventListener('click', () => { if (confirm(`Load slot ${b.dataset.slotLoad}? Unsaved progress will be lost.`)) { try { g.state.loadSlot(+b.dataset.slotLoad); g.reloadToContinue(); } catch (e) { alert(e.message); } } }));
    this.pause.querySelector('[data-file]').addEventListener('change', (e) => {
      const f = e.target.files[0]; if (!f) return;
      f.text().then((t) => { try { g.state.importJSON(t); g.reloadToContinue(); } catch (err) { alert('Import failed: ' + err.message); } });
    });
    this.pause.addEventListener('click', (e) => { if (e.target === this.pause) g.ui.closeAll(); }, { once: true });
  }
  close() { this.pause.classList.add('hidden'); }
  isOpen() { return !this.pause.classList.contains('hidden'); }
}
