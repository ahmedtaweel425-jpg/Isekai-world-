import { kingdomUnlocked, KINGDOM_REQ } from '../core/Progression.js';
import { el } from '../core/utils.js';
import { bus } from '../core/EventBus.js';
import { REGIONS } from '../world/Regions.js';
import { COMPANIONS } from '../character/Companions.js';
import { DIPLO_STATUS } from '../kingdom/Kingdom.js';

// Base class for tabbed modal windows (Inventory, Guild, Kingdom, Party, Map).
export class Window {
  constructor(game, title, tabs = []) {
    this.game = game; this.title = title; this.tabs = tabs; this.tab = tabs[0]?.[0];
    this.root = el('div', 'overlay hidden');
    this.root.innerHTML = `<div class="win panel"><div class="win-head"><div class="h1"></div><div class="win-extra" style="flex:1"></div><button class="btn" data-x>✕</button></div><div class="win-tabs"></div><div class="win-body"></div></div>`;
    document.getElementById('ui-root').appendChild(this.root);
    this.body = this.root.querySelector('.win-body');
    this.extra = this.root.querySelector('.win-extra');
    this.root.querySelector('[data-x]').addEventListener('click', () => game.ui.closeAll());
    this.root.addEventListener('mousedown', (e) => { if (e.target === this.root) game.ui.closeAll(); });
    this.unsub = [];
  }
  isOpen() { return !this.root.classList.contains('hidden'); }
  open(tab) {
    if (tab) this.tab = tab;
    this.root.classList.remove('hidden');
    this.render();
  }
  close() { this.root.classList.add('hidden'); }
  renderTabs() {
    const T = this.root.querySelector('.win-tabs');
    T.innerHTML = this.tabs.map(([k, n]) => `<div class="win-tab ${k === this.tab ? 'on' : ''}" data-t="${k}">${n}</div>`).join('');
    T.querySelectorAll('[data-t]').forEach((t) => t.addEventListener('click', () => { this.tab = t.dataset.t; this.game.audio.play('ui'); this.render(); }));
  }
  render() {
    this.root.querySelector('.h1').textContent = this.title;
    this.renderTabs();
    const scroll = this.body.scrollTop;
    this.body.innerHTML = '';
    this.renderBody(this.body);
    this.body.scrollTop = scroll;
  }
  renderBody() {}
  refreshIfOpen() { if (this.isOpen()) this.render(); }
  on(sel, ev, fn, root = this.body) { root.querySelectorAll(sel).forEach((n) => n.addEventListener(ev, (e) => fn(n, e))); }
}

// NPC dialogue box + kingdom founding prompt.
export class Dialog {
  constructor(game) {
    this.game = game;
    this.root = el('div', 'dialog panel hidden');
    document.getElementById('ui-root').appendChild(this.root);
  }
  isOpen() { return !this.root.classList.contains('hidden'); }
  close() { this.root.classList.add('hidden'); }
  show(who, text, options) {
    const g = this.game;
    g.ui.pauseMode('paused');
    g.ui.hud.setVisible(true);
    this.root.innerHTML = `<div class="row"><div class="portrait">${who.icon || '💬'}</div><div style="flex:1"><div class="who">${who.name}</div><div class="muted" style="font-size:12px">${who.sub || ''}</div></div></div><div class="txt">${text}</div><div class="opts"></div>`;
    const o = this.root.querySelector('.opts');
    for (const op of [...options, { label: 'Farewell', fn: () => g.ui.closeAll() }]) {
      const b = el('button', 'btn ' + (op.cls || ''), op.label);
      if (op.disabled) b.disabled = true;
      b.addEventListener('click', () => { g.audio.play('ui'); op.fn(); });
      o.appendChild(b);
    }
    this.root.classList.remove('hidden');
  }
  npc(n) {
    const g = this.game, ui = g.ui;
    switch (n.role) {
      case 'merchant': return this.show({ name: n.name, sub: 'Merchant', icon: '💰' }, 'Welcome, welcome! Finest goods this side of the realm. Gold talks, friend.', [{ label: '🛒 Trade', cls: 'primary', fn: () => ui.openInventory('shop', { shop: n.opts.shop || 'village' }) }]);
      case 'blacksmith': return this.show({ name: n.name, sub: 'Blacksmith', icon: '⚒' }, 'Bring me ore and I\'ll forge you a blade fit for a hero. Push a weapon to +10 and I can even make it EVOLVE.', [{ label: '⚒ Forge & Refine', cls: 'primary', fn: () => ui.openInventory('forge', { station: 'forge' }) }]);
      case 'alchemist': return this.show({ name: n.name, sub: 'Alchemist', icon: '⚗' }, 'Herbs in, miracles out! Potions, elixirs, taming charms… even Phoenix Feathers if you\'re brave.', [{ label: '⚗ Brew Potions', cls: 'primary', fn: () => ui.openInventory('alchemy', { station: 'alchemy' }) }]);
      case 'guild':
        if (!g.guild.registered) return this.show({ name: n.name, sub: 'Adventurer\'s Guild — Reception', icon: '🪪' }, `Welcome to the Adventurer's Guild! Hmm, a new face… You're not registered yet, are you?<br><br>Registration is free. You'll start at <b>F-Rank</b> — the bottom — and climb by completing quests. Shall I make your Adventurer Card, ${g.player.name}?`, [{ label: '📝 Register as Adventurer', cls: 'primary', fn: () => { g.guild.register(); this.npc(n); } }]);
        return this.show({ name: n.name, sub: 'Adventurer\'s Guild HQ', icon: '📜' }, `Welcome back, ${g.guild.rankName}-Rank ${g.player.name}! The Quest Board is updated every few minutes.`, [{ label: '📜 Quest Board', cls: 'primary', fn: () => ui.openGuild('board') }, { label: '🏅 Rank & Rivals', fn: () => ui.openGuild('rank') }]);
      case 'companion': {
        const k = n.companionKey, C = COMPANIONS[k], P = g.party;
        const ok = P.canRecruit(k);
        return this.show({ name: C.name, sub: `${C.title} · ${C.cls}`, icon: '✦' }, `${C.story}<br><br><span class="muted">${P.reqText(k)}</span>`, [{ label: ok ? '🤝 Recruit' : '🔒 Requirements not met', cls: ok ? 'primary' : '', disabled: !ok, fn: () => { P.recruit(k); ui.closeAll(); } }]);
      }
      case 'ruler': {
        const key = n.opts.region, R = REGIONS[key], K = g.kingdom;
        const rel = Math.round(K.d.relations[key] ?? 0), st = K.d.status[key];
        let text = key === 'netheris'
          ? 'Kneel, otherworlder… or burn. My legions march beneath the Blood Moon. Every kingdom will fall into my shadow.'
          : `Greetings, ${g.player.name}. ${R.desc}`;
        if (key === 'aurelia' && !K.founded) text += kingdomUnlocked(g)
          ? '<br><br>The south-western Frontier is unclaimed. Raise the Sovereign Banner there to found your own kingdom — Aurelia will recognise you.'
          : `<br><br><span class="muted">An otherworlder with no name to their credit? Prove yourself first — reach <b>Lv ${KINGDOM_REQ.level}</b> and <b>Guild D-Rank</b>, and perhaps the crown will grant you land of your own.</span>`;
        if (K.founded) text += `<br><br><b>Relations:</b> ${rel} · <b>Status:</b> ${DIPLO_STATUS[st]}`;
        const opts = [];
        if (K.founded) opts.push({ label: '🤝 Diplomacy', cls: 'primary', fn: () => ui.openKingdom('diplomacy') });
        if (key === 'aurelia') opts.push({ label: '🏟 Colosseum Gauntlet', fn: () => { ui.closeAll(); g.arena.start(); } });
        return this.show({ name: n.name, sub: `Ruler of ${R.name}`, icon: '👑' }, text, opts);
      }
      default:
        return this.show({ name: n.name, sub: 'Citizen', icon: '🙂' }, n.line, []);
    }
  }
  found() {
    const g = this.game;
    if (!kingdomUnlocked(g)) {
      return this.show({ name: 'Sovereign Banner', sub: 'Unclaimed Frontier', icon: '🔒' },
        `These lands await a ruler — but no one will follow a nameless wanderer.<br><br>To found a kingdom you need: <b>Lv ${KINGDOM_REQ.level}</b> (you are Lv ${g.player.level}) and <b>Guild D-Rank</b> (you are ${g.guild.registered ? g.guild.rankName + '-Rank' : 'not registered'}).`, []);
    }
    this.show({ name: 'Sovereign Banner', sub: 'Unclaimed Frontier', icon: '🚩' },
      `These fertile lands await a ruler. Founding a kingdom costs <b>1000 gold</b>${g.state.creative ? ' (free in God Mode)' : ''}. You will gain a Castle Keep, Throne Hall, houses and a farm, and can govern taxes, edicts, ministers, diplomacy and armies.<br><br><input type="text" maxlength="28" value="Kingdom of ${g.player.name}" style="width:100%">`,
      [{ label: '👑 Found Kingdom', cls: 'gold', fn: () => { const nm = this.root.querySelector('input').value; if (g.kingdom.found(nm)) g.ui.closeAll(); } }]);
  }
}
void bus;
