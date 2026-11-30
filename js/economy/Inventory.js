import { ITEMS, SLOTS, makeGear, refreshGear, gearValue, refineCost, refineChance, EVO_COST, FORGE_TIER_COST, ARMOR_EXTRA, ALCHEMY, LOOT, ARMOR_STYLES, WEAPON_TYPES } from './Items.js';
import { bus } from '../core/EventBus.js';
import { pick, rand } from '../core/utils.js';

// Inventory, equipment and all crafting operations. Data lives in GameState.inv (serialisable).
export class Inventory {
  constructor(game) {
    this.game = game;
    const s = game.state;
    if (!s.inv) s.inv = { items: {}, gear: [], equip: {} };
    this.d = s.inv;
    this.buffs = {};
  }
  get gold() { return this.game.state.progress.gold; }
  set gold(v) { this.game.state.progress.gold = v; }
  count(id) { return this.d.items[id] || 0; }
  add(id, n = 1, quiet = false) {
    if (!ITEMS[id] || n <= 0) return;
    this.d.items[id] = (this.d.items[id] || 0) + n;
    if (!quiet) bus.emit('loot', { id, n });
    bus.emit('inv:changed');
    this.game.guild?.onItem(id, n);
  }
  remove(id, n = 1) {
    if (this.count(id) < n) return false;
    this.d.items[id] -= n;
    if (this.d.items[id] <= 0) delete this.d.items[id];
    bus.emit('inv:changed');
    return true;
  }
  addGear(g, quiet = false) { this.d.gear.push(g); if (!quiet) bus.emit('toast', { text: `⚔ Obtained ${g.name}` }); bus.emit('inv:changed'); }
  gearByUid(uid) { return this.d.gear.find((g) => g.uid === uid); }
  equipped(slot) { return this.gearByUid(this.d.equip[slot]); }
  canAfford(cost) {
    if (this.game.state.creative && this.game.state.creativeOpts.infinite) return true;
    for (const [k, v] of Object.entries(cost)) { if (k === 'gold') { if (this.gold < v) return false; } else if (this.count(k) < v) return false; }
    return true;
  }
  pay(cost) {
    if (!this.canAfford(cost)) return false;
    if (this.game.state.creative && this.game.state.creativeOpts.infinite) return true;
    for (const [k, v] of Object.entries(cost)) { if (k === 'gold') this.gold -= v; else this.remove(k, v); }
    return true;
  }
  costText(cost) { return Object.entries(cost).map(([k, v]) => k === 'gold' ? `💰${v}` : `${ITEMS[k].icon}${v} ${ITEMS[k].name}${this.count(k) < v ? ' ✗' : ''}`).join(', '); }

  // ---------------------------------------------------------------- equipment
  equip(uid) {
    const g = this.gearByUid(uid); if (!g) return;
    let slot = g.kind === 'weapon' ? 'weapon' : g.sub === 'acc' ? (this.d.equip.acc1 && !this.d.equip.acc2 ? 'acc2' : 'acc1') : g.sub;
    this.d.equip[slot] = uid;
    this.game.player.onEquipChanged();
    this.game.audio.play('shield');
    bus.emit('inv:changed');
  }
  unequip(slot) { delete this.d.equip[slot]; this.game.player.onEquipChanged(); bus.emit('inv:changed'); }
  isEquipped(uid) { return Object.values(this.d.equip).includes(uid); }
  totals() {
    const t = { atk: 0, def: 0, hp: 0, mp: 0, crit: 0, spd: 0, elemBonus: 0 };
    for (const s of SLOTS) { const g = this.equipped(s); if (g) for (const [k, v] of Object.entries(g.stats)) t[k] = (t[k] || 0) + v; }
    return t;
  }
  sell(uidOrId, n = 1, priceMul = 0.4) {
    let gold = 0;
    if (ITEMS[uidOrId]) { if (!this.remove(uidOrId, n)) return 0; gold = Math.round(ITEMS[uidOrId].value * priceMul * n); }
    else { const g = this.gearByUid(uidOrId); if (!g || this.isEquipped(g.uid)) return 0; this.d.gear = this.d.gear.filter((x) => x !== g); gold = Math.round(gearValue(g) * priceMul); }
    this.gold += gold;
    this.game.audio.play('coin');
    bus.emit('inv:changed');
    return gold;
  }
  // ---------------------------------------------------------------- consumables
  use(id) {
    const it = ITEMS[id]; const pl = this.game.player;
    if (!it?.use || this.count(id) <= 0) return false;
    const u = it.use;
    if (u.passive === 'revive') { bus.emit('toast', { text: 'Phoenix Feather auto-revives you on death (kept in bag).' }); return false; }
    if (u.recall) { this.game.travel?.recall(); }
    if (u.heal) pl.heal(pl.maxHp * u.heal);
    if (u.mana) pl.gainMana(pl.maxMp * u.mana);
    if (u.buff) { this.buffs[u.buff] = u.dur; bus.emit('toast', { text: `${it.icon} ${it.name} active (${u.dur}s)` }); }
    this.remove(id, 1);
    this.game.audio.play('shield');
    this.game.particles.burst({ pos: pl.pos.clone().setY(pl.pos.y + 1), count: 16, color: 0x80ff80, color2: 0xffffff, speed: 4, up: 3, life: 0.7, size: 0.5, shape: 1 });
    return true;
  }
  quickPotion() {
    const pl = this.game.player;
    const order = pl.hp / pl.maxHp < 0.99 ? ['potion_hp', 'hi_potion', 'elixir'] : ['potion_mp', 'elixir'];
    for (const id of order) if (this.count(id) > 0) return this.use(id);
    bus.emit('toast', { text: '🧪 No healing potions left! Brew some at an Alchemy Lab or buy them from a merchant.' });
    return false;
  }
  update(dt) { for (const k of Object.keys(this.buffs)) { this.buffs[k] -= dt; if (this.buffs[k] <= 0) delete this.buffs[k]; } }

  // ---------------------------------------------------------------- crafting
  forgeCost(kind, sub, tier) {
    const c = { ...FORGE_TIER_COST[tier] };
    if (kind === 'armor') { for (const [k, v] of Object.entries(ARMOR_EXTRA[sub])) c[k] = (c[k] || 0) + v; c.gold = Math.round(c.gold * 0.7); }
    return c;
  }
  forge(kind, sub, tier, style) {
    const cost = this.forgeCost(kind, sub, tier);
    if (!this.pay(cost)) { bus.emit('toast', { text: 'Missing materials or gold.' }); return null; }
    const g = makeGear(kind, sub, tier, { style: sub === 'chest' ? (style || pick(ARMOR_STYLES)) : null });
    this.addGear(g);
    this.game.audio.play('levelup');
    this.game.guild?.onCraft();
    return g;
  }
  refine(uid, bonus = 0) {
    const g = this.gearByUid(uid); if (!g) return;
    if (g.plus >= 10) { bus.emit('toast', { text: 'Already +10 — Evolve it!' }); return; }
    const cost = refineCost(g);
    if (!this.pay(cost)) { bus.emit('toast', { text: 'Missing materials or gold.' }); return; }
    if (Math.random() < refineChance(g, bonus)) { g.plus++; refreshGear(g); bus.emit('toast', { text: `✨ Refinement success! ${g.name}`, cls: 'levelup' }); this.game.audio.play('levelup'); }
    else { bus.emit('toast', { text: '💥 Refinement failed… materials were consumed.' }); this.game.audio.play('deny'); }
    if (this.isEquipped(uid)) this.game.player.onEquipChanged();
    bus.emit('inv:changed');
  }
  evolve(uid) {
    const g = this.gearByUid(uid); if (!g || g.kind !== 'weapon') return;
    if (g.plus < 10) { bus.emit('toast', { text: 'Weapon must be +10 to evolve.' }); return; }
    if (g.evo >= 3) { bus.emit('toast', { text: 'This weapon has reached its final form.' }); return; }
    if (!this.pay(EVO_COST[g.evo])) { bus.emit('toast', { text: 'Missing evolution materials.' }); return; }
    g.evo++; g.plus = 0; g.element = g.element || this.game.player.cls.element;
    refreshGear(g);
    bus.emit('toast', { text: `🌟 WEAPON EVOLVED → ${g.name}!`, cls: 'levelup' });
    this.game.fx.pillar(this.game.player.pos, 0xffd36a, 2, 40, 1.4);
    this.game.audio.play('levelup');
    if (this.isEquipped(uid)) this.game.player.onEquipChanged();
    bus.emit('inv:changed');
  }
  brew(recipe) {
    if (!this.pay(recipe.cost)) { bus.emit('toast', { text: 'Missing ingredients.' }); return; }
    this.add(recipe.out, recipe.n);
    this.game.audio.play('summon', { element: 'nature' });
    this.game.guild?.onCraft();
  }
  // ---------------------------------------------------------------- loot
  rollLoot(type, isBoss, level) {
    const table = LOOT[type] || [];
    const got = [];
    for (const [id, ch, a, b] of table) if (Math.random() < ch) { const n = Math.round(rand(a, b)); this.add(id, n, true); got.push(`${ITEMS[id].icon}${n}`); }
    if (Math.random() < (isBoss ? 1 : 0.035 * (1 + (this.game.divine?.mods().luck || 0)))) {
      const tier = Math.min(4, Math.floor(level / 6) + (isBoss ? 1 : 0));
      const weapon = Math.random() < 0.5;
      const g = weapon ? makeGear('weapon', pick(Object.keys(WEAPON_TYPES)), tier) : makeGear('armor', pick(['head', 'chest', 'hands', 'feet', 'acc']), tier, { style: pick(ARMOR_STYLES) });
      this.addGear(g);
    }
    if (got.length) bus.emit('toast', { text: `Loot: ${got.join(' ')}` });
  }
}
export { ALCHEMY };
