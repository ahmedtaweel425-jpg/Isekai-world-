import { Window } from './Window.js';
import { ITEMS, TIERS, WEAPON_TYPES, ARMOR_SLOTS, ARMOR_STYLES, SLOTS, ALCHEMY, SHOPS, EVO_COST, EVOLUTIONS, statLine, gearValue, refineCost, refineChance, makeGear } from '../economy/Items.js';
import { REGIONS } from '../world/Regions.js';
import { bus } from '../core/EventBus.js';
import { pick, formatNum } from '../core/utils.js';

const SLOT_NAMES = { weapon: 'Weapon', head: 'Head', chest: 'Chest', hands: 'Hands', feet: 'Feet', acc1: 'Accessory', acc2: 'Accessory' };

export class InventoryUI extends Window {
  constructor(game) {
    super(game, '🎒 Inventory & Crafting', [['bag', '🎒 Bag & Equipment'], ['forge', '⚒ Forge'], ['alchemy', '⚗ Alchemy'], ['shop', '💰 Merchant']]);
    this.sel = null; this.ctx = {};
    this.forgeSel = { kind: 'weapon', sub: 'sword', tier: 0, style: 'knight' };
    this.shopGear = {};
    bus.on('inv:changed', () => { if (this.isOpen()) { clearTimeout(this._t); this._t = setTimeout(() => this.render(), 30); } });
  }
  open(tab, ctx = {}) { this.ctx = ctx; super.open(tab); }
  get inv() { return this.game.inventory; }
  canStation(kind) { return this.game.state.creative || this.ctx.station === kind || this.nearStation(kind); }
  nearStation(kind) {
    const p = this.game.player.pos;
    const types = kind === 'forge' ? ['forge', 'blacksmith'] : ['alchemyLab'];
    return this.game.builder.placed.some((o) => types.includes(o.type) && Math.hypot(o.x - p.x, o.z - p.z) < 25);
  }
  renderBody(B) {
    this.extra.innerHTML = `<span style="color:var(--gold);font-weight:700">💰 ${formatNum(this.game.state.progress.gold)}</span>`;
    if (this.tab === 'bag') this.bag(B);
    else if (this.tab === 'forge') this.forge(B);
    else if (this.tab === 'alchemy') this.alchemy(B);
    else this.shop(B);
  }
  gearCard(g, extra = '') {
    const eq = this.inv.isEquipped(g.uid);
    return `<div class="card ${this.sel === g.uid ? 'sel' : ''}" data-g="${g.uid}"><div class="t" style="color:${TIERS[g.tier].color}">${g.kind === 'weapon' ? '⚔' : g.sub === 'acc' ? '💍' : '🛡'} ${g.name}${g.evo ? ' 🌟'.repeat(g.evo) : ''}</div><div class="s">${statLine(g.stats)}</div><div class="s">${eq ? '<b style="color:#7affc8">EQUIPPED</b>' : ''} ${extra}</div></div>`;
  }
  bag(B) {
    const inv = this.inv, pl = this.game.player;
    const t = inv.totals();
    const slots = SLOTS.map((s) => { const g = inv.equipped(s); return `<div class="eslot" data-slot="${s}"><b>${SLOT_NAMES[s]}</b>${g ? `<span style="color:${TIERS[g.tier].color}">${g.name}</span>` : '<span class="muted">— empty —</span>'}</div>`; }).join('');
    const items = Object.entries(inv.d.items).filter(([, n]) => n > 0).sort((a, b) => ITEMS[a[0]].type.localeCompare(ITEMS[b[0]].type));
    B.innerHTML = `
      <div class="two">
        <div class="col">
          <div class="h2">Equipment</div>
          <div class="equip-slots">${slots}</div>
          <div class="kv" style="margin-top:6px"><span>ATK</span>${Math.round(pl.atk)} <span>DEF</span>${Math.round(pl.def)} <span>Max HP</span>${pl.maxHp} <span>Max MP</span>${pl.maxMp}<span>Gear bonus</span>${statLine(t) || '—'}</div>
          <div class="muted" style="font-size:12px">Active buffs: ${Object.keys(inv.buffs).map((b) => `${b} (${Math.ceil(inv.buffs[b])}s)`).join(', ') || 'none'}</div>
        </div>
        <div class="col">
          <div class="h2">Items</div>
          <div class="item-grid">${items.map(([id, n]) => `<div class="item ${this.sel === id ? 'sel' : ''}" data-i="${id}"><div class="ic">${ITEMS[id].icon}</div>${ITEMS[id].name}<span class="n">${n}</span></div>`).join('') || '<div class="muted">Empty. Gather herbs & ore, loot monsters, or trade with merchants.</div>'}</div>
          <div class="detail card" style="min-height:90px"></div>
        </div>
      </div>
      <div class="h2" style="margin-top:12px">Gear (${inv.d.gear.length})</div>
      <div class="cards">${inv.d.gear.map((g) => this.gearCard(g)).join('') || '<div class="muted">No gear yet. Forge some at a Blacksmith or find it in dungeons.</div>'}</div>`;
    const det = B.querySelector('.detail');
    const showItem = (id) => {
      const it = ITEMS[id];
      det.innerHTML = `<div class="t">${it.icon} ${it.name} ×${inv.count(id)}</div><div class="s">${it.desc}</div><div class="row">${it.use && !it.use.passive ? '<button class="btn small primary" data-use>Use</button>' : ''}<span class="muted">Value ${it.value}g</span></div>`;
      det.querySelector('[data-use]')?.addEventListener('click', () => { inv.use(id); });
    };
    const showGear = (g) => {
      const eq = inv.isEquipped(g.uid);
      det.innerHTML = `<div class="t" style="color:${TIERS[g.tier].color}">${g.name}</div><div class="s">${statLine(g.stats)}</div><div class="s">Tier: ${TIERS[g.tier].name} · Refine +${g.plus}/10 · Evolution ${g.evo}/3${g.style ? ' · Style: ' + g.style : ''}</div><div class="row">${eq ? '' : '<button class="btn small primary" data-eq>Equip</button>'}</div>`;
      det.querySelector('[data-eq]')?.addEventListener('click', () => inv.equip(g.uid));
    };
    if (this.sel) { if (ITEMS[this.sel]) showItem(this.sel); else { const g = inv.gearByUid(this.sel); if (g) showGear(g); } }
    this.on('[data-i]', 'click', (n) => { this.sel = n.dataset.i; this.render(); });
    this.on('[data-i]', 'dblclick', (n) => inv.use(n.dataset.i));
    this.on('[data-g]', 'click', (n) => { this.sel = n.dataset.g; this.render(); });
    this.on('[data-g]', 'dblclick', (n) => inv.equip(n.dataset.g));
    this.on('[data-slot]', 'click', (n) => { if (inv.d.equip[n.dataset.slot]) inv.unequip(n.dataset.slot); });
  }
  forge(B) {
    const inv = this.inv;
    if (!this.canStation('forge')) { B.innerHTML = '<div class="card"><div class="t">⚒ No forge nearby</div><div class="s">Visit a Blacksmith (Aurelia, Valkorath) or build a Blacksmith Forge in your kingdom. (God Mode allows forging anywhere.)</div></div>'; return; }
    const F = this.forgeSel;
    const subs = F.kind === 'weapon' ? Object.keys(WEAPON_TYPES) : Object.keys(ARMOR_SLOTS);
    if (!subs.includes(F.sub)) F.sub = subs[0];
    const cost = inv.forgeCost(F.kind === 'weapon' ? 'weapon' : 'armor', F.sub, F.tier);
    const preview = makeGear(F.kind === 'weapon' ? 'weapon' : 'armor', F.sub, F.tier, { style: F.style });
    const sel = this.sel && inv.gearByUid(this.sel);
    const bonus = this.game.kingdom.bonuses().refine || 0;
    B.innerHTML = `
      <div class="two">
        <div class="col card">
          <div class="t">Forge New Equipment</div>
          <div class="row"><div class="seg">${['weapon', 'armor'].map((k) => `<button class="${F.kind === k ? 'on' : ''}" data-k="${k}">${k}</button>`).join('')}</div></div>
          <div class="row">${subs.map((s) => `<span class="chip ${F.sub === s ? 'on' : ''}" data-sub="${s}">${(WEAPON_TYPES[s] || ARMOR_SLOTS[s]).name}</span>`).join('')}</div>
          <div class="row">${TIERS.slice(0, 5).map((t, i) => `<span class="chip ${F.tier === i ? 'on' : ''}" data-tier="${i}" style="color:${t.color}">${t.name}</span>`).join('')}</div>
          ${F.kind === 'armor' && F.sub === 'chest' ? `<div class="row">${ARMOR_STYLES.map((s) => `<span class="chip ${F.style === s ? 'on' : ''}" data-style="${s}">${s}</span>`).join('')}</div>` : ''}
          <div class="s"><b style="color:${TIERS[F.tier].color}">${preview.name}</b> — ${statLine(preview.stats)}</div>
          <div class="s">Cost: ${inv.costText(cost)}</div>
          <button class="btn primary" data-forge ${inv.canAfford(cost) ? '' : 'disabled'}>⚒ Forge</button>
        </div>
        <div class="col card">
          <div class="t">Refine & Evolve</div>
          ${sel ? `<div class="s"><b style="color:${TIERS[sel.tier].color}">${sel.name}</b><br>${statLine(sel.stats)}</div>
            <div class="s">Refine to +${sel.plus + 1}: ${inv.costText(refineCost(sel))} · Success ${Math.round(refineChance(sel, bonus) * 100)}%</div>
            <button class="btn" data-refine ${sel.plus >= 10 ? 'disabled' : ''}>✨ Refine</button>
            ${sel.kind === 'weapon' ? `<div class="s">${sel.evo >= 3 ? 'Final form reached.' : `Evolution → <b style="color:#ffd36a">${EVOLUTIONS[sel.sub][sel.evo]}</b> (requires +10): ${inv.costText(EVO_COST[sel.evo])}`}</div>
            <button class="btn gold" data-evolve ${sel.plus < 10 || sel.evo >= 3 ? 'disabled' : ''}>🌟 Evolve Weapon</button>` : ''}`
            : '<div class="s">Select a piece of gear below.</div>'}
        </div>
      </div>
      <div class="h2" style="margin-top:12px">Your Gear</div>
      <div class="cards">${inv.d.gear.map((g) => this.gearCard(g)).join('') || '<div class="muted">No gear.</div>'}</div>`;
    this.on('[data-k]', 'click', (n) => { F.kind = n.dataset.k; this.render(); });
    this.on('[data-sub]', 'click', (n) => { F.sub = n.dataset.sub; this.render(); });
    this.on('[data-tier]', 'click', (n) => { F.tier = +n.dataset.tier; this.render(); });
    this.on('[data-style]', 'click', (n) => { F.style = n.dataset.style; this.render(); });
    this.on('[data-forge]', 'click', () => { const g = inv.forge(F.kind === 'weapon' ? 'weapon' : 'armor', F.sub, F.tier, F.style); if (g) this.sel = g.uid; this.render(); });
    this.on('[data-g]', 'click', (n) => { this.sel = n.dataset.g; this.render(); });
    this.on('[data-refine]', 'click', () => { inv.refine(sel.uid, bonus); this.render(); });
    this.on('[data-evolve]', 'click', () => { inv.evolve(sel.uid); this.render(); });
  }
  alchemy(B) {
    const inv = this.inv;
    if (!this.canStation('alchemy')) { B.innerHTML = '<div class="card"><div class="t">⚗ No alchemy lab nearby</div><div class="s">Visit an Alchemist (Aurelia, Sylvanor) or build an Alchemy Lab in your kingdom. (God Mode allows brewing anywhere.)</div></div>'; return; }
    B.innerHTML = `<div class="cards">${ALCHEMY.map((r, i) => { const it = ITEMS[r.out]; const ok = inv.canAfford(r.cost); return `<div class="card ${ok ? '' : 'dim'}"><div class="t">${it.icon} ${it.name} ×${r.n}</div><div class="s">${it.desc}</div><div class="s">${inv.costText(r.cost)}</div><button class="btn small ${ok ? 'primary' : ''}" data-r="${i}" ${ok ? '' : 'disabled'}>⚗ Brew</button></div>`; }).join('')}</div>`;
    this.on('[data-r]', 'click', (n) => { inv.brew(ALCHEMY[+n.dataset.r]); this.render(); });
  }
  prices(key) {
    const S = SHOPS[key] || SHOPS.village;
    const g = this.game, K = g.kingdom;
    const kb = K.bonuses().merchant || 0;
    const rank = g.guild.rank * 0.02 + (g.expansion?.residents?.discount() || 0);   // + resident quest discounts
    const treaty = REGIONS[key] && (K.d.status[key] === 'treaty' || K.d.status[key] === 'alliance') ? 0.1 : 0;
    return { buy: S.markup * (1 - kb - rank - treaty), sell: 0.4 * (1 + kb + treaty) };
  }
  shop(B) {
    const key = this.ctx.shop;
    const inv = this.inv, g = this.game;
    if (!key) { B.innerHTML = '<div class="card"><div class="t">💰 No merchant</div><div class="s">Talk to a merchant in any kingdom or village to trade. You can still sell items below for 25% value via the Guild\'s buyback.</div></div>'; this.sellList(B, 0.25); return; }
    const S = SHOPS[key];
    if (REGIONS[key] && g.kingdom.isAtWar(key)) { B.innerHTML = `<div class="card"><div class="t">⚔ ${S.name}</div><div class="s">"We don't trade with enemies of ${REGIONS[key].name}!"</div></div>`; return; }
    const P = this.prices(key);
    if (!this.shopGear[key] || this.shopGear[key].day !== Math.floor(performance.now() / 600000)) {
      const tier = S.gearTier;
      this.shopGear[key] = { day: Math.floor(performance.now() / 600000), list: [makeGear('weapon', pick(Object.keys(WEAPON_TYPES)), tier), makeGear('weapon', pick(Object.keys(WEAPON_TYPES)), tier), makeGear('armor', pick(['head', 'chest', 'hands', 'feet']), tier, { style: pick(ARMOR_STYLES) }), makeGear('armor', 'acc', tier)] };
    }
    const price = (v) => Math.max(1, Math.round(v * P.buy));
    B.innerHTML = `<div class="h2">${S.name} <span class="muted" style="font-size:12px;text-transform:none">(buy ×${P.buy.toFixed(2)} · sell ×${P.sell.toFixed(2)})</span></div>
      <div class="cards">${S.stock.map((id) => `<div class="card"><div class="t">${ITEMS[id].icon} ${ITEMS[id].name}</div><div class="s">${ITEMS[id].desc}</div><div class="row"><button class="btn small primary" data-buy="${id}">Buy ${price(ITEMS[id].value)}g</button><button class="btn small" data-buy5="${id}">×5</button><span class="muted">own ${inv.count(id)}</span></div></div>`).join('')}
      ${this.shopGear[key].list.map((gg, i) => `<div class="card"><div class="t" style="color:${TIERS[gg.tier].color}">${gg.name}</div><div class="s">${statLine(gg.stats)}</div><button class="btn small primary" data-bg="${i}">Buy ${price(gearValue(gg) * 1.5)}g</button></div>`).join('')}</div>`;
    const buy = (id, n) => {
      const cost = price(ITEMS[id].value) * n;
      if (g.state.progress.gold < cost && !(g.state.creative && g.state.creativeOpts.infinite)) { bus.emit('toast', { text: 'Not enough gold.' }); return; }
      if (!(g.state.creative && g.state.creativeOpts.infinite)) g.state.progress.gold -= cost;
      inv.add(id, n); g.audio.play('coin');
    };
    this.on('[data-buy]', 'click', (n) => buy(n.dataset.buy, 1));
    this.on('[data-buy5]', 'click', (n) => buy(n.dataset.buy5, 5));
    this.on('[data-bg]', 'click', (n) => {
      const list = this.shopGear[key].list, gg = list[+n.dataset.bg];
      const cost = price(gearValue(gg) * 1.5);
      if (g.state.progress.gold < cost && !(g.state.creative && g.state.creativeOpts.infinite)) { bus.emit('toast', { text: 'Not enough gold.' }); return; }
      if (!(g.state.creative && g.state.creativeOpts.infinite)) g.state.progress.gold -= cost;
      list.splice(+n.dataset.bg, 1); inv.addGear(gg); g.audio.play('coin'); this.render();
    });
    this.sellList(B, P.sell);
  }
  sellList(B, mul) {
    const inv = this.inv;
    const wrap = document.createElement('div');
    const items = Object.entries(inv.d.items).filter(([, n]) => n > 0);
    wrap.innerHTML = `<div class="h2" style="margin-top:14px">Sell</div><div class="item-grid">${items.map(([id, n]) => `<div class="item" data-sell="${id}" title="Sell 1 for ${Math.round(ITEMS[id].value * mul)}g"><div class="ic">${ITEMS[id].icon}</div>${ITEMS[id].name}<span class="n">${n}</span><div style="color:var(--gold)">${Math.round(ITEMS[id].value * mul)}g</div></div>`).join('')}</div>
      <div class="cards" style="margin-top:8px">${inv.d.gear.filter((g) => !inv.isEquipped(g.uid)).map((g) => `<div class="card"><div class="t" style="color:${TIERS[g.tier].color}">${g.name}</div><button class="btn small" data-sellg="${g.uid}">Sell ${Math.round(gearValue(g) * mul)}g</button></div>`).join('')}</div>`;
    B.appendChild(wrap);
    this.on('[data-sell]', 'click', (n) => { inv.sell(n.dataset.sell, 1, mul); });
    this.on('[data-sellg]', 'click', (n) => { inv.sell(n.dataset.sellg, 1, mul); });
  }
}
