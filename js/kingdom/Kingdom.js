import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { REGIONS, KINGDOM_KEYS } from '../world/Regions.js';
import { RANDOM_NAMES, HAIR_COLORS, ARMOR_COLORS } from '../character/CharacterData.js';
import { ITEMS } from '../economy/Items.js';
import { pick, rand, randInt, clamp, TAU } from '../core/utils.js';

// ------------------------------------------------------------------------------------------------
// Governance data
// ------------------------------------------------------------------------------------------------
export const BUILD_TYPES = {
  keep: { name: 'Castle Keep', icon: '🏰', cost: { gold: 0 }, maxL: 3, hp: 4000, desc: 'Seat of power. +20 housing/level, +1 squad/level. If it falls, the siege is lost.' },
  throneHall: { name: 'Throne Hall', icon: '👑', cost: { gold: 0 }, maxL: 1, hp: 2000, desc: 'Where you govern. Ministers attend court here.' },
  walls: { name: 'Stone Walls', icon: '🧱', cost: { gold: 800, stone: 30, wood: 10 }, maxL: 3, hp: 3000, desc: 'Encircle the realm. Blocks invaders and gives +12% siege defence/level.' },
  house: { name: 'Houses', icon: '🏠', cost: { gold: 200, wood: 10 }, maxL: 3, hp: 600, desc: '+15 housing per level. More citizens → more taxes.' },
  farm: { name: 'Farm', icon: '🌾', cost: { gold: 250, wood: 12 }, maxL: 3, hp: 500, desc: '+14 food per day per level.' },
  mine: { name: 'Mine', icon: '⛏', cost: { gold: 400, wood: 15 }, maxL: 3, hp: 700, desc: 'Daily ore & stone delivered to your bag. Lv3 yields mithril.' },
  market: { name: 'Market', icon: '🏪', cost: { gold: 600, wood: 20, stone: 10 }, maxL: 3, hp: 700, desc: '+30 gold/day per level and better merchant prices.' },
  blacksmith: { name: 'Blacksmith Forge', icon: '⚒', cost: { gold: 700, iron_ore: 10, stone: 10 }, maxL: 3, hp: 800, desc: 'Forge & refine gear here. +6% refine success per level.' },
  alchemyLab: { name: 'Alchemy Lab', icon: '⚗', cost: { gold: 600, wood: 10, moonleaf: 4 }, maxL: 3, hp: 600, desc: 'Brew potions here. Produces free potions daily.' },
  barracks: { name: 'Barracks', icon: '⚔', cost: { gold: 900, stone: 20, wood: 20 }, maxL: 3, hp: 1200, desc: '+2 squad capacity per level, stronger recruits.' },
  archerTower: { name: 'Archer Tower', icon: '🏹', cost: { gold: 500, stone: 15, wood: 10 }, maxL: 3, hp: 1000, tower: { range: 38, dmg: 26, rate: 1.1, el: 'wind' }, desc: 'Defensive tower that rains arrows on invaders.' },
  arcaneTower: { name: 'Arcane Tower', icon: '🔮', cost: { gold: 1200, stone: 20, spirit_essence: 2 }, maxL: 3, hp: 1100, tower: { range: 44, dmg: 55, rate: 2.0, el: 'plasma' }, desc: 'Magic tower: blasts invaders and adds +4 research/day per level.' },
};
export const EDICTS = {
  magic: { name: 'Magic Research Boost', icon: '🔮', desc: '+12 research/day, +10% skill damage for you.', upkeep: 25, morale: 0 },
  conscription: { name: 'Military Conscription', icon: '🛡', desc: 'Army strength +50%, squad upkeep free.', upkeep: 0, morale: -4 },
  trade: { name: 'Trade Boom', icon: '💰', desc: '+40% income, merchants give -15% prices.', upkeep: 0, morale: -1 },
  freepass: { name: 'Free Adventurer Pass', icon: '🎫', desc: '+50% guild points from quests.', upkeep: 20, morale: 2 },
  festival: { name: 'Harvest Festival', icon: '🎉', desc: '+6 morale/day, costs extra food.', upkeep: 30, morale: 6, food: -12 },
  martial: { name: 'Martial Law', icon: '⚖', desc: '+30% siege defence, unrest cannot occur.', upkeep: 10, morale: -5 },
  academy: { name: 'Royal Academy', icon: '🎓', desc: '+20% XP for you and your companions.', upkeep: 35, morale: 1 },
  blessing: { name: 'Holy Blessing', icon: '✨', desc: 'You regenerate 1% HP/s in your domain; +2 morale.', upkeep: 15, morale: 2 },
  borders: { name: 'Open Borders', icon: '🌍', desc: 'Faster population growth, +1 relations/day with all.', upkeep: 0, morale: 1 },
  tithe: { name: 'Iron Tithe', icon: '⛓', desc: 'Mines & ore nodes yield double.', upkeep: 0, morale: -3 },
};
export const MINISTER_ROLES = {
  chancellor: { name: 'Chancellor', stat: 'finance', desc: '+6% income per skill point' },
  marshal: { name: 'Marshal-General', stat: 'military', desc: '+10% army & squad power per point; leads troops' },
  archmage: { name: 'Court Archmage', stat: 'magic', desc: '+2 research/day & +1% skill dmg per point' },
  spymaster: { name: 'Spymaster', stat: 'intrigue', desc: '+0.6 relations/day per point; earlier siege warnings' },
  steward: { name: 'Royal Steward', stat: 'stewardship', desc: '+0.6 morale/day & +2 food per point' },
};
const TRAITS = ['Honest', 'Ambitious', 'Brilliant', 'Loyal', 'Greedy', 'Cunning', 'Pious', 'Veteran', 'Charismatic', 'Eccentric'];
export const DIPLO_STATUS = { neutral: 'Neutral', treaty: 'Trade Treaty', alliance: 'Alliance', war: 'At War' };
export const PLOTS = [
  [0, -12, 'keep'], [-34, -16, 'throneHall'],
  [30, -14], [-14, 22], [16, 26], [42, 18], [-44, 22], [-26, 48], [4, 54], [34, 48], [58, -4], [-60, -6],
  [54, -40], [-58, -44], [22, -50], [-20, -54], [70, 30], [-70, 30], [0, 80], [72, -70],
];

export class Kingdom {
  constructor(game) {
    this.game = game;
    const s = game.state;
    if (!s.kingdom) s.kingdom = {
      founded: false, name: 'Sovereign Kingdom', treasury: 0, taxRate: 0.15, morale: 70, food: 120, research: 0, population: 0,
      edicts: [], ministers: {}, candidates: [], relations: { aurelia: 20, sylvanor: 5, valkorath: 5, netheris: -100 },
      status: { aurelia: 'neutral', sylvanor: 'neutral', valkorath: 'neutral', netheris: 'war' }, structures: [], squads: [], day: 0, dayT: 40, siegeT: 720, log: [],
    };
    this.d = s.kingdom;
    this.objs = new Map(); // plot -> placed object
    this.wallObjs = [];
    this.lastIncome = 0; this.lastUpkeep = 0;
  }
  get founded() { return this.d.founded; }
  get center() { const F = REGIONS.frontier; return { x: F.x, z: F.z }; }
  get population() { return Math.round(this.d.population); }
  get income() { return this.lastIncome; }
  get buildings() { return [...this.objs.values()].map((o) => ({ x: o.x, z: o.z, def: { w: o.def.w || 8 } })); }
  edictActive(k) { return this.d.founded && this.d.edicts.includes(k); }
  level(type) { return this.d.structures.filter((s) => s.type === type).reduce((m, s) => Math.max(m, s.level), 0); }
  count(type) { return this.d.structures.filter((s) => s.type === type && !s.ruined).length; }
  sumLevel(type) { return this.d.structures.filter((s) => s.type === type && !s.ruined).reduce((m, s) => m + s.level, 0); }
  minister(role) { return this.d.candidates.find((c) => c.id === this.d.ministers[role]); }
  ministerSkill(role) { const m = this.minister(role); return m ? m.skills[MINISTER_ROLES[role].stat] : 0; }
  log(t) { this.d.log.unshift(`Day ${this.d.day}: ${t}`); this.d.log.length = Math.min(this.d.log.length, 30); }
  edictSlots() { return 1 + this.level('keep'); }

  // ------------------------------------------------------------------ world setup
  setupFrontier(F) {
    const wb = this.game.builder;
    const y = this.game.terrain.getHeight(F.x, F.z);
    this.bannerObj = wb.place('banner', F.x, F.z + 20, 0, { noCollide: true, color: 0x6a2aa0 });
    this.game.world.interactables.push({
      pos: new THREE.Vector3(F.x, y, F.z + 20), r: 5, label: 'Sovereign Banner', kind: 'banner',
      action: () => this.founded ? this.game.ui.openKingdom() : this.game.ui.dialog.found(),
    });
    if (this.founded) this.rebuildAll();
  }
  found(name) {
    const g = this.game;
    if (this.founded) return;
    const cost = 1000;
    if (!g.state.creative && g.state.progress.gold < cost) { bus.emit('toast', { text: `Founding a kingdom costs ${cost} gold.` }); return false; }
    if (!g.state.creative) g.state.progress.gold -= cost;
    const d = this.d;
    d.founded = true; d.name = name || `Kingdom of ${g.player.name}`; d.treasury = 1500; d.population = 20; d.day = 1; d.siegeT = 600;
    d.structures = [{ plot: 0, type: 'keep', level: 1 }, { plot: 1, type: 'throneHall', level: 1 }, { plot: 2, type: 'house', level: 1 }, { plot: 3, type: 'farm', level: 1 }, { plot: 4, type: 'house', level: 1 }];
    for (const s of d.structures) s.hp = this.maxHp(s);
    d.candidates = Array.from({ length: 8 }, () => this.makeCandidate());
    this.rebuildAll();
    this.log(`${d.name} was founded by ${g.player.name}!`);
    g.fx.pillar(new THREE.Vector3(this.center.x, g.terrain.getHeight(this.center.x, this.center.z), this.center.z), 0xffd36a, 6, 80, 2);
    g.rig.addShake(0.5);
    g.audio.play('levelup');
    bus.emit('toast', { text: `👑 ${d.name} is born! Visit the Throne Hall (or press U) to govern.`, cls: 'levelup' });
    g.save();
    return true;
  }
  makeCandidate() {
    const skills = { finance: randInt(1, 3), military: randInt(1, 3), magic: randInt(1, 3), intrigue: randInt(1, 3), stewardship: randInt(1, 3) };
    const best = pick(Object.keys(skills)); skills[best] = randInt(3, 5);
    return { id: 'm' + Math.random().toString(36).slice(2, 8), name: `${pick(['Lord', 'Lady', 'Sir', 'Dame', 'Magister', 'Baron'])} ${pick(RANDOM_NAMES)}`, trait: pick(TRAITS), skills, salary: 10 + Object.values(skills).reduce((a, b) => a + b, 0) * 3, hair: pick(HAIR_COLORS), armor: pick(ARMOR_COLORS) };
  }
  plotPos(i) { const [dx, dz] = PLOTS[i]; return { x: this.center.x + dx, z: this.center.z + dz }; }
  maxHp(s) { return BUILD_TYPES[s.type].hp * (0.6 + s.level * 0.4); }
  rebuildAll() {
    for (const o of this.objs.values()) this.removeObj(o);
    this.objs.clear();
    for (const s of this.d.structures) this.spawnStructure(s);
    this.spawnWalls();
    this.bannerObj && (this.bannerObj.group.visible = !this.founded);
  }
  removeObj(o) { this.game.renderer.scene.remove(o.group); if (o.collider) { o.collider.minX = o.collider.maxX = 1e9; } }
  spawnStructure(s) {
    if (s.type === 'walls') return;
    const p = this.plotPos(s.plot);
    const wb = this.game.builder;
    const typeMap = { keep: 'keep', house: s.level >= 3 ? 'manor' : 'house', throneHall: 'throneHall' };
    const t = typeMap[s.type] || s.type;
    const yaw = Math.atan2(this.center.x - p.x, this.center.z - p.z) + (s.type === 'keep' ? Math.PI : 0);
    const scale = s.type === 'keep' ? 0.8 + s.level * 0.2 : s.type === 'throneHall' ? 0.75 : 1;
    const o = wb.place(t, p.x, p.z, s.type === 'throneHall' ? Math.PI / 2 : yaw, { level: s.level, scale, seed: s.plot * 31 + s.level, noCollide: s.type === 'throneHall', sink: s.type === 'throneHall' ? 0 : 0.3 });
    o.structure = s;
    if (s.type === 'throneHall') {
      const thr = { x: o.x - 15 * 0.75, z: o.z, y: o.y + 3.4 * 0.75 };
      this.throne = thr;
      if (!this._throneI) {
        this._throneI = { pos: new THREE.Vector3(thr.x, thr.y, thr.z), r: 6, label: 'Sit on the Throne: Govern Kingdom', kind: 'throne', action: () => this.game.ui.openKingdom() };
        this.game.world.interactables.push(this._throneI);
      } else this._throneI.pos.set(thr.x, thr.y, thr.z);
      this.game.world.platforms.push({ minX: o.x - 14 * 0.75, maxX: o.x + 14 * 0.75, minZ: o.z - 10 * 0.75, maxZ: o.z + 10 * 0.75, y: o.y + 0.75 });
    }
    if (s.ruined) o.group.scale.y *= 0.35;
    this.objs.set(s.plot, o);
    return o;
  }
  spawnWalls() {
    for (const w of this.wallObjs) this.removeObj(w);
    this.wallObjs = [];
    const s = this.d.structures.find((x) => x.type === 'walls');
    if (!s) return;
    const col = [0xb8b0a8, 0xc8c4bc, 0xe8e4dc][s.level - 1];
    const R = 100;
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * TAU;
      if (Math.abs(Math.sin(a) - 1) < 0.02) continue;
      const o = this.game.builder.place(i === 7 ? 'gate' : 'wallSeg', this.center.x + Math.cos(a) * R, this.center.z + Math.sin(a) * R, -a + Math.PI / 2, { color: col, noCollide: i === 7, scale: 0.9 + s.level * 0.1 });
      o.structure = s;
      this.wallObjs.push(o);
    }
  }
  // ------------------------------------------------------------------ construction
  buildCost(type, level) { const base = BUILD_TYPES[type].cost; const m = level <= 1 ? 1 : level * 1.6; const c = {}; for (const [k, v] of Object.entries(base)) c[k] = Math.round(v * m); return c; }
  payTreasury(cost) {
    const g = this.game, inv = g.inventory;
    if (g.state.creative && g.state.creativeOpts.infinite) return true;
    const gold = cost.gold || 0;
    if (this.d.treasury < gold) { bus.emit('toast', { text: `Treasury needs ${gold} gold (has ${Math.floor(this.d.treasury)}). Deposit gold in the Overview tab.` }); return false; }
    const mats = { ...cost }; delete mats.gold;
    if (!inv.canAfford(mats)) { bus.emit('toast', { text: `Missing materials: ${inv.costText(mats)}` }); return false; }
    inv.pay(mats); this.d.treasury -= gold;
    return true;
  }
  build(plot, type) {
    if (type === 'walls') {
      if (this.d.structures.some((s) => s.type === 'walls')) return;
      if (!this.payTreasury(this.buildCost('walls', 1))) return;
      const s = { plot: -1, type: 'walls', level: 1 }; s.hp = this.maxHp(s); this.d.structures.push(s);
      this.spawnWalls(); this.afterBuild(`Stone Walls raised around the realm.`);
      return;
    }
    if (this.d.structures.some((s) => s.plot === plot)) return;
    if (!this.payTreasury(this.buildCost(type, 1))) return;
    const s = { plot, type, level: 1 }; s.hp = this.maxHp(s);
    this.d.structures.push(s);
    this.spawnStructure(s);
    this.afterBuild(`${BUILD_TYPES[type].name} constructed.`, plot);
  }
  upgrade(s) {
    const B = BUILD_TYPES[s.type];
    if (s.level >= B.maxL) return;
    if (s.type !== 'keep' && s.level >= this.level('keep') + 1) { bus.emit('toast', { text: 'Upgrade your Castle Keep first.' }); return; }
    if (!this.payTreasury(this.buildCost(s.type, s.level + 1))) return;
    s.level++; s.hp = this.maxHp(s); s.ruined = false;
    if (s.type === 'walls') this.spawnWalls();
    else { const o = this.objs.get(s.plot); if (o) this.removeObj(o); this.spawnStructure(s); }
    this.afterBuild(`${B.name} upgraded to Lv.${s.level}.`, s.plot);
  }
  repair(s) {
    const c = this.buildCost(s.type, s.level); const cost = { gold: Math.round((c.gold || 100) * 0.3) };
    if (!this.payTreasury(cost)) return;
    s.ruined = false; s.hp = this.maxHp(s);
    if (s.type === 'walls') this.spawnWalls(); else { const o = this.objs.get(s.plot); if (o) this.removeObj(o); this.spawnStructure(s); }
    this.afterBuild(`${BUILD_TYPES[s.type].name} repaired.`, s.plot);
  }
  demolish(s) {
    if (s.type === 'keep' || s.type === 'throneHall') return;
    this.d.structures = this.d.structures.filter((x) => x !== s);
    if (s.type === 'walls') this.spawnWalls(); else { const o = this.objs.get(s.plot); if (o) this.removeObj(o); this.objs.delete(s.plot); }
    bus.emit('kingdom:changed');
  }
  afterBuild(msg, plot) {
    this.log(msg);
    const p = plot !== undefined && plot >= 0 ? this.plotPos(plot) : this.center;
    const y = this.game.terrain.getHeight(p.x, p.z);
    this.game.fx.ring(new THREE.Vector3(p.x, y, p.z), 0xffd36a, 12, 0.8);
    this.game.particles.burst({ pos: new THREE.Vector3(p.x, y + 2, p.z), count: 30, color: 0xc0a080, speed: 6, up: 4, life: 1, size: 1, additive: false, shape: 4 });
    this.game.audio.play('levelup');
    bus.emit('toast', { text: `🏗 ${msg}` });
    bus.emit('kingdom:changed');
  }
  // ------------------------------------------------------------------ edicts / ministers / taxes
  toggleEdict(k) {
    const e = this.d.edicts;
    if (e.includes(k)) { this.d.edicts = e.filter((x) => x !== k); this.log(`Edict repealed: ${EDICTS[k].name}`); }
    else { if (e.length >= this.edictSlots()) { bus.emit('toast', { text: `Only ${this.edictSlots()} edicts allowed (upgrade the Keep).` }); return; } e.push(k); this.log(`Royal Edict proclaimed: ${EDICTS[k].name}`); bus.emit('toast', { text: `📜 Edict: ${EDICTS[k].name}` }); }
    bus.emit('kingdom:changed');
  }
  appoint(role, id) {
    for (const r of Object.keys(this.d.ministers)) if (this.d.ministers[r] === id) delete this.d.ministers[r];
    if (id) { this.d.ministers[role] = id; const m = this.minister(role); this.log(`${m.name} appointed ${MINISTER_ROLES[role].name}.`); bus.emit('toast', { text: `🎖 ${m.name} is now ${MINISTER_ROLES[role].name}` }); }
    else delete this.d.ministers[role];
    bus.emit('kingdom:changed');
  }
  setTax(v) { this.d.taxRate = clamp(v, 0, 0.5); }
  deposit(n) { const g = this.game; n = Math.min(n, g.state.progress.gold); g.state.progress.gold -= n; this.d.treasury += n; g.audio.play('coin'); }
  withdraw(n) { n = Math.min(n, this.d.treasury); this.d.treasury -= n; this.game.state.progress.gold += n; this.game.audio.play('coin'); }
  // ------------------------------------------------------------------ diplomacy
  diplo(k, action) {
    const d = this.d, R = REGIONS[k];
    const st = d.status[k], rel = d.relations[k];
    switch (action) {
      case 'gift':
        if (this.d.treasury < 500 && !this.game.state.creative) { bus.emit('toast', { text: 'A royal gift costs 500 treasury gold.' }); return; }
        if (!this.game.state.creative) this.d.treasury -= 500;
        d.relations[k] = Math.min(100, rel + (k === 'netheris' ? 6 : 15));
        this.log(`Sent gifts to ${R.ruler}.`); break;
      case 'treaty':
        if (st === 'war' || rel < 25) { bus.emit('toast', { text: `${R.short} refuses (requires relations ≥ 25, not at war).` }); return; }
        d.status[k] = 'treaty'; this.log(`Trade Treaty signed with ${R.name}.`); break;
      case 'alliance':
        if (st !== 'treaty' || rel < 60) { bus.emit('toast', { text: `${R.short} requires a Trade Treaty and relations ≥ 60.` }); return; }
        d.status[k] = 'alliance'; this.log(`Grand Alliance formed with ${R.name}!`); break;
      case 'war':
        d.status[k] = 'war'; d.relations[k] = Math.min(-50, rel - 60);
        this.log(`WAR declared on ${R.name}!`);
        bus.emit('toast', { text: `⚔ You declared war on ${R.name}! Their troops will attack.`, cls: 'levelup' });
        d.siegeT = Math.min(d.siegeT, 180);
        break;
      case 'peace':
        if (rel < -60 && !this.game.state.creative) { bus.emit('toast', { text: `${R.ruler} will not hear of peace yet (relations too low — send gifts).` }); return; }
        d.status[k] = 'neutral'; this.log(`Peace made with ${R.name}.`); break;
      default: break;
    }
    this.game.audio.play('ui');
    bus.emit('kingdom:changed');
  }
  isAtWar(k) { return this.d.status[k] === 'war'; }
  allies() { return KINGDOM_KEYS.filter((k) => this.d.status[k] === 'alliance'); }
  bonuses() {
    const d = this.d;
    if (!d.founded) return { skillDmg: 0, xp: 0, regen: 0, merchant: 0 };
    return {
      skillDmg: Math.min(0.3, d.research / 1000) + (this.edictActive('magic') ? 0.1 : 0) + this.ministerSkill('archmage') * 0.01,
      xp: this.edictActive('academy') ? 0.2 : 0,
      regen: this.edictActive('blessing') ? 0.01 : 0,
      merchant: (this.edictActive('trade') ? 0.15 : 0) + this.sumLevel('market') * 0.03,
      defense: this.sumLevel('walls') * 0.12 + (this.edictActive('martial') ? 0.3 : 0),
      refine: this.level('blacksmith') * 0.06,
    };
  }
  armyStrength() {
    const base = this.d.squads.length * 40 + this.sumLevel('barracks') * 15 + this.sumLevel('archerTower') * 10 + this.sumLevel('arcaneTower') * 15;
    return Math.round(base * (this.edictActive('conscription') ? 1.5 : 1) * (1 + this.ministerSkill('marshal') * 0.1));
  }
  // ------------------------------------------------------------------ daily simulation
  dayTick() {
    const d = this.d, g = this.game;
    d.day++;
    const housing = 10 + this.sumLevel('keep') * 20 + this.sumLevel('house') * 15;
    const growth = (this.edictActive('borders') ? 0.18 : 0.1) * (d.morale / 80);
    d.population += (housing - d.population) * growth;
    const food = 10 + this.sumLevel('farm') * 14 + this.ministerSkill('steward') * 2 + (EDICTS.festival.food && this.edictActive('festival') ? EDICTS.festival.food : 0);
    d.food += food - d.population * 0.5;
    let morale = (0.18 - d.taxRate) * 30 + this.ministerSkill('steward') * 0.6;
    if (d.food < 0) { d.food = 0; morale -= 6; this.log('Food shortage! Citizens are hungry.'); }
    else morale += 0.5;
    for (const e of d.edicts) morale += EDICTS[e].morale;
    d.morale = clamp(d.morale + morale, 0, 100);
    let income = d.population * d.taxRate * 4 + this.sumLevel('market') * 30 + KINGDOM_KEYS.filter((k) => d.status[k] === 'treaty' || d.status[k] === 'alliance').length * 30;
    income *= 1 + this.ministerSkill('chancellor') * 0.06 + (this.edictActive('trade') ? 0.4 : 0) + (g.divine?.mods().income || 0);
    if (d.morale < 25 && !this.edictActive('martial')) { income *= 0.5; this.log('Unrest! Low morale halves tax income.'); }
    let upkeep = d.squads.length * (this.edictActive('conscription') ? 0 : 12);
    for (const e of d.edicts) upkeep += EDICTS[e].upkeep;
    for (const r of Object.keys(d.ministers)) upkeep += this.minister(r)?.salary || 0;
    this.lastIncome = Math.round(income); this.lastUpkeep = Math.round(upkeep);
    d.treasury += income - upkeep;
    if (d.treasury < 0) { d.morale -= 5; this.log('The treasury is in debt! Morale falls.'); }
    d.research += this.sumLevel('arcaneTower') * 4 + this.ministerSkill('archmage') * 2 + (this.edictActive('magic') ? 12 : 0);
    // production delivered to your bag
    const mineL = this.sumLevel('mine');
    if (mineL) { const mul = this.edictActive('tithe') ? 2 : 1; g.inventory.add('iron_ore', 2 * mineL * mul, true); g.inventory.add('stone', 3 * mineL * mul, true); if (this.level('mine') >= 3) g.inventory.add('mithril_ore', mul, true); }
    const labL = this.sumLevel('alchemyLab'); if (labL) g.inventory.add(pick(['potion_hp', 'potion_mp', 'hi_potion']), labL, true);
    // diplomacy drift & events
    for (const k of KINGDOM_KEYS) {
      const base = k === 'netheris' ? -80 : 10;
      d.relations[k] += (base - d.relations[k]) * 0.02 + this.ministerSkill('spymaster') * 0.6 + (this.edictActive('borders') ? 1 : 0) + (d.status[k] === 'treaty' ? 0.5 : d.status[k] === 'alliance' ? 1 : 0);
      d.relations[k] = clamp(d.relations[k], -100, 100);
      if (d.status[k] !== 'war' && d.relations[k] < -70 && Math.random() < 0.15) { d.status[k] = 'war'; this.log(`${REGIONS[k].name} has DECLARED WAR on you!`); bus.emit('toast', { text: `⚔ ${REGIONS[k].name} declared war on ${d.name}!`, cls: 'levelup' }); }
    }
    if (Math.random() < 0.25) {
      const k = pick(['aurelia', 'sylvanor', 'valkorath']);
      if (d.status[k] === 'neutral' && d.relations[k] > 30) { this.log(`${REGIONS[k].ruler} proposes closer ties. (Relations +5)`); d.relations[k] += 5; }
    }
    // respawn fallen soldiers
    this.game.military?.dayTick();
    bus.emit('toast', { text: `🏰 ${d.name} — Day ${d.day}: +${this.lastIncome} / -${this.lastUpkeep} gold · Morale ${Math.round(d.morale)}% · Pop ${this.population}` });
    bus.emit('kingdom:changed');
  }
  update(dt) {
    if (!this.d.founded) return;
    this.d.dayT -= dt;
    if (this.d.dayT <= 0) { this.d.dayT = 40; this.dayTick(); }
    const pl = this.game.player;
    const b = this.bonuses();
    if (b.regen && Math.hypot(pl.pos.x - this.center.x, pl.pos.z - this.center.z) < 110) pl.heal(pl.maxHp * b.regen * dt, true);
  }
  inDomain(x, z) { return this.d.founded && Math.hypot(x - this.center.x, z - this.center.z) < 110; }
}
void ITEMS; void rand;
