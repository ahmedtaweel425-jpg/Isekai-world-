import { bus } from '../core/EventBus.js';
import { HEROINES, HEROINE_KEYS, CORE8 } from '../story/HeroineData.js';
import { WORLD_BOSSES } from '../world/Bosses.js';

// ================================================================================================
// Polish Patch 7.5 · The 28-chapter Main Story.
// Chapters 1–16 are the Core Saga (your origin, the Guild, the Academy-or-freedom choice, the
// heroines, early dungeons). Chapters 17–28 branch into one of six routes decided by your choices:
// Demon Throne · Dragon Sovereign & Four Gods · Shadow Eminence · Academy Headmaster ·
// Unbound Wanderer · Yandere Betrayal Tragedy. Routes you have not lived yet appear as sealed
// "Chapter ??" entries that only Chrono Regression can open. All existing endings stay reachable.
// Chapter state lives in fate.flags (rewinds with regression); routes ever seen live in fate.meta.
// ================================================================================================
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const ROUTES = {
  demon: { name: 'Demon Throne Route', icon: '😈', color: '#c060ff', hint: 'Ally with the Demon King, win Lilith\'s heart, or take his throne.' },
  dragon: { name: 'Dragon Sovereign & Four Gods Route', icon: '🐉', color: '#9ae8ff', hint: 'Stand with Astrea and the Dragon Lord against the Pantheon.' },
  shadow: { name: 'Shadow Eminence Route', icon: '🌑', color: '#9a7aff', hint: 'Enroll at the Academy while hiding your true power.' },
  headmaster: { name: 'Royal Academy Headmaster Route', icon: '🎓', color: '#7ab8ff', hint: 'Enroll at the Academy as an honest student.' },
  unbound: { name: 'Unbound Wanderer Route', icon: '🧭', color: '#7affc8', hint: 'Refuse the Academy and walk your own road.' },
  yandere: { name: 'Yandere Betrayal Tragedy Route', icon: '💔', color: '#ff4060', hint: 'Let a heroine\'s heart break — or let the Academy fall.' },
};
const ORIGIN_CH1 = { royal: 'Summoned to the Throne Room', noble: 'The Heir Who Remembered', wilderness: 'Fallen from the Rift', demon: 'Exile at the Dark Altar', celestia: 'Chosen by the Goddess' };

export class StoryChapters {
  constructor(game, exp) {
    this.game = game; this.exp = exp; this.T = exp.tome; this.t = 0;
    this.build();
    this.hookTome();
    this.hookFates();
  }
  get F() { return this.exp.fates; }
  get fl() { const f = this.F.d.flags; f.ch = f.ch || {}; return f; }
  get A() { return this.exp.academy?.A || {}; }

  // ---------------------------------------------------------------------------------------------
  build() {
    const g = this.game, X = this.exp, pl = g.player, st = g.state, U = X.unlocks;
    const H = (k) => this.F.d.h[k], b = (v) => [v ? 1 : 0, 1], lv = (v) => () => [pl.level, v];
    const dc = () => Object.keys(st.dungeons?.cleared || {}).length, wb = () => WORLD_BOSSES.filter((w) => g.bosses?.d.slain[w.id]).length;
    const met = () => HEROINE_KEYS.filter((k) => H(k).met && k !== 'celestia').length, rec = () => CORE8.filter((k) => H(k).rec).length;
    const turned = () => HEROINE_KEYS.filter((k) => H(k).boss).length, A = () => this.A, R = () => this.F.d.route;
    const C = (n, title, desc, prog, lvl = 1, route = null) => ({ id: route ? `CH${n}-${route}` : `CH${String(n).padStart(2, '0')}`, n, title, desc, prog, lv: lvl, route, tab: 'chapter' });
    this.core = [
      C(1, ORIGIN_CH1[X.setup.origin] || 'Awakening in Aurelia', 'Your Isekai Origin opening: wake in your new world and hear why you were summoned.', () => b(X.d.introDone || !X.setup.origin)),
      C(2, 'First Blood', 'Defeat monsters outside the walls and reach Lv 3.', lv(3), 2),
      C(3, 'The Adventurer\'s Card', 'Register at the Adventurer\'s Guild (📜 on the minimap).', () => b(g.guild?.registered), 3),
      C(4, 'Papers, Please', 'Earn permanent entry at a city gate with your badge, crest or pass.', () => b(Object.keys(X.rules?.d.access || {}).length), 3),
      C(5, 'Circles of Light', 'Discover a second Teleport Circle.', () => [st.travel?.discovered?.length || 0, 2], 4),
      C(6, 'The Summoning Goddess', 'Visit Celestia at the Interdimensional Shrine in Aurelia.', () => b(H('celestia').met), 4),
      C(7, A().choice === 'rejected' ? 'The Road of Freedom' : A().choice === 'enrolled' ? 'Enrollment Day' : 'The Herald\'s Invitation', 'Answer the Royal Herald in the Royal District: enroll at the Royal Grand Academy, or refuse and roam free.', () => b(A().choice), 5),
      C(8, 'A Companion of Fate', 'Recruit your first heroine.', () => [rec(), 1], 6),
      C(9, 'Into the Labyrinth', 'Clear your first dungeon.', () => [dc(), 1], 6),
      C(10, 'Guild D-Rank', 'Rise to Guild D-Rank through the Quest Board.', () => [g.guild?.registered ? g.guild.rank : 0, 2], 10),
      C(11, 'Gathering Hearts', 'Meet four of the eight heroines.', () => [met(), 4], 10),
      C(12, A().choice === 'enrolled' ? 'Duels Beneath the Bell Tower' : 'The Wandering Hero', A().choice === 'enrolled' ? 'Climb to Academy rank #60 through rank duels.' : 'Reach Lv 15 on the open road.', () => (A().choice === 'enrolled' ? [121 - (A().rank || 120), 61] : [pl.level, 15]), 15),
      C(13, 'Eight Destinies', 'Meet all eight heroines.', () => [met(), 8], 20),
      C(14, 'Deep Delver', 'Clear five different dungeons.', () => [dc(), 5], 22),
      C(15, 'Calamity Slayer', 'Defeat a World Boss.', () => [wb(), 1], 30),
      C(16, 'The Crossroads', 'Reach Lv 30. Your choices so far decide which route your story takes next.', lv(30), 30),
    ];
    const r = (route, list) => list.map(([title, desc, prog, l], i) => C(17 + i, title, desc, prog, l, route));
    const pers = (k) => () => b(H(k).persona), stage = (k, s) => () => [H(k).stage, s];
    const ends = () => [this.F.meta.endings.filter((e) => e.loop === this.F.meta.loop).length, 1];
    this.routes = {
      demon: r('demon', [['Whispers from Netheris', 'Meet Lilith, the Demon King\'s daughter.', () => b(H('lilith').met), 30], ['The Demon Princess\'s Toy', 'Lilith chapter 1.', stage('lilith', 1), 32], ['Daddy\'s Shadow', 'Lilith chapter 2.', stage('lilith', 2), 35], ['A Demon in the Party', 'Recruit Lilith.', () => b(H('lilith').rec), 36],
        ['Ascent to Lv 100', 'Grow strong enough to walk Netheris unafraid.', lv(100), 100], ['Holy Knight, Demon Princess', 'Lilith chapter 3.', stage('lilith', 3), 60], ['Reconciliation', 'Make Valeria and Lilith accept each other (familiarity 60).', () => [Math.floor(this.F.fam('valeria', 'lilith')), 60], 60], ['The Shy Abyss', 'Unlock Lilith\'s Secret Persona.', pers('lilith'), 80],
        ['Lv 300: Shadow of the Throne', 'Reach Lv 300.', lv(300), 300], ['The Seal of Lv 820', 'Reach Lv 410 to face the Demon King.', lv(410), 410], ['The Demon King\'s Judgment', 'Ally, slay or usurp Vaelthrax.', () => b(R().demon), 410], ['Throne of Night', 'Write your ending.', ends, 410]]),
      dragon: r('dragon', [['The Dragon\'s Daughter', 'Meet Astrea on the Dragon Archipelago.', () => b(H('astrea').met), 35], ['Silence on the Spire', 'Astrea chapter 1.', stage('astrea', 1), 36], ['Storm Roost', 'Clear the Storm Roost Spire.', () => b(this.game.state.dungeons?.cleared?.d_dr_storm), 60], ['Scale of Trust', 'Recruit Astrea.', () => b(H('astrea').rec), 40],
        ['The Four Gods\' Shadow', 'Astrea chapter 3.', stage('astrea', 3), 60], ['The Mana Seal Theory', 'Morgana chapter 3: learn how to contain a god-war.', stage('morgana', 3), 60], ['Relics for the End', 'Own 3 artifacts.', () => [X.artifacts?.d.owned.length || 0, 3], 60], ['Lv 200: Sky-Piercer', 'Reach Lv 200.', lv(200), 200],
        ['The Seal of Lv 960', 'Reach Lv 480.', lv(480), 480], ['Pact of Wings', 'Decide the Dragon Lord\'s fate.', () => b(R().dragon), 480], ['The Pantheon Falls', 'Survive the Four Gods.', () => b(R().gods), 500], ['Sovereign of the Sky', 'Write your ending.', ends, 500]]),
      shadow: r('shadow', [['An Average Student', 'Enroll while hiding your power.', () => b(A().choice === 'enrolled' && A().fake), 15], ['Losing on Purpose', 'Fight three rank duels without blowing your cover.', () => [A().duels || 0, 3], 16], ['The First Night Operation', 'Complete a Shadow Guild op.', () => [A().ops || 0, 1], 18], ['The Girl with the Ledger', 'Iris chapter 2.', stage('iris', 2), 20],
        ['Two Shadows', 'Complete two Shadow Guild ops.', () => [A().ops || 0, 2], 25], ['Delving Unseen', 'Clear five dungeons.', () => [dc(), 5], 25], ['Champion in a Mask', 'Win the Inter-Kingdom Tournament.', () => b(A().champion), 30], ['I Am the Shadow', 'Complete three Shadow Guild ops.', () => [A().ops || 0, 3], 35],
        ['Beneath the Academy', 'Open the Forbidden Sub-Vault.', () => [A().vault || 0, 2], 100], ['The Masked Savior', 'Break the Academy siege.', () => b(A().siege === 'rescued'), 40], ['Lv 100 in Secret', 'Reach Lv 100 without being exposed.', () => (A().exposed ? [0, 1] : [pl.level, 100]), 100], ['Eminence in Shadow', 'Write your ending.', ends, 100]]),
      headmaster: r('headmaster', [['Honor Student', 'Enroll at the Royal Grand Academy.', () => b(A().choice === 'enrolled'), 15], ['Top Sixty', 'Reach rank #60.', () => [121 - (A().rank || 120), 61], 16], ['Top Twenty', 'Reach rank #20.', () => [121 - (A().rank || 120), 101], 25], ['The President\'s Cage', 'Seraphina chapter 2.', stage('seraphina', 2), 25],
        ['Champion of Five Kingdoms', 'Win the Inter-Kingdom Tournament.', () => b(A().champion), 30], ['Three Clues', 'Find three clues to the Sub-Vault.', () => [A().clues || 0, 3], 30], ['The Forbidden Sub-Vault', 'Break both seals.', () => [A().vault || 0, 2], 100], ['The Midnight Ball', 'Attend all six Academy events.', () => [A().ev || 0, 6], 35],
        ['The Siege Is Broken', 'Rescue the Academy from the Red Gate.', () => b(A().siege === 'rescued'), 40], ['The World Saved', 'Save the world: defeat the Demon King or Dragon Lord as a hero, or survive the Four Gods.', () => b(this.exp.academy?.worldSaved()), 410], ['The Throne Refused', 'Refuse the throne and lead the Academy.', () => b(A().declared === 'headmaster'), 410], ['Grand Headmaster', 'Write your ending.', ends, 410]]),
      unbound: r('unbound', [['The Road of Freedom', 'Refuse the Academy.', () => b(A().choice === 'rejected'), 15], ['Edges of the Map', 'Explore 5% of Astraea.', () => [Math.round((X.rules?.fog.count || 0) / 196), 5], 16], ['Three Doors Below', 'Clear three dungeons.', () => [dc(), 3], 18], ['Every Capital', 'Earn entry to four cities.', () => [Object.keys(X.rules?.d.access || {}).length, 4], 20],
        ['Hunter of Legends', 'Defeat five mini-bosses.', () => [Object.keys(this.game.bosses?.d.slain || {}).filter((k) => k.startsWith('mb_')).length, 5], 25], ['Lv 50: No Master', 'Reach Lv 50.', lv(50), 50], ['Beyond the Horizon', 'Explore 15% of Astraea.', () => [Math.round((X.rules?.fog.count || 0) / 196), 15], 40], ['Three Calamities', 'Defeat three World Bosses.', () => [wb(), 3], 60],
        ['Across the Sea', 'Clear the Storm Roost Spire on the Dragon Archipelago.', () => b(this.game.state.dungeons?.cleared?.d_dr_storm), 60], ['Lv 120', 'Reach Lv 120.', lv(120), 120], ['No Crown, No Master', 'Declare yourself Unbound in the Academy window.', () => b(A().declared === 'unbound'), 120], ['The Legendary Wanderer', 'Write your ending.', ends, 120]]),
      yandere: r('yandere', [['A Strained Smile', 'A heroine\'s purity falls below zero.', () => b(HEROINE_KEYS.some((k) => H(k).pur < 0 || H(k).boss)), 10], ['The Day Smiles Broke', 'A heroine turns into a Yandere boss.', () => [turned(), 1], 15], ['Face Her', 'Defeat her dark form.', () => b(HEROINE_KEYS.some((k) => ['defeated', 'redeemed', 'lost', 'usurped'].includes(H(k).boss))), 15], ['Embrace or Farewell', 'Redeem her — or let her go.', () => b(HEROINE_KEYS.some((k) => ['redeemed', 'lost'].includes(H(k).boss))), 15],
        ['The Second Fracture', 'Another heroine breaks.', () => [turned(), 2], 20], ['Celestia\'s Warning', 'Reach chapter 2 with Celestia.', stage('celestia', 2), 20], ['Lv 80', 'Grow strong enough to protect them all.', lv(80), 80], ['A Table for Everyone', 'Host a banquet.', () => b(this.F.d.flags.banquetT), 20],
        ['Acceptance', 'Make two heroines reach familiarity 60.', () => [Math.max(...CORE8.flatMap((a, i) => CORE8.slice(i + 1).map((c) => Math.floor(this.F.fam(a, c))))), 60], 30], ['Two Hearts Mended', 'Redeem two heroines.', () => [HEROINE_KEYS.filter((k) => H(k).boss === 'redeemed').length, 2], 40], ['The Tragedy Written', 'Write your ending.', ends, 40], ['Undo It All', 'Use Chrono Regression to rewrite the tragedy.', () => [this.F.meta.loop, 1], 40]]),
    };
    // chapter 7 and 12 are named after your Academy choice
    Object.defineProperty(this.core[6], 'title', { get: () => (A().choice === 'rejected' ? 'The Road of Freedom' : A().choice === 'enrolled' ? 'Enrollment Day' : 'The Herald\'s Invitation') });
    Object.defineProperty(this.core[11], 'title', { get: () => (A().choice === 'enrolled' ? 'Duels Beneath the Bell Tower' : 'The Wandering Hero') });
    Object.defineProperty(this.core[11], 'desc', { get: () => (A().choice === 'enrolled' ? 'Climb to Academy rank #60 through rank duels.' : 'Reach Lv 15 on the open road.') });
    for (const ch of [...this.core, ...Object.values(this.routes).flat()]) this.T.byId.set(ch.id, ch);
    void U; void HEROINES;
  }
  // which route this timeline is on (committed once its first chapter is complete)
  route() {
    const fl = this.fl; if (fl.storyRoute) return fl.storyRoute;
    const F = this.F, H = F.d.h, A = this.A, R = F.d.route;
    if (HEROINE_KEYS.some((k) => H[k].boss) || ['ruined', 'invaded'].includes(A.siege)) return 'yandere';
    if (R.demon === 'ally' || R.demon === 'usurp' || F.d.pledged.includes('lilith')) return 'demon';
    if (R.dragon || R.gods || F.d.pledged.includes('astrea')) return 'dragon';
    if (A.choice === 'enrolled' && A.fake && !A.exposed) return 'shadow';
    if (A.choice === 'enrolled') return 'headmaster';
    if (A.choice === 'rejected') return 'unbound';
    return null;
  }
  chapters() { const r = this.route(); return [...this.core, ...(r ? this.routes[r] : [])]; }
  isDone(ch) { try { const [a, m] = ch.prog(); return a >= m; } catch { return false; } }
  next() { return this.chapters().find((c) => !this.fl.ch[c.id] && (c.route || !this.isDone(c))) || null; }

  // ---------------------------------------------------------------------------------------------
  hookTome() {
    const T = this.T, UI = T.ui;
    T.nextQuest = () => this.next();
    const rb = UI.renderBody.bind(UI);
    UI.chapView = UI.chapView ?? true;
    UI.renderBody = (B) => {
      if (UI.tab !== 'main') return rb(B);
      if (!UI.chapView) { rb(B); const h = B.querySelector('.tome-head'); if (h) h.insertAdjacentHTML('afterbegin', '<button class="btn small" data-chv>📖 Story Chapters</button>'); B.querySelector('[data-chv]')?.addEventListener('click', () => { UI.chapView = true; UI.render(); }); return; }
      this.renderChapters(B);
    };
  }
  renderChapters(B) {
    const T = this.T, UI = T.ui, fl = this.fl, route = this.route(), seen = this.F.meta.routes || [];
    const card = (c, locked = false) => {
      let [a, m] = [0, 1]; try { [a, m] = c.prog(); } catch { /* ignore */ }
      const dn = fl.ch[c.id], pct = Math.max(0, Math.min(100, a / m * 100)), pinned = T.d.pins.includes(c.id);
      return `<div class="card tq-card ${dn ? 'dim' : ''}" style="${c.route ? `border-color:${ROUTES[c.route].color}` : ''}"><div class="t">${dn ? '✔' : '◇'} Chapter ${c.n} — ${esc(c.title)} <span class="muted" style="font-size:11px">· Lv ${c.lv}</span></div><div class="s">${esc(c.desc)}</div>
        ${locked ? '' : `<div class="row" style="flex-wrap:nowrap"><div class="bar tq-bar" style="flex:1"><i style="width:${dn ? 100 : pct}%"></i><span>${dn ? 'Complete' : `${Math.min(a, m).toLocaleString()} / ${m.toLocaleString()}`}</span></div>${dn ? '' : `<button class="btn small ${pinned ? 'gold' : ''}" data-pinch="${c.id}">📌${pinned ? ' Pinned' : ' Pin'}</button>`}</div>`}</div>`;
    };
    const core = this.core.map((c) => card(c)).join('');
    let routeHtml = '';
    if (route) routeHtml = `<div class="h2" style="margin:10px 0 4px;color:${ROUTES[route].color}">${ROUTES[route].icon} Chapters 17–28 · ${ROUTES[route].name}${fl.ch.CH16 || this.core.filter((c) => fl.ch[c.id]).length >= 12 ? '' : ' <span class="muted">(opens after the Core Saga)</span>'}</div><div class="cards">${this.routes[route].map((c) => card(c)).join('')}</div>`;
    else routeHtml = `<div class="card" style="margin-top:10px"><div class="t">◇ Chapters 17–28 — The Branching Road</div><div class="s">Your next choices decide which route your story takes: the Academy invitation, the hearts you win or break, the Demon King and the Dragon Lord.</div></div>`;
    const others = Object.keys(ROUTES).filter((k) => k !== route).map((k) => seen.includes(k)
      ? `<div class="card dim"><div class="t">${ROUTES[k].icon} ${ROUTES[k].name} <span class="muted">· lived in a past timeline</span></div><div class="s">${this.routes[k].map((c) => `Ch ${c.n}: ${esc(c.title)}`).join(' · ')}</div></div>`
      : '<div class="card dim"><div class="t">🔒 Chapter ?? — Alternate Timeline Route</div><div class="s">12 sealed chapters. Unlock via Celestia\'s Chrono Regression.</div></div>').join('');
    const done = [...this.core, ...(route ? this.routes[route] : [])].filter((c) => fl.ch[c.id]).length;
    B.innerHTML = `<div class="row tome-head"><b>📖 Story Chapters</b><span class="muted">${done} / 28 complete this timeline · ${Object.keys(ROUTES).length} routes, many endings</span><button class="btn small" data-mil>🏁 Saga Milestones (${T.tabStats('main')[1]})</button></div>
      <div class="h2" style="margin:4px 0">Chapters 1–16 · The Core Saga</div><div class="cards">${core}</div>${routeHtml}
      <div class="h2" style="margin:10px 0 4px">Other Routes</div><div class="cards">${others}</div>`;
    B.querySelector('[data-mil]').addEventListener('click', () => { UI.chapView = false; UI.render(); });
    B.querySelectorAll('[data-pinch]').forEach((n) => n.addEventListener('click', () => { T.pin(n.dataset.pinch); UI.render(); }));
  }
  hookFates() {
    const F = this.F, nodes = F.nodes.bind(F);
    F.nodes = () => { const out = nodes(), cur = this.route(); for (const [k, R] of Object.entries(ROUTES)) out.push({ id: 'route:' + k, g: 'ending', label: `Route: ${R.name.replace(' Route', '')}`, on: cur === k, hint: R.hint }); return out; };
  }

  // ---------------------------------------------------------------------------------------------
  update(dt) {
    if (this.game.mode !== 'play') return;
    this.t -= dt; if (this.t > 0) return; this.t = 1;
    const fl = this.fl, F = this.F, route = this.route();
    if (route) { F.meta.routes = F.meta.routes || []; if (!F.meta.routes.includes(route)) F.meta.routes.push(route); }
    const coreDone = this.core.filter((c) => fl.ch[c.id]).length, open = fl.ch.CH16 || coreDone >= 12;   // the routes open after the Core Saga
    for (const c of this.chapters()) {
      if (c.route && !open) continue;
      if (fl.ch[c.id] || !this.isDone(c)) continue;
      fl.ch[c.id] = 1;
      if (c.route && c.n === 17) fl.storyRoute = c.route;      // the route is now this timeline's story
      const pl = this.game.player, xp = 60 + c.lv * 6, gold = 30 + c.lv * 2;
      pl.addXp(xp); pl.addGold(gold, true);
      this.exp.banner(`📖 CHAPTER ${c.n} COMPLETE`, `${c.title.toUpperCase()} · +${xp} XP`, c.route ? ROUTES[c.route].color : '#ffd36a');
      F.ep(`Chapter ${c.n}: ${c.title}`, c.route ? ROUTES[c.route].name : 'Main Story', c.desc);
      this.T.d.pins = this.T.d.pins.filter((id) => id !== c.id);
      bus.emit('toast', { text: `📖 Chapter ${c.n} complete: ${c.title}`, cls: 'levelup' });
      break;   // one chapter per second keeps banners readable
    }
  }
}
