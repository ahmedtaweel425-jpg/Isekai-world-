import { Window } from '../ui/Window.js';
import { REGIONS, KINGDOM_KEYS } from '../world/Regions.js';
import { DIPLO_STATUS } from './Kingdom.js';
import { kingdomUnlocked, KINGDOM_REQ } from '../core/Progression.js';
import { randomGear } from '../economy/Items.js';
import { bus } from '../core/EventBus.js';

// ================================================================================================
// Royal Governance: rule styles, Royal Trials, espionage & assassination, vassal states,
// political marriage, and declaring Legion Siege Battles.
// ================================================================================================
DIPLO_STATUS.vassal = 'Vassal State';
export const RULE_STYLES = {
  military: { icon: '⚔', name: 'Military Empire', desc: 'Legions fight 30% harder, sieges are repelled more easily. Morale slowly drains under martial law.' },
  magitech: { icon: '⚙', name: 'Magitech Trade Kingdom', desc: '+35% treasury income from trade guilds and mana engines. Legions are slightly weaker (−10%).' },
  shadow: { icon: '🎭', name: 'Shadow Rule (puppet ruler)', desc: 'A puppet sits on your throne while you rule from the shadows: +25% espionage success, assassinations cost half, no unrest.' },
};
const HEIRS = { aurelia: 'Princess Celestine of Aurelia', sylvanor: 'Prince Aerion of Sylvanor', valkorath: 'Princess Brynja of Valkorath', netheris: 'Prince Malachar of Netheris' };
const TRIALS = [
  { key: 'arms', icon: '⚔', name: 'Trial of Arms', desc: 'Slay 40 monsters within 8 minutes.', n: 40, time: 480 },
  { key: 'wealth', icon: '💰', name: 'Trial of Wealth', desc: 'Fill the royal treasury to 10,000 gold.' },
  { key: 'legion', icon: '🛡', name: 'Trial of the Legion', desc: 'Win a Legion Siege Battle.' },
  { key: 'mana', icon: '💠', name: 'Trial of the Arcane', desc: 'Forge a Silver Mana Core or better.' },
];

export class Royal {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    exp.d.royal = exp.d.royal || { style: null, trials: {}, prestige: 0, intel: {}, sabotage: {}, vassals: {}, spouse: null, styleT: 0 };
    this.d = exp.d.royal;
    this.trial = null; this.tick = 60;
    this.ui = new RoyalUI(game, this); game.ui.windows.push(this.ui);
    bus.on('kill', () => { if (this.trial?.key === 'arms') { this.trial.n++; if (this.trial.n >= 40) this.completeTrial('arms'); } });
  }
  get K() { return this.game.kingdom; }
  legionMul() { return (this.d.style === 'military' ? 1.3 : this.d.style === 'magitech' ? 0.9 : 1) * (1 + this.d.prestige * 0.05); }
  setStyle(k) {
    const K = this.K, g = this.game;
    if (this.d.style === k) return;
    if (this.d.style && K.d.treasury < 500 && !g.state.creative) { bus.emit('toast', { text: 'Reforming the realm costs 500 treasury.' }); return; }
    if (this.d.style && !g.state.creative) { K.d.treasury -= 500; K.d.morale = Math.max(0, K.d.morale - 10); }
    this.d.style = k;
    g.expansion?.banner(`${RULE_STYLES[k].icon} ${RULE_STYLES[k].name.toUpperCase()}`, `${K.d.name} ADOPTS A NEW RULE`, '#ffd36a');
  }
  // --- Royal Trials
  startTrial(key) {
    if (this.d.trials[key]) return;
    if (key === 'arms') { this.trial = { key, n: 0, t: 480 }; bus.emit('toast', { text: '⚔ Trial of Arms begins! Slay 40 monsters within 8 minutes.', cls: 'levelup' }); this.game.ui.closeAll(); return; }
    const ok = key === 'wealth' ? this.K.d.treasury >= 10000 : key === 'mana' ? (this.exp.classes?.d.core || 0) >= 2 : key === 'legion' ? this.d.legionWins > 0 : false;
    if (ok) this.completeTrial(key); else bus.emit('toast', { text: `🔒 ${TRIALS.find((t) => t.key === key).desc}` });
  }
  completeTrial(key) {
    const g = this.game, T = TRIALS.find((t) => t.key === key);
    if (this.d.trials[key]) return;
    this.d.trials[key] = true; this.d.prestige++; this.trial = null;
    g.inventory.addGear(randomGear(Math.min(4, 2 + this.d.prestige)), true);
    g.expansion?.banner(`👑 ${T.name.toUpperCase()} PASSED`, `ROYAL PRESTIGE ${this.d.prestige} · +5% LEGION STRENGTH · RARE REGALIA AWARDED`, '#ffd36a');
  }
  // --- Espionage
  spyChance(k) { return Math.min(0.92, 0.5 + (this.d.style === 'shadow' ? 0.25 : 0) + (this.d.intel[k] || 0) * 0.06); }
  spy(k, action) {
    const g = this.game, K = this.K, R = REGIONS[k];
    const cost = { plant: 300, steal: 400, sabotage: 600, assassinate: this.d.style === 'shadow' ? 750 : 1500 }[action];
    if (action === 'assassinate' && (this.d.intel[k] || 0) < 2) { bus.emit('toast', { text: 'You need at least 2 spy networks there first.' }); return; }
    if (K.d.treasury < cost && !g.state.creative) { bus.emit('toast', { text: `Not enough treasury (${cost}).` }); return; }
    if (!g.state.creative) K.d.treasury -= cost;
    const ok = action === 'plant' ? Math.random() < 0.85 : Math.random() < this.spyChance(k);
    if (!ok) { K.d.relations[k] = Math.max(-100, (K.d.relations[k] || 0) - 15); bus.emit('toast', { text: `🕵 Your agents were caught in ${R.short}! Relations −15.`, color: '#ff6070' }); return; }
    if (action === 'plant') { this.d.intel[k] = Math.min(5, (this.d.intel[k] || 0) + 1); bus.emit('toast', { text: `🕵 Spy network in ${R.short}: level ${this.d.intel[k]}.` }); }
    if (action === 'steal') { const s = 500 + Math.floor(Math.random() * 1200); K.d.treasury += s; bus.emit('toast', { text: `💰 Your agents embezzled ${s} gold from ${R.short}'s treasury.` }); }
    if (action === 'sabotage') { this.d.sabotage[k] = Math.min(0.5, (this.d.sabotage[k] || 0) + 0.15); bus.emit('toast', { text: `🔥 Armouries in ${R.short} burn — their legions are ${Math.round(this.d.sabotage[k] * 100)}% weaker.` }); }
    if (action === 'assassinate') { this.d.sabotage[k] = Math.min(0.6, (this.d.sabotage[k] || 0) + 0.3); bus.emit('toast', { text: `🗡 A ${R.short} warlord was assassinated in the night. Their army is in disarray.`, cls: 'levelup' }); }
  }
  // --- Vassals & marriage
  canVassal(k) { return this.d.conquered?.[k] || (this.K.d.relations[k] || 0) >= 85; }
  makeVassal(k) {
    const K = this.K; if (!this.canVassal(k)) return;
    this.d.vassals[k] = true; K.d.status[k] = 'vassal'; K.d.relations[k] = Math.max(40, K.d.relations[k] || 0);
    this.game.expansion?.banner(`🏳 ${REGIONS[k].name.toUpperCase()} BENDS THE KNEE`, `VASSAL STATE OF ${K.d.name.toUpperCase()} · TRIBUTE EVERY MINUTE`, '#ffd36a');
  }
  marry(k) {
    const K = this.K;
    if (this.d.spouse) return;
    if ((K.d.relations[k] || 0) < 60 && K.d.status[k] !== 'alliance') { bus.emit('toast', { text: 'The court refuses: relations must be 60+ or an alliance.' }); return; }
    this.d.wed = { k, at: Date.now(), was: this.bondOf(k) };   // so Chrono Regression can take the wedding back
    this.d.spouse = k; K.d.status[k] = 'alliance'; K.d.relations[k] = 100;
    this.game.expansion?.banner('💍 ROYAL WEDDING', `${this.game.player.name.toUpperCase()} WEDS ${HEIRS[k].toUpperCase()} · ETERNAL ALLIANCE`, '#ff9ad0');
    this.game.audio?.play('levelup');
  }
  // --- Chrono Regression: the marriage belongs to the timeline, like the heroines' hearts
  bondOf(k) { const K = this.K.d; return { status: K.status[k] || 'neutral', relations: K.relations[k] || 0, vassal: !!this.d.vassals[k] }; }
  snapshot() { const all = {}; for (const k of Object.keys(HEIRS)) all[k] = this.bondOf(k); return { spouse: this.d.spouse || null, wed: this.d.wed || null, all }; }
  rewind(A) {   // A = the timeline anchor returned to
    const now = this.d.spouse, S = A.royal, K = this.K.d;
    const put = (k, b) => {
      K.relations[k] = b.relations;
      if (this.d.conquered?.[k]) return;   // a kingdom taken by force of arms stays taken (strength crosses over)
      K.status[k] = b.status; if (!b.vassal) delete this.d.vassals[k];
    };
    if (S) {   // anchors made since this update remember who you were married to
      if (S.spouse === now) return;
      if (now) put(now, S.all[now]);
      if (S.spouse) put(S.spouse, S.all[S.spouse]);
      this.d.spouse = S.spouse; this.d.wed = S.wed;
    } else if (now) {   // older anchors: undo a wedding held after them (undated weddings are taken as later)
      if (this.d.wed && this.d.wed.at <= A.at) return;
      put(now, this.d.wed?.was || { status: 'treaty', relations: 60, vassal: false });
      this.d.spouse = null; this.d.wed = null;
    } else return;
    if (now) bus.emit('toast', { text: `💍 In this timeline you never married ${HEIRS[now]}.`, color: '#9adfff' });
    this.game.ui.kingdom?.refreshIfOpen?.(); this.ui?.refreshIfOpen();
  }
  war(k) {
    const g = this.game, K = this.K;
    if (g.expansion.legion.active) return;
    if (K.d.treasury < 1000 && !g.state.creative) { bus.emit('toast', { text: 'Raising a legion costs 1,000 treasury.' }); return; }
    if (!g.state.creative) K.d.treasury -= 1000;
    K.d.status[k] = 'war';
    g.expansion.legion.start({
      title: `${K.d.name} vs ${REGIONS[k].name}`, generalName: `${REGIONS[k].short} Legion General`,
      allyMul: this.legionMul(), enemyMul: Math.max(0.4, 1 - (this.d.sabotage[k] || 0)),
      onEnd: (win) => { if (win) { this.d.legionWins = (this.d.legionWins || 0) + 1; (this.d.conquered ||= {})[k] = true; K.d.treasury += 1500; this.d.sabotage[k] = 0; bus.emit('toast', { text: `👑 ${REGIONS[k].short} may now be made your vassal (Royal Governance → Vassals).`, cls: 'levelup' }); } },
    });
  }
  update(dt) {
    const K = this.K; if (!K?.founded) return;
    if (this.trial) { this.trial.t -= dt; if (this.trial.t <= 0) { this.trial = null; bus.emit('toast', { text: '⌛ The Trial of Arms has ended in failure.' }); } }
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = 60;
      if (this.d.style === 'magitech') K.d.treasury += Math.round((K.income || 50) * 0.35);
      if (this.d.style === 'military') K.d.morale = Math.max(20, K.d.morale - 1);
      if (this.d.style === 'shadow') K.d.morale = Math.min(100, K.d.morale + 0.5);
      const v = Object.keys(this.d.vassals).length; if (v) K.d.treasury += v * 200;
    }
  }
}

export class RoyalUI extends Window {
  constructor(game, R) { super(game, '👑 Royal Governance', [['rule', '🏛 Rule'], ['trials', '⚖ Royal Trials'], ['spy', '🕵 Espionage'], ['vassal', '🏳 Vassals & Marriage'], ['war', '⚔ Legion War']]); this.R = R; }
  renderBody(B) {
    const g = this.game, R = this.R, K = g.kingdom;
    if (!K.founded) {
      this.extra.innerHTML = '';
      B.innerHTML = `<div class="card"><div class="t">👑 No throne yet</div><div class="s">${kingdomUnlocked(g) ? 'Raise the Sovereign Banner at the Frontier to found your kingdom, then rule it from here.' : `Reach Lv ${KINGDOM_REQ.level} and Guild D-Rank, then found a kingdom at the Frontier.`}</div>
        <div class="s">You can still fight a <b>Legion Siege Battle</b> as a mercenary commander:</div><button class="btn primary" data-merc>⚔ Join a skirmish (free)</button></div>`;
      this.on('[data-merc]', 'click', () => { g.ui.closeAll(); g.expansion.legion.start({ title: 'Mercenary skirmish', allyMul: 1, enemyMul: 0.85 }); });
      return;
    }
    this.extra.innerHTML = `<b style="color:#ffd36a">${K.d.name}</b> <span class="muted">· ${R.d.style ? RULE_STYLES[R.d.style].name : 'No rule style'} · Prestige ${R.d.prestige} · Treasury 💰${Math.round(K.d.treasury)}</span>`;
    const ks = KINGDOM_KEYS;
    if (this.tab === 'rule') {
      B.innerHTML = `<div class="cards">${Object.entries(RULE_STYLES).map(([k, S]) => `<div class="card ${R.d.style === k ? '' : 'dim'}"><div class="t">${S.icon} ${S.name}${R.d.style === k ? ' ✔' : ''}</div><div class="s">${S.desc}</div>${R.d.style === k ? '' : `<button class="btn small primary" data-style="${k}">Adopt${R.d.style ? ' (500 treasury, −10 morale)' : ''}</button>`}</div>`).join('')}</div>`;
      this.on('[data-style]', 'click', (n) => { R.setStyle(n.dataset.style); this.render(); });
    } else if (this.tab === 'trials') {
      B.innerHTML = `<div class="cards">${TRIALS.map((T) => `<div class="card ${R.d.trials[T.key] ? 'dim' : ''}"><div class="t">${T.icon} ${T.name}${R.d.trials[T.key] ? ' ✔' : ''}</div><div class="s">${T.desc}</div>${R.trial?.key === T.key ? `<div class="s">In progress: ${R.trial.n}/40 · ${Math.ceil(R.trial.t)}s left</div>` : R.d.trials[T.key] ? '' : `<button class="btn small gold" data-trial="${T.key}">Undertake</button>`}</div>`).join('')}</div>
        <div class="muted" style="font-size:12px">Each passed trial: +1 Royal Prestige (+5% legion strength) and rare regalia.</div>`;
      this.on('[data-trial]', 'click', (n) => { R.startTrial(n.dataset.trial); this.render(); });
    } else if (this.tab === 'spy') {
      B.innerHTML = `<div class="cards">${ks.map((k) => `<div class="card"><div class="t">${REGIONS[k].name}</div><div class="s">Spy networks: ${R.d.intel[k] || 0}/5 · Success chance ${Math.round(R.spyChance(k) * 100)}% · Army weakened ${Math.round((R.d.sabotage[k] || 0) * 100)}%</div>
        <div class="row"><button class="btn small" data-spy="${k}:plant">🕵 Plant spies (300)</button><button class="btn small" data-spy="${k}:steal">💰 Steal (400)</button><button class="btn small" data-spy="${k}:sabotage">🔥 Sabotage (600)</button><button class="btn small danger" data-spy="${k}:assassinate">🗡 Assassinate (${R.d.style === 'shadow' ? 750 : 1500})</button></div></div>`).join('')}</div>`;
      this.on('[data-spy]', 'click', (n) => { const [k, a] = n.dataset.spy.split(':'); R.spy(k, a); this.render(); });
    } else if (this.tab === 'vassal') {
      B.innerHTML = `<div class="cards">${ks.map((k) => `<div class="card"><div class="t">${REGIONS[k].name}</div><div class="s">Status: ${DIPLO_STATUS[K.d.status[k]] || 'Neutral'} · Relations ${Math.round(K.d.relations[k] || 0)}</div>
        <div class="row">${R.d.vassals[k] ? '<span class="chip">🏳 Your vassal (+200 tribute/min)</span>' : `<button class="btn small" data-vassal="${k}" ${R.canVassal(k) ? '' : 'disabled'}>🏳 Demand fealty</button>`}
        ${R.d.spouse === k ? `<span class="chip">💍 Married to ${HEIRS[k]}</span>` : R.d.spouse ? '' : `<button class="btn small pink" data-marry="${k}">💍 Propose to ${HEIRS[k]}</button>`}</div>
        <div class="s muted">Fealty: win a legion war against them, or reach 85 relations.</div></div>`).join('')}</div>`;
      this.on('[data-vassal]', 'click', (n) => { R.makeVassal(n.dataset.vassal); this.render(); });
      this.on('[data-marry]', 'click', (n) => { R.marry(n.dataset.marry); this.render(); });
    } else {
      B.innerHTML = `<div class="cards">${ks.map((k) => `<div class="card"><div class="t">⚔ March on ${REGIONS[k].name}</div><div class="s">Your legion strength ×${R.legionMul().toFixed(2)} · Enemy weakened ${Math.round((R.d.sabotage[k] || 0) * 100)}%</div><button class="btn small danger" data-war="${k}" ${R.d.vassals[k] || R.d.spouse === k ? 'disabled' : ''}>Declare war & raise the legion (1,000)</button></div>`).join('')}</div>
        <div class="muted" style="font-size:12px">Battles are fought where you stand: armoured knights, artillery mages and dragon riders. Give orders from the battle bar.</div>`;
      this.on('[data-war]', 'click', (n) => R.war(n.dataset.war));
    }
  }
}
