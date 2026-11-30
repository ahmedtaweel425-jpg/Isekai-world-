import { kingdomUnlocked, KINGDOM_REQ } from '../core/Progression.js';
import { Window } from './Window.js';
import { BUILD_TYPES, EDICTS, MINISTER_ROLES, DIPLO_STATUS, PLOTS } from '../kingdom/Kingdom.js';
import { SQUAD_TYPES, SQUAD_MODES } from '../kingdom/Military.js';
import { REGIONS, KINGDOM_KEYS } from '../world/Regions.js';
import { formatNum } from '../core/utils.js';

export class KingdomUI extends Window {
  constructor(game) {
    super(game, '👑 Throne Room — Royal Governance', [['overview', '🏰 Overview'], ['edicts', '📜 Taxes & Edicts'], ['ministers', '🎖 Ministers'], ['diplomacy', '🤝 Diplomacy'], ['build', '🏗 Construction'], ['military', '⚔ Military']]);
    this.plot = null;
  }
  get K() { return this.game.kingdom; }
  renderBody(B) {
    const K = this.K, d = K.d, g = this.game;
    if (!K.founded) {
      this.extra.innerHTML = '';
      if (!kingdomUnlocked(g)) {
        B.innerHTML = `<div class="card"><div class="t">🔒 Kingdom locked</div><div class="s">Kingdom management unlocks later in your journey. Reach <b>Lv ${KINGDOM_REQ.level}</b> and <b>Guild D-Rank</b>, then raise the Sovereign Banner at the Frontier.</div></div>`;
        return;
      }
      B.innerHTML = `<div class="card"><div class="t">👑 You have no kingdom yet</div><div class="s">Travel to the <b>Sovereign Frontier</b> (south-west, marked on the World Map) and raise the Sovereign Banner to found your own kingdom (1000 gold).</div>
        <div class="s">Meanwhile, Blood Moon sieges will target Aurelia — help defend it!</div><button class="btn primary" data-map>🗺 Open World Map</button></div>`;
      this.on('[data-map]', 'click', () => g.ui.openMap());
      return;
    }
    this.extra.innerHTML = `<b style="color:#ffd36a">${d.name}</b> <span class="muted">· Day ${d.day} · Treasury 💰${formatNum(d.treasury)}</span>`;
    const t = this.tab;
    if (t === 'overview') {
      const sg = g.siege.status();
      B.innerHTML = `<div class="two">
        <div class="card"><div class="t">Realm Status</div><div class="kv">
          <span>Population</span>${K.population}
          <span>Morale</span><div><div class="mini-bar"><i style="width:${d.morale}%;background:${d.morale < 30 ? '#ff4060' : ''}"></i></div>${Math.round(d.morale)}%</div>
          <span>Food</span>${Math.round(d.food)}
          <span>Research</span>${Math.round(d.research)} (skill dmg +${Math.round(K.bonuses().skillDmg * 100)}%)
          <span>Army Strength</span>${K.armyStrength()}
          <span>Daily Income</span>+${K.lastIncome} / upkeep -${K.lastUpkeep}
          <span>Next day in</span>${Math.ceil(d.dayT)}s
          <span>Next siege</span>${sg ? `<b style="color:#ff6080">UNDER SIEGE — wave ${sg.wave}/${sg.waves}</b>` : `~${Math.max(0, Math.round(d.siegeT))}s`}
        </div></div>
        <div class="card"><div class="t">Royal Treasury: 💰${formatNum(d.treasury)}</div><div class="s">Your purse: 💰${formatNum(g.state.progress.gold)}</div>
          <div class="row"><button class="btn small" data-dep="500">Deposit 500</button><button class="btn small" data-dep="5000">Deposit 5000</button><button class="btn small" data-wd="500">Withdraw 500</button></div>
          <div class="t" style="margin-top:6px">Chronicle</div><div class="log">${d.log.map((l) => `<div>${l}</div>`).join('')}</div></div></div>`;
      this.on('[data-dep]', 'click', (n) => { K.deposit(+n.dataset.dep); this.render(); });
      this.on('[data-wd]', 'click', (n) => { K.withdraw(+n.dataset.wd); this.render(); });
    } else if (t === 'edicts') {
      B.innerHTML = `<div class="card"><div class="t">Tax Rate: ${Math.round(d.taxRate * 100)}%</div><input type="range" min="0" max="0.5" step="0.01" value="${d.taxRate}" data-tax>
        <div class="s">Low taxes raise morale; high taxes fill the treasury but breed unrest (below 25% morale income halves).</div></div>
        <div class="h2" style="margin:10px 0 6px">Royal Edicts (${d.edicts.length}/${K.edictSlots()} — upgrade the Keep for more)</div>
        <div class="cards">${Object.entries(EDICTS).map(([k, e]) => `<div class="card ${d.edicts.includes(k) ? 'sel' : ''}"><div class="t">${e.icon} ${e.name}</div><div class="s">${e.desc}</div><div class="s">Upkeep ${e.upkeep}/day · Morale ${e.morale >= 0 ? '+' : ''}${e.morale}/day</div><button class="btn small ${d.edicts.includes(k) ? 'on' : 'primary'}" data-ed="${k}">${d.edicts.includes(k) ? '✔ In Force (repeal)' : 'Proclaim'}</button></div>`).join('')}</div>`;
      this.on('[data-tax]', 'input', (n) => { K.setTax(+n.value); B.querySelector('.t').textContent = `Tax Rate: ${Math.round(d.taxRate * 100)}%`; });
      this.on('[data-ed]', 'click', (n) => { K.toggleEdict(n.dataset.ed); this.render(); });
    } else if (t === 'ministers') {
      const sel = this.cand;
      B.innerHTML = `<div class="cards">${Object.entries(MINISTER_ROLES).map(([r, R]) => { const m = K.minister(r); return `<div class="card"><div class="t">${R.name}</div><div class="s">${R.desc}</div><div class="s">${m ? `<b>${m.name}</b> (${m.trait}) · ${R.stat} ${m.skills[R.stat]}★ · salary ${m.salary}/day` : '<i>Vacant</i>'}</div>
          <div class="row">${sel ? `<button class="btn small primary" data-ap="${r}">Appoint ${K.d.candidates.find((c) => c.id === sel)?.name.split(' ').slice(-1)}</button>` : ''}${m ? `<button class="btn small" data-dis="${r}">Dismiss</button>` : ''}</div></div>`; }).join('')}</div>
        <div class="h2" style="margin:12px 0 6px">Court Candidates (select, then appoint)</div>
        <div class="cards">${d.candidates.map((c) => `<div class="card ${sel === c.id ? 'sel' : ''}" data-c="${c.id}"><div class="t">${c.name}</div><div class="s">Trait: ${c.trait} · Salary ${c.salary}/day</div><div class="s">💰${c.skills.finance}★ ⚔${c.skills.military}★ 🔮${c.skills.magic}★ 🕵${c.skills.intrigue}★ 🌾${c.skills.stewardship}★</div></div>`).join('')}</div>
        <button class="btn small" data-new style="margin-top:8px">📯 Summon new candidates (300 treasury)</button>`;
      this.on('[data-c]', 'click', (n) => { this.cand = n.dataset.c; this.render(); });
      this.on('[data-ap]', 'click', (n) => { K.appoint(n.dataset.ap, this.cand); this.cand = null; this.render(); });
      this.on('[data-dis]', 'click', (n) => { K.appoint(n.dataset.dis, null); this.render(); });
      this.on('[data-new]', 'click', () => { if (K.payTreasury({ gold: 300 })) { d.candidates = d.candidates.filter((c) => Object.values(d.ministers).includes(c.id)).concat(Array.from({ length: 6 }, () => K.makeCandidate())); this.render(); } });
    } else if (t === 'diplomacy') {
      B.innerHTML = `<div class="cards">${KINGDOM_KEYS.map((k) => { const R = REGIONS[k], rel = Math.round(d.relations[k]), st = d.status[k]; return `<div class="card" style="border-color:${R.color}55"><div class="t" style="color:${R.color}">${R.name}</div><div class="s">${R.ruler} · ${R.race}</div>
          <div class="s">Relations: <b style="color:${rel >= 0 ? '#7affc8' : '#ff6080'}">${rel}</b> · Status: <b>${DIPLO_STATUS[st]}</b></div>
          <div class="mini-bar"><i style="width:${(rel + 100) / 2}%;background:${rel >= 0 ? 'linear-gradient(90deg,#3a8,#7fc)' : 'linear-gradient(90deg,#f46,#a12)'}"></i></div>
          <div class="row">
            <button class="btn small" data-dp="${k}:gift">🎁 Gift (500)</button>
            ${st === 'neutral' ? `<button class="btn small" data-dp="${k}:treaty">📜 Trade Treaty</button>` : ''}
            ${st === 'treaty' ? `<button class="btn small" data-dp="${k}:alliance">🤝 Alliance</button>` : ''}
            ${st !== 'war' ? `<button class="btn small danger" data-dp="${k}:war">⚔ Declare War</button>` : `<button class="btn small" data-dp="${k}:peace">🕊 Sue for Peace</button>`}
          </div></div>`; }).join('')}</div>
        <div class="s" style="margin-top:8px">Treaties add +30 gold/day & merchant discounts. Allies send troops when you are besieged. Enemies field troops in their lands, refuse trade, and may besiege you.</div>`;
      this.on('[data-dp]', 'click', (n) => { const [k, a] = n.dataset.dp.split(':'); K.diplo(k, a); this.render(); });
    } else if (t === 'build') {
      const walls = d.structures.find((s) => s.type === 'walls');
      const plots = PLOTS.map((p, i) => ({ i, s: d.structures.find((x) => x.plot === i) }));
      const selS = this.plot !== null ? plots[this.plot]?.s : null;
      B.innerHTML = `<div class="two"><div>
          <div class="h2">Plots</div>
          <div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${plots.map(({ i, s }) => `<div class="card ${this.plot === i ? 'sel' : ''} ${s?.ruined ? 'dim' : ''}" data-plot="${i}"><div class="t">${s ? `${BUILD_TYPES[s.type].icon} ${BUILD_TYPES[s.type].name}` : '⬚ Empty plot'}</div><div class="s">${s ? `Lv.${s.level}${s.ruined ? ' · RUINED' : ''}` : `Plot ${i}`}</div></div>`).join('')}
            <div class="card ${walls ? '' : 'dim'}" data-walls><div class="t">🧱 Stone Walls</div><div class="s">${walls ? `Lv.${walls.level}${walls.ruined ? ' · RUINED' : ''}` : 'Not built'}</div></div></div></div>
        <div class="card detail"></div></div>`;
      const det = B.querySelector('.detail');
      const inv = g.inventory;
      if (this.plot === 'walls') {
        det.innerHTML = walls ? this.structDetail(walls) : `<div class="t">🧱 Raise Stone Walls</div><div class="s">${BUILD_TYPES.walls.desc}</div><div class="s">Cost: ${inv.costText(K.buildCost('walls', 1))}</div><button class="btn primary" data-bw>Build</button>`;
      } else if (this.plot !== null && selS) det.innerHTML = this.structDetail(selS);
      else if (this.plot !== null) {
        det.innerHTML = `<div class="t">Build on plot ${this.plot}</div><div class="cards" style="grid-template-columns:1fr">${Object.entries(BUILD_TYPES).filter(([k]) => !['keep', 'throneHall', 'walls'].includes(k)).map(([k, b]) => `<div class="card"><div class="t">${b.icon} ${b.name}</div><div class="s">${b.desc}</div><div class="s">${inv.costText(K.buildCost(k, 1))}</div><button class="btn small primary" data-b="${k}">Build</button></div>`).join('')}</div>`;
      } else det.innerHTML = '<div class="s">Select a plot to build, upgrade, repair or demolish. Gold comes from the royal treasury; materials from your bag.</div>';
      this.on('[data-plot]', 'click', (n) => { this.plot = +n.dataset.plot; this.render(); });
      this.on('[data-walls]', 'click', () => { this.plot = 'walls'; this.render(); });
      this.on('[data-b]', 'click', (n) => { K.build(this.plot, n.dataset.b); this.render(); });
      this.on('[data-bw]', 'click', () => { K.build(-1, 'walls'); this.render(); });
      const s = this.plot === 'walls' ? walls : selS;
      this.on('[data-up]', 'click', () => { K.upgrade(s); this.render(); });
      this.on('[data-rep]', 'click', () => { K.repair(s); this.render(); });
      this.on('[data-del]', 'click', () => { K.demolish(s); this.render(); });
    } else if (t === 'military') {
      const M = g.military;
      B.innerHTML = `<div class="s">Squad capacity ${d.squads.length}/${M.cap()} · Army strength ${K.armyStrength()}. Squads patrol the realm, guard the keep during sieges, or march with you into battle anywhere in the world.</div>
        <div class="cards" style="margin:8px 0">${Object.entries(SQUAD_TYPES).map(([k, T]) => `<div class="card"><div class="t">${T.icon} ${T.name}</div><div class="s">${T.size} soldiers · ${T.role} · upkeep 12/day</div><button class="btn small primary" data-rec="${k}">Recruit (${T.cost} treasury)</button></div>`).join('')}</div>
        <div class="h2">Your Squads</div>
        <div class="cards">${d.squads.map((s) => `<div class="card"><div class="t">${SQUAD_TYPES[s.type].icon} ${SQUAD_TYPES[s.type].name}</div><div class="s">Soldiers: ${s.alive}/${SQUAD_TYPES[s.type].size}</div>
          <div class="row">${Object.entries(SQUAD_MODES).map(([m, n]) => `<button class="btn small ${s.mode === m ? 'on' : ''}" data-mode="${s.id}:${m}">${n}</button>`).join('')}<button class="btn small danger" data-disband="${s.id}">Disband</button></div></div>`).join('') || '<div class="muted">No squads yet.</div>'}</div>
        <div class="row" style="margin-top:10px"><button class="btn danger" data-siege>🩸 Provoke a Blood Moon Siege now</button></div>`;
      this.on('[data-rec]', 'click', (n) => { M.recruit(n.dataset.rec); this.render(); });
      this.on('[data-mode]', 'click', (n) => { const [id, m] = n.dataset.mode.split(':'); M.setMode(id, m); this.render(); });
      this.on('[data-disband]', 'click', (n) => { M.disband(n.dataset.disband); this.render(); });
      this.on('[data-siege]', 'click', () => { if (!g.siege.active) { g.ui.closeAll(); g.siege.start('bloodmoon'); } });
    }
  }
  structDetail(s) {
    const K = this.K, B = BUILD_TYPES[s.type], inv = this.game.inventory;
    const up = s.level < B.maxL;
    return `<div class="t">${B.icon} ${B.name} Lv.${s.level}/${B.maxL}</div><div class="s">${B.desc}</div><div class="s">HP ${Math.max(0, Math.round(s.hp ?? K.maxHp(s)))}/${Math.round(K.maxHp(s))}${s.ruined ? ' · <b style="color:#ff6080">RUINED</b>' : ''}</div>
      ${up ? `<div class="s">Upgrade: ${inv.costText(K.buildCost(s.type, s.level + 1))}</div><button class="btn small primary" data-up>⬆ Upgrade to Lv.${s.level + 1}</button>` : '<div class="s">Max level.</div>'}
      ${s.ruined || (s.hp ?? 1) < K.maxHp(s) ? '<button class="btn small" data-rep>🔧 Repair</button>' : ''}
      ${['keep', 'throneHall'].includes(s.type) ? '' : '<button class="btn small danger" data-del>Demolish</button>'}`;
  }
}
