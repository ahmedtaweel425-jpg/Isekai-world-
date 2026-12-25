import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { mulberry32 } from '../core/utils.js';
import { NPC } from './Allies.js';
import { REGIONS, VILLAGES } from './Regions.js';
import { ENEMY_TYPES } from './Enemy.js';
import { ITEMS, randomGear } from '../economy/Items.js';
import { buildTown, NEW_TYPES, NOBLE_HOUSES, findSpot, townPlans } from './Townscape.js';

// ================================================================================================
// Every building in every town gets a name, an owner and a role. Walking up to one shows its
// nameplate; its door (or its owner) opens a conversation with services, a friendship meter and
// a bespoke multi-step quest. Owners appear in person near their doors with a daily routine.
// ================================================================================================
const FIRST = ['Mira', 'Aldous', 'Bram', 'Celia', 'Dorian', 'Elsa', 'Finn', 'Greta', 'Hugo', 'Isolde', 'Jorah', 'Kara', 'Leof', 'Maren', 'Nils', 'Orla', 'Piet', 'Quinn', 'Rosalind', 'Soren', 'Tilda', 'Ulric', 'Vesna', 'Wren', 'Yara', 'Zeke', 'Hikari', 'Ren', 'Sakura', 'Takeshi', 'Yuki', 'Aiko', 'Kaede', 'Riku'];
const TRADES = ['Cobbler', 'Weaver', 'Potter', 'Glassblower', 'Tanner', 'Candlemaker', 'Jeweler', 'Bookbinder', 'Cooper', 'Carpenter', 'Clockmaker', 'Dyer', 'Baker', 'Brewer', 'Mason'];
const SUR = { aurelia: ['Thorne', 'Ashford', 'Brightwater', 'Hale', 'Marlowe', 'Penrose', 'Whitlock', 'Kestrel', 'Lowell', 'Rowntree', 'Vance', 'Holloway', 'Sterling', 'Quill', 'Fairchild', 'Dunmore', 'Everly', 'Graves'], sylvanor: ['Leafsong', 'Moonbrook', 'Silverbough', 'Dawnpetal', 'Fernwhisper'], valkorath: ['Ironfist', 'Coalbeard', 'Stonehammer', 'Emberforge', 'Deepdelver'], netheris: ['Nightshade', 'Grimm', 'Vex', 'Ashveil', 'Duskbane'], frontier: ['Redfield', 'Oakheart', 'Plowright'], wilds: ['Millbrook', 'Hearth', 'Fairwind', 'Tanner', 'Cobb'], dragon: ['Stormcrest', 'Galewing', 'Saltmane'], calamity: ['Wrecker', 'Vinecutter', 'Ruinseeker'] };
const INNS = ['The Prancing Wyvern', 'The Drunken Slime', 'Golden Griffin Inn', 'The Moonlit Tankard', 'The Sleeping Dragon', 'The Hero\'s Rest', 'The Wandering Goblin', 'The Rusty Halberd', 'Starfall Lodge', 'The Salty Kraken', 'The Last Lantern'];
const WARES = ['Fruit', 'Spice', 'Fish', 'Bread', 'Trinket', 'Herb', 'Cheese', 'Silk'];
// type → [building-name pattern, role, service]
const TYPES = {
  house: ['{S} Cottage', 'Homeowner'], cottage: ['{S} Cottage', 'Homeowner'], manor: ['{S} Manor', 'Landowner'],
  stall: ['{F}\'s {W} Stall', '{W} Merchant', 'shop'], market: ['{T} Market Hall', 'Market Warden', 'shop'],
  blacksmith: ['{S} Forge', 'Master Blacksmith', 'forge'], forge: ['{S} Iron Forge', 'Master Blacksmith', 'forge'], alchemyLab: ['{F}\'s Apothecary', 'Alchemist', 'alchemy'],
  scrollShop: ['{S} Scrolls & Staves', 'Scroll Merchant', 'shop'], tailor: ['{F}\'s Armor & Tailor Boutique', 'Tailor', 'shop'], auction: ['Grand Auction House of {T}', 'Auctioneer', 'auction'],
  stables: ['Royal Stables & Airship Dock', 'Stablemaster & Sky Captain', 'stables'], inn: ['{I}', 'Innkeeper', 'inn'],
  guildhq: ['Adventurer\'s Guild Hall', 'Guild Master', 'guild'], tower: ['Arcane Tower of {T}', 'Court Magus'], castle: ['Royal Castle of {T}', 'Royal Seat', 'royal'],
  throneHall: ['Royal Throne Hall', 'Royal Seat', 'royal'], dwarfHall: ['Dwarven Hall of {T}', 'Hall Thane'], citadel: ['Obsidian Citadel', 'Demon Castellan'],
  spiritTree: ['Spirit World-Tree', 'Tree Warden'], fortress: ['Warrior Fortress', 'Fortress Captain'], obsidianTower: ['Obsidian Spire', 'Spire Keeper'],
  citizen_home: ['{S} House', 'Townsfolk'], workshop: ['{S} Workshop', 'Artisan', 'shop'], noble_house: ['{S} Townhouse', 'Lesser Noble'],
  royal_hall: ['Royal Hall of {T}', 'Royal Steward'], royal_keep: ['Royal Keep of {T}', 'Keep Castellan'],
  windmill: ['{S} Windmill', 'Miller'], barracks: ['{T} Barracks', 'Garrison Sergeant'], estate: ['{H} Estate', 'Noble'], alchemy: ['{F}\'s Apothecary', 'Alchemist', 'alchemy'],
};
const LOOK = {
  'Master Blacksmith': { armor: 'leather', armorColor: '#3a2a22', bulk: 1.25, weapon: 'axe' }, Alchemist: { armor: 'robe', armorColor: '#3a6a5a', weapon: 'staff' },
  'Scroll Merchant': { armor: 'robe', armorColor: '#4a2a8a', weapon: 'staff', hairStyle: 'long' }, Tailor: { armor: 'casual', armorColor: '#a01850', cape: 'short', capeColor: '#ffd36a' },
  Auctioneer: { armor: 'holy', armorColor: '#2a2a34', trimColor: '#ffd36a', cape: 'long', capeColor: '#8a1c3c' }, Innkeeper: { armor: 'casual', armorColor: '#8a6a2a', bulk: 1.15 },
  'Stablemaster & Sky Captain': { armor: 'leather', armorColor: '#5a3a2a', cape: 'short', capeColor: '#2a4ab0' }, Guard: { armor: 'knight', armorColor: '#a0a8b8', weapon: 'spear', cape: 'short', capeColor: '#2a4ab0' },
  Noble: { armor: 'holy', cape: 'long', weapon: 'sword' },
};
const KILL = { aurelia: ['slime', 'goblin', 'wolf'], wilds: ['goblin', 'wolf', 'orc'], frontier: ['wolf', 'orc', 'goblin'], sylvanor: ['wolf', 'griffin', 'darkmage'], valkorath: ['orc', 'golem', 'wyvern'], netheris: ['imp', 'demon_soldier', 'skeleton'], dragon: ['wyvern', 'griffin'], calamity: ['golem', 'orc', 'wyvern'] };
const ORE = { valkorath: ['adamantite', 'mithril_ore'], sylvanor: ['mithril_ore'], dragon: ['mithril_ore'], calamity: ['adamantite'], default: ['iron_ore'] };
const HEIRLOOMS = ['grandmother\'s silver locket', 'family signet ring', 'lost wedding tiara', 'ancestral rapier', 'enchanted music box', 'sealed family grimoire', 'jade dragon figurine'];
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const fill = (s, o) => s.replace('{S}', o.S).replace('{F}', o.F).replace('{W}', o.W).replace('{T}', o.T).replace('{I}', o.I).replace('{H}', o.H);

export class Residents {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    const d = exp.d; d.res = d.res || { friend: {}, q: {}, done: {}, disc: 0, clues: 0, chat: {} };
    this.d = d.res;
    this.records = []; this.byId = new Map(); this.spawned = new Map(); this.smoke = []; this.rt = new Map();
    this.towns = [...Object.values(REGIONS).map((R) => ({ name: R.short || R.name, region: R.key, x: R.x, z: R.z })), ...VILLAGES.map((V) => ({ name: V.name, region: 'wilds', x: V.x, z: V.z })), { name: 'Stormwatch', region: 'dragon', x: 1880, z: -120 }, { name: 'Wreckers\' Landing', region: 'calamity', x: -120, z: 1640 }];
    this.buildTowns();
    this.register();
    this.adoptMerchants();
    this.plate = document.createElement('div'); this.plate.className = 'building-plate'; document.getElementById('ui-root').appendChild(this.plate);
    this.qEl = document.createElement('div'); this.qEl.className = 'rq-list';
    bus.on('kill', (e) => this.onKill(e));
    this.t = 0;
  }
  // ---------------------------------------------------------------------------------------------
  placeNew(type, x, z, yaw, seed, opts = {}) {
    const g = this.game, B = g.builder, def = NEW_TYPES[type];
    const res = buildTown(type, seed, opts);
    const y = B.ground(x, z, def.w * 0.7, def.d * 0.7, yaw) - 0.3;
    res.group.position.set(x, y, z); res.group.rotation.y = yaw;
    g.renderer.scene.add(res.group);
    const c = Math.cos(yaw), s = Math.sin(yaw), W = g.world;
    const box = (x0, x1, z0, z1) => { const pts = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]); W.colliders.addBox(Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))); };
    if (type === 'estate') box(-17, 17, -13, -3); else if (type === 'stables') box(-6, 6, -4.5, 4.5); else box(-def.w / 2 * 0.85, def.w / 2 * 0.85, -def.d / 2 * 0.85, def.d / 2 * 0.85);
    for (const p of res.smoke) this.smoke.push(p.clone().applyAxisAngle(V3(0, 1, 0), yaw).add(V3(x, y, z)));
    const p = { group: res.group, def, type, x, z, y, yaw, opts, newType: true };
    B.placed.push(p);
    return p;
  }
  buildTowns() {
    let seed = 9000;
    for (const P of townPlans()) for (const type of P.list) {
      const def = NEW_TYPES[type], spot = findSpot(this.game, P.x, P.z, P.rmin, P.rmax, def.w, def.d, seed++);
      if (spot) { const b = this.placeNew(type, spot.x, spot.z, spot.yaw, seed); b.town = P.town; b.region = P.region; if (type === 'stables') this.stables = b; }
    }
    // noble estates: Houses Vane, Lumina and Draven outside Aurelia's walls, regional lords near their capitals
    NOBLE_HOUSES.forEach((N, i) => {
      const R = REGIONS[N.region];
      const spot = findSpot(this.game, R.x, R.z, N.region === 'aurelia' ? 135 : 60, N.region === 'aurelia' ? 230 : 160, 34, 30, 7000 + i * 31);
      if (!spot) return;
      const b = this.placeNew('estate', spot.x, spot.z, spot.yaw, 7000 + i, { house: N.house });
      b.noble = N; b.town = R.short || R.name; b.region = N.region;
    });
    if (!this.stables) {   // the walled city is full: the Airship Dock stands just outside it (last, so nobody's address changes)
      const R = REGIONS.aurelia, def = NEW_TYPES.stables; let spot = null;
      for (const [a, b] of [[132, 190], [190, 280]]) { spot = findSpot(this.game, R.x, R.z, a, b, def.w, def.d, 8123); if (spot) break; }
      if (spot) { const b = this.placeNew('stables', spot.x, spot.z, spot.yaw, 8123); b.town = 'Aurelia'; b.region = 'aurelia'; this.stables = b; }
    }
    if (this.stables) { const s = this.stables, c = Math.cos(s.yaw), sn = Math.sin(s.yaw); this.exp.voyage.airDock(V3(s.x + 10 * c - 2 * sn, s.y, s.z - 10 * sn - 2 * c), 'Aurelia Airship Dock'); }
  }
  townAt(x, z) { let best = null, bd = 170; for (const T of this.towns) { const d = Math.hypot(x - T.x, z - T.z); if (d < bd) { bd = d; best = T; } } return best; }
  register() {
    const K = this.game.kingdom;
    for (const p of this.game.builder.placed) {
      const T = TYPES[p.type]; if (!T) continue;
      if (K.inDomain?.(p.x, p.z) && !p.newType) continue;          // the player's own kingdom
      if (p.y > 300) continue;                                     // sky realm / pantheon
      const town = this.townAt(p.x, p.z), region = p.region || town?.region || 'wilds';
      const id = `${p.type}@${Math.round(p.x)},${Math.round(p.z)}`;
      const rng = mulberry32([...id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, 7));
      const pick = (a) => a[Math.floor(rng() * a.length)];
      const o = { F: pick(FIRST), S: pick(SUR[region] || SUR.wilds), W: pick(WARES), T: p.town || town?.name || 'the Wilds', I: pick(INNS), H: p.noble?.name || '' };
      let owner = `${o.F} ${o.S}`, role = fill(T[1], o);
      // no two buildings in a town share a name: fall back to trade / first-name variants
      let bname = fill(T[0], o);
      if (this._names?.has(bname)) { const tr = pick(TRADES); if (p.type === 'workshop') { bname = `${o.S} ${tr}'s Workshop`; role = tr; } else bname = `${o.F} ${o.S}'s ${bname.split(' ').slice(1).join(' ') || 'House'}`; }
      for (let k = 2; this._names?.has(bname); k++) bname = bname.replace(/( No\. \d+)?$/, ` No. ${k}`);
      (this._names ||= new Set()).add(bname);
      if (p.noble) { owner = p.noble.lord; role = p.noble.title; }
      else if (T[2] === 'royal') { const R = REGIONS[region]; owner = R?.ruler || 'The Crown'; }
      else if (p.type === 'guildhq') owner = `Guild Master ${o.F} ${o.S}`;
      const yaw = p.yaw || 0, half = (p.def?.d || 6) * (p.scale || 1) / 2;
      const door = V3(p.x + Math.sin(yaw) * (half + 1.6), 0, p.z + Math.cos(yaw) * (half + 1.6)); door.y = this.game.terrain.getHeight(door.x, door.z);
      const rec = { id, p, type: p.type, name: bname, owner, role, service: T[2] || null, region, town: p.town || town?.name || 'the Wilds', door, x: p.x, z: p.z, size: Math.max(p.def?.w || 6, p.def?.d || 6) * (p.scale || 1), noble: p.noble, rng: rng() };
      rec.quest = this.makeQuest(rec);
      this.records.push(rec); this.byId.set(id, rec);
      if (T[2] !== 'royal') this.game.world.interactables.push({ pos: door, r: 3.2, label: `Visit ${rec.name}`, kind: 'building', action: () => this.visit(rec) });
    }
  }
  // a stall's sign, nameplate and the merchant standing at it must agree: adopt nearby merchant NPCs
  adoptMerchants() {
    const used = new Set();
    for (const rec of this.records.filter((r) => r.type === 'stall' || r.type === 'market')) {
      let best = null, bd = 14;
      for (const e of this.game.world.entities) if (e.kind === 'npc' && e.role === 'merchant' && !used.has(e)) { const d = Math.hypot(e.pos.x - rec.x, e.pos.z - rec.z); if (d < bd) { bd = d; best = e; } }
      if (!best) continue;
      used.add(best);
      const owner = best.name.replace(/^Merchant\s+/, ''), first = owner.split(' ')[0];
      rec.owner = owner; rec.name = rec.name.replace(/^\S+'s/, `${first}'s`); rec.npc = best;
      best.custom = () => this.visit(rec);
    }
  }
  discount() { return Math.min(0.15, this.d.disc || 0); }

  // ---------------------------------------------------------------------------------------------
  // Quests
  makeQuest(rec) {
    if (rec.service === 'royal' || rec.service === 'guild') return null;
    const r = mulberry32(Math.floor(rec.rng * 1e9));
    const kinds = rec.noble ? ['heirloom', 'bandits', 'courier'] : rec.service === 'forge' ? ['ore', 'bandits'] : rec.service === 'stables' ? ['hunt', 'courier'] : ['hunt', 'bandits', 'ore', 'heirloom', 'courier'];
    const kind = kinds[Math.floor(r() * kinds.length)];
    const types = KILL[rec.region] || KILL.wilds;
    const Q = { kind, id: rec.id };
    if (kind === 'hunt') { Q.target = types[Math.floor(r() * types.length)]; Q.n = 4 + Math.floor(r() * 5); Q.title = `The ${ENEMY_TYPES[Q.target]?.name || Q.target} Problem`; Q.text = `${ENEMY_TYPES[Q.target]?.name || Q.target}s have been prowling the valleys near ${rec.town}. Hunt ${Q.n} of them and I'll make it worth your while.`; }
    if (kind === 'bandits') { Q.title = 'Bandits in the Hills'; Q.text = `A bandit gang has made camp in the hills outside ${rec.town} and keeps robbing my deliveries. Clear their camp — I'll mark it on your map.`; }
    if (kind === 'ore') { const L = ORE[rec.region] || ORE.default; Q.item = L[Math.floor(r() * L.length)]; Q.n = Q.item === 'iron_ore' ? 8 : 4; Q.title = `Ore for the ${rec.service === 'forge' ? 'Forge' : 'Workshop'}`; Q.text = `I need ${Q.n}× ${ITEMS[Q.item]?.name || Q.item} from the canyons and mines. Bring it to me and you'll get my best rate for life.`; }
    if (kind === 'heirloom') { Q.item = HEIRLOOMS[Math.floor(r() * HEIRLOOMS.length)]; Q.title = 'A Lost Heirloom'; Q.text = `Thieves stole my ${Q.item} and fled into the wilds. A monster now guards their stash. Please — recover it.`; }
    if (kind === 'courier') { Q.title = 'A Delicate Delivery'; Q.text = 'I have a sealed parcel that must reach a contact in another town — no questions asked. Deliver it in person.'; }
    return Q;
  }
  qs(rec) { return this.d.q[rec.id]; }
  accept(rec) {
    const g = this.game, Q = rec.quest, st = { step: 0, progress: 0 };
    if (Q.kind === 'bandits' || Q.kind === 'heirloom') { const at = this.wildSpot(rec, 140, 300); st.at = [Math.round(at.x), Math.round(at.z)]; }
    if (Q.kind === 'courier') { const others = this.records.filter((r) => r.town !== rec.town && r.service !== 'royal' && r.service !== 'guild' && Math.hypot(r.x - rec.x, r.z - rec.z) < 1400); const t = others[Math.floor(rec.rng * others.length)]; st.to = t?.id; }
    this.d.q[rec.id] = st;
    bus.emit('toast', { text: `📜 Quest accepted: ${Q.title}` });
    g.audio?.play('ui');
  }
  wildSpot(rec, rmin, rmax) {
    const T = this.game.terrain;
    for (let k = 0; k < 60; k++) { const a = Math.random() * 6.28, r = rmin + Math.random() * (rmax - rmin), x = rec.x + Math.cos(a) * r, z = rec.z + Math.sin(a) * r; if (T.getHeight(x, z) > 2 && !this.townAt(x, z)) return V3(x, 0, z); }
    return V3(rec.x + rmin, 0, rec.z);
  }
  stepText(rec) {
    const Q = rec.quest, st = this.qs(rec); if (!Q || !st) return '';
    if (st.step >= 1) return `Return to ${rec.owner} (${rec.town})`;
    if (Q.kind === 'hunt') return `Hunt ${ENEMY_TYPES[Q.target]?.name || Q.target}: ${st.progress}/${Q.n}`;
    if (Q.kind === 'bandits') return 'Clear the bandit camp (★ on map)';
    if (Q.kind === 'ore') return `Gather ${ITEMS[Q.item]?.name}: ${Math.min(Q.n, this.game.inventory.count(Q.item))}/${Q.n}`;
    if (Q.kind === 'heirloom') return `Recover the ${Q.item} (★ on map)`;
    if (Q.kind === 'courier') { const t = this.byId.get(st.to); return t ? `Deliver the parcel to ${t.owner} at ${t.name} (${t.town})` : 'Deliver the parcel'; }
    return '';
  }
  onKill(e) {
    for (const [id, st] of Object.entries(this.d.q)) {
      const rec = this.byId.get(id); if (!rec || st.step) continue;
      if (rec.quest.kind === 'hunt' && e?.type === rec.quest.target) { st.progress++; if (st.progress >= rec.quest.n) { st.step = 1; bus.emit('toast', { text: `✔ ${rec.quest.title}: hunt complete — return to ${rec.owner}.` }); } }
    }
  }
  targets() {
    const out = [];
    for (const [id, st] of Object.entries(this.d.q)) {
      const rec = this.byId.get(id); if (!rec) continue;
      if (st.step >= 1) out.push({ x: rec.x, z: rec.z });
      else if (st.at) out.push({ x: st.at[0], z: st.at[1] });
      else if (st.to) { const t = this.byId.get(st.to); if (t) out.push({ x: t.x, z: t.z }); }
    }
    return out;
  }
  reward(rec) {
    const g = this.game, pl = g.player, Q = rec.quest, lv = pl.level;
    const gold = Math.round((180 + lv * 55) * (rec.noble ? 2 : 1));
    pl.addGold(gold); pl.addXp(80 + lv * 30);
    this.d.friend[rec.id] = Math.min(100, (this.d.friend[rec.id] || 0) + 30);
    const lines = [`💰 ${gold} gold`, '💗 +30 friendship'];
    if (rec.service && ['shop', 'forge', 'alchemy', 'auction', 'inn', 'stables'].includes(rec.service) && this.d.disc < 0.15) { this.d.disc = +(this.d.disc + 0.03).toFixed(2); lines.push(`🏷 shop discount now ${Math.round(this.discount() * 100)}% everywhere`); }
    if (Q.kind === 'heirloom' || Q.kind === 'bandits' || rec.noble) { const gr = randomGear(Math.min(4, 1 + Math.floor(lv / 12))); g.inventory.addGear(gr, true); lines.push(`⚔ ${gr.name}`); }
    const K = g.kingdom; if (K?.d?.relations && K.d.relations[rec.region] !== undefined) { K.d.relations[rec.region] = Math.min(100, K.d.relations[rec.region] + 8); lines.push(`👑 +8 reputation with ${REGIONS[rec.region].short || rec.region}`); }
    if (rec.noble || Q.kind === 'heirloom') { this.d.clues = (this.d.clues || 0) + 1; lines.push(`🔮 Artifact Clue (${this.d.clues} found)`); }
    delete this.d.q[rec.id]; this.d.done[rec.id] = (this.d.done[rec.id] || 0) + 1;
    rec.quest = this.makeQuest({ ...rec, rng: (rec.rng * 7.31) % 1 });   // they'll have a new request next time
    g.fx.pillar(pl.pos, 0xffd36a, 1.4, 20, 1); g.audio?.play('levelup');
    return lines;
  }

  // ---------------------------------------------------------------------------------------------
  hearts(rec) { const f = this.d.friend[rec.id] || 0, n = Math.round(f / 20); return `<span class="hearts">${'♥'.repeat(n)}${'♡'.repeat(5 - n)}</span> ${f}/100`; }
  visit(rec) {
    const g = this.game, ui = g.ui, D = ui.dialog, st = this.qs(rec), Q = rec.quest, inv = g.inventory;
    const today = Math.floor(g.elapsed / 600) + '-' + rec.id;
    if (!this.d.chat[today]) { this.d.chat[today] = 1; this.d.friend[rec.id] = Math.min(100, (this.d.friend[rec.id] || 0) + 2); }
    const who = { name: rec.owner, sub: `${rec.role} · ${rec.name} · ${rec.town}`, icon: rec.noble ? '👑' : { shop: '💰', forge: '⚒', alchemy: '⚗', inn: '🍺', stables: '🐎', auction: '🔨' }[rec.service] || '🏠' };
    const opts = [];
    const shopKey = REGIONS[rec.region] ? rec.region : 'village';
    if (rec.service === 'guild') opts.push(g.guild.registered ? { label: '📜 Quest Board', cls: 'primary', fn: () => ui.openGuild('board') } : { label: '📝 Register as Adventurer (free)', cls: 'primary', fn: () => { g.guild.register(); this.visit(rec); } });
    if (rec.service === 'shop' || rec.service === 'auction') opts.push({ label: rec.service === 'auction' ? '🔨 Bid & Sell' : '🛒 Browse Wares', cls: 'primary', fn: () => ui.openInventory('shop', { shop: rec.service === 'auction' ? 'netheris' : shopKey }) });
    if (rec.service === 'forge') opts.push({ label: '⚒ Forge & Refine', cls: 'primary', fn: () => ui.openInventory('forge', { station: 'forge' }) });
    if (rec.service === 'alchemy') opts.push({ label: '⚗ Brew Potions', cls: 'primary', fn: () => ui.openInventory('alchemy', { station: 'alchemy' }) });
    if (rec.service === 'inn') opts.push({ label: '🛏 Rest for the night (20 g)', cls: 'primary', fn: () => { if (g.state.progress.gold < 20) { bus.emit('toast', { text: 'Not enough gold.' }); return; } g.state.progress.gold -= 20; const pl = g.player; pl.hp = pl.maxHp; pl.mp = pl.maxMp; g.sky.time = 0.27; g.save(); ui.closeAll(); bus.emit('toast', { text: '🛏 You wake refreshed at dawn. Game saved.' }); } });
    if (rec.service === 'stables') opts.push({ label: '🐎 Groom my mount (heal pets)', fn: () => { for (const c of g.party.ents?.values?.() || []) if (c.hp !== undefined) c.hp = c.maxHp; bus.emit('toast', { text: '🐎 Your companions and mounts are rested.' }); } });
    if (Q) {
      if (!st) opts.push({ label: `📜 Quest: ${Q.title}`, cls: 'gold', fn: () => D.show(who, `${Q.text}<br><br><span class="muted">Rewards: gold, friendship${rec.noble || Q.kind === 'heirloom' ? ', rare gear and an Artifact Clue' : ''}${rec.service ? ', a shop discount' : ''}, kingdom reputation.</span>`, [{ label: '✔ Accept', cls: 'primary', fn: () => { this.accept(rec); this.visit(rec); } }]) });
      else {
        const ready = st.step >= 1 || (Q.kind === 'ore' && inv.count(Q.item) >= Q.n);
        if (ready) opts.push({ label: '🎁 Hand in quest', cls: 'gold', fn: () => { if (Q.kind === 'ore') inv.remove(Q.item, Q.n); const lines = this.reward(rec); D.show(who, `Thank you, truly! You've earned this:<br><br>${lines.join('<br>')}`, []); } });
        else opts.push({ label: `🗒 ${this.stepText(rec)}`, disabled: true, fn: () => {} });
      }
    }
    // courier hand-off: this resident may be someone's delivery target
    for (const [id, s] of Object.entries(this.d.q)) if (s.to === rec.id && !s.step) { const from = this.byId.get(id); opts.push({ label: `📦 Deliver ${from?.owner}'s parcel`, cls: 'primary', fn: () => { s.step = 1; this.d.friend[rec.id] = Math.min(100, (this.d.friend[rec.id] || 0) + 10); D.show(who, `Ah… from ${from?.owner}? I'll take it from here. Tell them it arrived safely.`, []); } }); }
    for (const o of this.extraOptions?.(rec, who) || []) opts.push(o);      // CityLife: noble deals, etc.
    opts.push({ label: '💬 Chat', fn: () => D.show(who, this.chatLine(rec), []) });
    const greet = rec.noble ? `You stand before ${rec.noble.name}. ${rec.owner}, ${rec.role}, regards you coolly.` : `Welcome to <b>${rec.name}</b>!`;
    D.show(who, `${greet}<br><span class="muted">Friendship:</span> ${this.hearts(rec)}`, opts);
  }
  chatLine(rec) {
    const f = this.d.friend[rec.id] || 0;
    const L = f >= 60 ? ['You\'re always welcome here, friend. Need anything, just ask.', 'Honestly? You\'re the best thing to happen to this town in years.'] : f >= 25 ? ['Good to see you again. Keep safe out there.', 'Business has been better since you started helping folks.'] : ['Hmm, a summoned hero? You look… normal.', 'Wipe your boots before you come in, please.', 'They say a dragon nests past the eastern sea.'];
    return L[Math.floor(Math.random() * L.length)] + `<br><br><span class="muted">${rec.owner} · ${rec.role}</span> ${this.hearts(rec)}`;
  }

  // ---------------------------------------------------------------------------------------------
  // Residents in person (lazy spawned near the player), guards, routine, nameplates, quest sites
  update(dt) {
    const g = this.game, pl = g.player, p = pl.pos;
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.3;
      let best = null, bd = Infinity;
      for (const r of this.records) { const d = Math.hypot(r.x - p.x, r.z - p.z) - r.size / 2; if (d < 9 && d < bd) { bd = d; best = r; } }
      if (best && !g.ui.anyOpen?.()) { this.plate.innerHTML = `<b>${best.name}</b><span>${best.owner} · ${best.role}</span>`; this.plate.classList.add('show'); } else this.plate.classList.remove('show');
      this.routine();
      this.questSites();
      this.tracker();
    }
    if (this.smoke.length && Math.random() < dt * 6) { for (const s of this.smoke) if (s.distanceToSquared(p) < 90 * 90 && Math.random() < 0.3) g.particles.burst({ pos: s, count: 1, color: 0xb8b0a8, color2: 0xe8e4e0, speed: 0.6, up: 2.4, life: 2.4, size: 1.2 }); }
  }
  routine() {
    const g = this.game, p = g.player.pos, hour = g.sky.time * 24, day = hour > 6 && hour < 21;
    const near = this.records.filter((r) => r.service !== 'royal' && Math.hypot(r.x - p.x, r.z - p.z) < 60).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, g.touchActive ? 5 : 10);
    const want = new Set();
    for (const r of near) {
      const out = (day || r.service === 'inn' || r.noble) && !r.npc;   // homeowners go indoors at night; adopted merchants already stand there
      if (out) want.add(r.id);
      if (r.noble) { want.add(r.id + '#g0'); want.add(r.id + '#g1'); }
    }
    for (const [k, n] of this.spawned) if (!want.has(k)) { n.removeMe = true; this.game.world.interactables = this.game.world.interactables.filter((it) => it.npc !== n); this.spawned.delete(k); }
    for (const k of want) if (!this.spawned.has(k)) { this.spawn(k); break; }   // one per tick: building several characters in one frame is a visible hitch on phones
  }
  spawn(key) {
    const g = this.game, [id, guard] = key.split('#'), r = this.byId.get(id); if (!r) return;
    const c = Math.cos(r.p.yaw || 0), s = Math.sin(r.p.yaw || 0);
    let pos = r.door.clone(), app;
    if (guard) { const side = guard === 'g0' ? -1 : 1; const off = V3(side * 4.5, 0, r.noble ? 17 : 2); pos = V3(r.x + off.x * c + off.z * s, 0, r.z - off.x * s + off.z * c); app = { ...LOOK.Guard, armorColor: '#' + (r.noble.house.banner).toString(16).padStart(6, '0') }; }
    else app = r.noble ? { ...LOOK.Noble, armorColor: '#' + r.noble.house.banner.toString(16).padStart(6, '0'), trimColor: '#' + r.noble.house.trim.toString(16).padStart(6, '0'), capeColor: '#' + r.noble.house.roof.toString(16).padStart(6, '0') } : (LOOK[r.role] || { armor: 'casual' });
    pos.x += (Math.random() - 0.5) * (guard ? 0 : 2); pos.y = g.terrain.getHeight(pos.x, pos.z);
    const n = new NPC(g.world, pos, 'villager', { static: true, app: { ...app, weapon: app.weapon || 'none' } });
    n.name = guard ? `${r.noble?.name || r.town} Guard` : r.owner;
    const it = g.world.interactables.find((x) => x.npc === n); if (it) it.label = guard ? `Talk to the ${n.name}` : `Talk to ${r.owner} (${r.role})`;
    n.custom = guard ? () => g.ui.dialog.show({ name: n.name, sub: 'Estate Guard', icon: '🛡' }, `Halt. This is the estate of ${r.noble?.name}. ${r.owner} receives visitors at the manor door — mind your manners.`, []) : () => this.visit(r);
    n.facing = (r.p.yaw || 0) + (guard ? 0 : Math.PI);
    g.world.add(n);
    this.spawned.set(key, n);
  }
  questSites() {
    const g = this.game, p = g.player.pos;
    for (const [id, st] of Object.entries(this.d.q)) {
      const rec = this.byId.get(id); if (!rec || st.step || !st.at) continue;
      const R = this.rt.get(id) || {}; this.rt.set(id, R);
      const at = V3(st.at[0], 0, st.at[1]); at.y = g.terrain.getHeight(at.x, at.z);
      const d = at.distanceTo(p);
      if (rec.quest.kind === 'bandits') {
        if (!R.ents && d < 70) {
          R.ents = []; const lv = Math.max(1, g.player.level + 1);
          for (let i = 0; i < 6; i++) { const e = g.spawner.spawnEnemy(i < 4 ? 'goblin' : 'orc', at.clone().add(V3((Math.random() - 0.5) * 12, 0, (Math.random() - 0.5) * 12)), lv); if (e) { e.name = 'Hill Bandit'; R.ents.push(e); } }
          this.campfire(at); bus.emit('toast', { text: '⚔ You found the bandit camp!' });
        }
        if (R.ents && R.ents.every((e) => !e.alive)) { R.ents = null; st.step = 1; bus.emit('toast', { text: `✔ Bandit camp cleared — return to ${rec.owner}.`, cls: 'levelup' }); }
      } else if (rec.quest.kind === 'heirloom') {
        if (!R.guard && d < 70) {
          const e = g.spawner.spawnEnemy(['wolf', 'orc', 'golem'][Math.floor(rec.rng * 3)], at.clone().add(V3(4, 0, 0)), g.player.level + 3);
          if (e) { e.maxHp *= 2.5; e.hp = e.maxHp; e.atk *= 1.4; e.elite = true; e.name = 'Stash Guardian'; R.guard = e; }
          const chest = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 1), new THREE.MeshToonMaterial({ color: 0x8a5a2a })); chest.position.copy(at).setY(at.y + 0.5); g.renderer.scene.add(chest);
          g.world.interactables.push({ pos: at.clone(), r: 3.5, label: `Recover the ${rec.quest.item}`, kind: 'quest', cond: () => !!this.d.q[id] && !this.d.q[id].step, action: () => { if (R.guard?.alive) { bus.emit('toast', { text: 'The Stash Guardian blocks your way!' }); return; } st.step = 1; chest.removeFromParent(); bus.emit('toast', { text: `✔ Recovered the ${rec.quest.item} — return to ${rec.owner}.`, cls: 'levelup' }); } });
        }
      }
    }
  }
  campfire(at) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.4, 6), new THREE.MeshBasicMaterial({ color: 0xff8030, toneMapped: false })); m.position.copy(at).setY(at.y + 0.7); this.game.renderer.scene.add(m); setTimeout(() => m.removeFromParent(), 180000); }
  tracker() {
    const g = this.game, T = g.ui.hud.els.tracker;
    const lines = Object.keys(this.d.q).map((id) => this.byId.get(id)).filter(Boolean).slice(0, 3).map((r) => `<div class="q"><b>${r.quest.title}</b><br>${this.stepText(r)}</div>`).join('');
    if (this.qEl.innerHTML !== lines) this.qEl.innerHTML = lines;
    if (this.qEl.parentNode !== T) T.appendChild(this.qEl);
  }
}
