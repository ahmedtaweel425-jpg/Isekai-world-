import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { NPC } from './Allies.js';
import { MeshKit } from '../character/CharacterBuilder.js';
import { buildWolf } from './MonsterModels.js';
import { RANKS } from '../guild/Guild.js';
import { tierAt } from './Cities.js';

// ================================================================================================
// Living, class-stratified cities:
//   • Gated Royal & Noble Wards — guards stop you unless you have the Guild rank, a pass, pay a
//     bribe, or slip in through a shadowed side alley.
//   • Noble House rivalry (Vane · Lumina · Draven) — helping one angers the others: assassins at
//     night for enemies, exclusive black-market deals for friends.
//   • Street life — pickpocket chases, noble carriages, citizens fleeing Red Gates.
// ================================================================================================
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const HOUSES = { vane: 'House Vane', lumina: 'House Lumina', draven: 'House Draven' };
const REQ = { noble: 2, royal: 3 };   // Guild D / C rank
const BRIBE = { noble: 150, royal: 600 };

export class CityLife {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    const d = exp.d; d.city = d.city || { rep: { vane: 0, lumina: 0, draven: 0 }, pass: {}, bribed: {} };
    this.d = d.city;
    this.plans = exp.cities.plans;
    this.lastSafe = game.player.pos.clone();
    this.blockT = 0; this.assassinT = 120; this.eventT = 25; this.events = [];
    this.guards = []; this.sneak = 0;
    this.postGuards();
    this.hookResidents();
    this.hookRedGates();
  }
  // ---------------------------------------------------------------------------------------------
  wardAt(x, z) {
    for (const P of this.plans) { const t = tierAt(P, x, z); if (t !== 'commoner') return { P, tier: t }; }
    return null;
  }
  allowed(P, tier) {
    const g = this.game;
    if (g.state.creative || g.state.worldMode === 'creative') return true;
    const k = `${P.key}:${tier}`;
    if (this.d.bribed[k] || this.d.pass[tier] || (tier === 'noble' && this.d.pass.royal)) return true;
    return g.guild.registered && g.guild.rank >= REQ[tier];
  }
  postGuards() {
    const g = this.game;
    for (const P of this.plans) for (const tier of ['noble', 'royal']) {
      const [s, e] = P[tier], mid = ((s + (e < s ? e + 360 : e)) / 2) * Math.PI / 180, r = P.ward[1] + 2;
      for (const off of [-0.035, 0.035]) {
        const x = P.x + Math.cos(mid + off) * r, z = P.z + Math.sin(mid + off) * r;
        this.guards.push({ x, z, P, tier, yaw: Math.atan2(P.x - x, P.z - z) + Math.PI, n: null });
      }
      // shadowed side alley at the ward's edge — a way to sneak in
      const ea = (e + 4) * Math.PI / 180, ax = P.x + Math.cos(ea) * (P.ward[1] + 3), az = P.z + Math.sin(ea) * (P.ward[1] + 3);
      const ia = (e - 6) * Math.PI / 180, ix = P.x + Math.cos(ia) * (P.ward[1] - 10), iz = P.z + Math.sin(ia) * (P.ward[1] - 10);
      g.world.interactables.push({ pos: V3(ax, g.terrain.getHeight(ax, az), az), r: 3, label: `Shadowed side alley into the ${tier === 'royal' ? 'Royal' : 'Noble'} Ward`, kind: 'alley', action: () => this.sneakIn(ix, iz, P, tier) });
    }
  }
  sneakIn(x, z, P, tier) {
    const g = this.game, night = g.sky.isNight();
    if (!night && Math.random() < 0.6) { bus.emit('toast', { text: '👀 Too many eyes in daylight — a patrol is watching the alley. Try again at night.' }); return; }
    this.sneak = 90; this.sneakKey = `${P.key}:${tier}`;
    g.player.pos.set(x, g.terrain.getHeight(x, z), z);
    bus.emit('toast', { text: `🥷 You slip through the side alley into the ${tier === 'royal' ? 'Royal' : 'Noble'} Ward unseen (90 s before patrols notice).` });
  }
  checkWards(dt) {
    const g = this.game, pl = g.player, p = pl.pos;
    if (this.sneak > 0) this.sneak -= dt;
    const W = this.wardAt(p.x, p.z);
    const onRoof = p.y > g.terrain.getHeight(p.x, p.z) + 2.5;          // rooftop runners aren't stopped
    if (!W || onRoof || this.allowed(W.P, W.tier) || (this.sneak > 0 && this.sneakKey === `${W.P.key}:${W.tier}`) || this.exp.voyage?.active()) { if (!W) this.lastSafe.copy(p); return; }
    // blocked: push back to the last safe spot and talk to the guard
    if (this.wardAt(this.lastSafe.x, this.lastSafe.z)) { const P = W.P, a = ((W.P.royal[0] + 180) % 360) * Math.PI / 180; this.lastSafe.set(P.x + Math.cos(a) * (P.ward[0] - 6), 0, P.z + Math.sin(a) * (P.ward[0] - 6)); this.lastSafe.y = g.terrain.getHeight(this.lastSafe.x, this.lastSafe.z); }
    p.copy(this.lastSafe); pl.vel.set(0, 0, 0);
    if (this.blockT > 0) return;
    this.blockT = 4;
    this.gateDialog(W.P, W.tier);
  }
  gateDialog(P, tier) {
    const g = this.game, D = g.ui.dialog, k = `${P.key}:${tier}`, cost = BRIBE[tier];
    const name = tier === 'royal' ? 'Royal Ward' : 'Noble Ward', need = RANKS[REQ[tier]];
    const who = { name: `${P.town} Ward Guard`, sub: `${name} checkpoint`, icon: '🛡' };
    D.show(who, `Halt! The ${name} is closed to common folk. Show me a Guild card of <b>${need}-Rank</b> or higher, a ${tier === 'royal' ? 'Royal' : 'Noble'} Pass… or move along.<br><span class="muted">Your rank: ${g.guild.registered ? g.guild.rankName + '-Rank' : 'unregistered'}.</span>`, [
      { label: `💰 Slip him ${cost} gold`, fn: () => {
        if (g.state.progress.gold < cost) { bus.emit('toast', { text: 'Not enough gold for that bribe.' }); return; }
        g.state.progress.gold -= cost; this.d.bribed[k] = true; g.ui.closeAll();
        bus.emit('toast', { text: `🤫 "Didn't see a thing." The ${name} of ${P.town} is open to you.` });
      } },
      { label: '🥷 Look for a side alley', fn: () => { g.ui.closeAll(); bus.emit('toast', { text: '🗺 Shadowed side alleys run along the ward walls — look for them at the edges (easier at night).' }); } },
    ]);
  }
  // ---------------------------------------------------------------------------------------------
  // Noble House rivalry
  hookResidents() {
    const R = this.exp.residents, reward = R.reward.bind(R);
    R.reward = (rec) => {
      const lines = reward(rec);
      const hk = rec.noble?.key;
      if (HOUSES[hk]) {
        const rep = this.d.rep;
        rep[hk] = Math.min(100, rep[hk] + 15);
        for (const o of Object.keys(HOUSES)) if (o !== hk) rep[o] = Math.max(-100, rep[o] - 8);
        lines.push(`⚜ ${HOUSES[hk]} +15 · rival houses −8`);
        if (!this.d.pass.noble) { this.d.pass.noble = true; lines.push('🎫 Noble Pass — the Noble Wards open to you'); }
        if (rep[hk] >= 60 && !this.d.pass.royal) { this.d.pass.royal = true; lines.push('👑 Royal Pass — the Royal Wards open to you'); }
      }
      return lines;
    };
    R.extraOptions = (rec) => {
      const hk = rec.noble?.key; if (!HOUSES[hk]) return [];
      const rep = this.d.rep[hk], g = this.game, out = [];
      out.push({ label: `⚜ Standing: ${rep >= 40 ? 'Trusted ally' : rep >= 0 ? 'Neutral' : 'Distrusted'} (${rep})`, disabled: true, fn: () => {} });
      if (rep >= 40) out.push({ label: '🕶 Exclusive black-market deals', cls: 'pink', fn: () => g.ui.openInventory('shop', { shop: 'netheris' }) });
      return out;
    };
  }
  assassins(dt) {
    const g = this.game, pl = g.player;
    this.assassinT -= dt;
    if (this.assassinT > 0 || !g.sky.isNight() || !pl.alive) return;
    const foe = Object.entries(this.d.rep).find(([, v]) => v <= -15);
    const inCity = this.plans.some((P) => Math.hypot(pl.pos.x - P.x, pl.pos.z - P.z) < P.r1 + 20);
    if (!foe || !inCity) { this.assassinT = 20; return; }
    this.assassinT = 180;
    const [hk] = foe, a = Math.random() * Math.PI * 2;
    for (let i = 0; i < 3; i++) {
      const x = pl.pos.x + Math.cos(a + i * 0.4) * 14, z = pl.pos.z + Math.sin(a + i * 0.4) * 14;
      const e = g.spawner.spawnEnemy(i ? 'goblin' : 'darkmage', V3(x, g.terrain.getHeight(x, z), z), pl.level + 2);
      if (e) { e.name = `${HOUSES[hk]} Assassin`; e.maxHp = Math.round(e.maxHp * 1.3); e.hp = e.maxHp; }
    }
    bus.emit('toast', { text: `🗡 Assassins of ${HOUSES[hk]} strike from the alleys! Your meddling has not gone unnoticed.`, color: '#ff6070' });
  }
  // ---------------------------------------------------------------------------------------------
  // Street life
  hookRedGates() {
    const RL = this.exp.realms, spawn = RL.spawnRedGate.bind(RL);
    RL.spawnRedGate = (at) => {
      spawn(at);
      let n = 0;
      for (const e of this.game.world.entities) if (e.kind === 'npc' && !e.static && e.pos.distanceTo(at) < 90) { e.panic = { from: at.clone(), t: 14 }; n++; }
      if (n) bus.emit('toast', { text: '😱 Citizens scream and flee from the Red Gate!' });
    };
  }
  cityAround() { const p = this.game.player.pos; return this.plans.find((P) => Math.hypot(p.x - P.x, p.z - P.z) < P.r1 + 15); }
  streetEvent() {
    const g = this.game, P = this.cityAround();
    if (!P || g.sky.isNight()) return;
    if (Math.random() < 0.55) this.pickpocket(P); else this.carriage(P);
  }
  pickpocket(P) {
    const g = this.game, p = g.player.pos, a = Math.random() * Math.PI * 2;
    const start = V3(p.x + Math.cos(a) * 18, 0, p.z + Math.sin(a) * 18); start.y = g.terrain.getHeight(start.x, start.z);
    const thief = new NPC(g.world, start.clone(), 'villager', { app: { armor: 'ninja', armorColor: '#3a3a44', cape: 'none', weapon: 'dagger', hairStyle: 'short' } });
    thief.name = 'Pickpocket Nim'; thief.static = false;
    const guard = new NPC(g.world, start.clone().add(V3(-6, 0, 0)), 'villager', { app: { armor: 'knight', armorColor: '#a0a8b8', weapon: 'spear', cape: 'short', capeColor: '#2a4ab0' } });
    guard.name = `${P.town} Guard`; guard.static = false;
    g.world.add(thief); g.world.add(guard);
    const dir = V3(Math.cos(a + 1.2), 0, Math.sin(a + 1.2));
    const ev = { t: 28, thief, guard, dir, done: false };
    const it = g.world.interactables.find((x) => x.npc === thief); if (it) it.label = 'Confront the fleeing pickpocket';
    thief.custom = () => g.ui.dialog.show({ name: 'Pickpocket Nim', sub: 'Fleeing thief', icon: '🦹' }, '"Psst — hide me and I\'ll split the purse with you! That guard\'s been on my tail since the market."', [
      { label: '🛡 Grab the thief (side with the guard)', cls: 'primary', fn: () => { ev.done = true; const K = g.kingdom; if (K?.d?.relations?.[P.key] !== undefined) K.d.relations[P.key] = Math.min(100, K.d.relations[P.key] + 5); g.player.addGold(40); g.ui.closeAll(); bus.emit('toast', { text: `🛡 The guard thanks you: +40 gold, +5 reputation with ${P.town}.` }); thief.removeMe = true; } },
      { label: '💰 Let them escape (take a cut)', fn: () => { ev.done = true; const K = g.kingdom; if (K?.d?.relations?.[P.key] !== undefined) K.d.relations[P.key] = Math.max(-100, K.d.relations[P.key] - 5); g.player.addGold(110); g.ui.closeAll(); bus.emit('toast', { text: '💰 Nim tosses you a heavy purse and vanishes into an alley. (+110 gold, −5 reputation)', color: '#ffb070' }); thief.removeMe = true; } },
    ]);
    guard.custom = () => g.ui.dialog.show({ name: guard.name, sub: 'City Watch', icon: '🛡' }, '"Stop, thief! Citizen — help me catch that pickpocket!"', []);
    ev.update = (dt) => {
      if (ev.done || thief.removeMe) return;
      thief.pos.addScaledVector(dir, 3.6 * dt); thief.wander = thief.pos.clone().addScaledVector(dir, 10); thief.t = 9;
      const toT = thief.pos.clone().sub(guard.pos); toT.y = 0; const dd = toT.length();
      if (dd > 3) guard.pos.addScaledVector(toT.normalize(), 3.9 * dt);
      guard.wander = thief.pos.clone(); guard.t = 9;
    };
    ev.end = () => { thief.removeMe = true; guard.removeMe = true; };
    this.events.push(ev);
    bus.emit('toast', { text: '🚨 "Stop, thief!" — a guard is chasing a pickpocket through the street.' });
  }
  carriage(P) {
    const g = this.game, { part, UNIT, bake } = MeshKit, keys = Object.keys(HOUSES), hk = keys[Math.floor(Math.random() * keys.length)];
    const col = { vane: 0x3a1a4a, lumina: 0xf0e8d0, draven: 0x8a1c1c }[hk];
    const root = MeshKit.root();
    part(root, UNIT.box, col, 0, 1.6, 0, 1.8, 1.6, 3); part(root, UNIT.box, 0xe8c060, 0, 2.5, 0, 2, 0.15, 3.2); part(root, UNIT.box, 0x1a1a20, 0, 2.7, 0, 1.6, 0.3, 2.6);
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) part(root, UNIT.cyl, 0x3a2a20, x, 0.6, z, 0.6, 0.12, 0.6, { rz: Math.PI / 2 });
    for (const s of [-1, 1]) part(root, UNIT.box, 0x9ad8ff, s * 0.92, 1.8, 0, 0.05, 0.6, 1, { glow: true });
    part(root, UNIT.oct, 0xffd36a, 0, 1.6, 1.52, 0.3, 0.4, 0.05, { glow: true });
    bake(root, false); MeshKit.texturize(root);
    const horse = buildWolf(0x6a4a30, 1.3, 0x202020); horse.root.position.z = 3.6; root.add(horse.root);
    g.renderer.scene.add(root);
    const r = (P.ward[0] + P.ward[1]) / 2; let a = Math.random() * Math.PI * 2;
    const ev = { t: 50, update: (dt) => { a += dt * 6 / r; const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r; root.position.set(x, g.terrain.getHeight(x, z), z); root.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a)); horse.animate(dt, { move: 1, speed: 6 }); }, end: () => root.removeFromParent() };
    this.events.push(ev);
    bus.emit('toast', { text: `🐎 An escorted carriage of ${HOUSES[hk]} rolls through the streets.` });
  }
  update(dt) {
    const g = this.game;
    if (this.blockT > 0) this.blockT -= dt;
    this.checkWards(dt);
    this.assassins(dt);
    // guards stand at the ward gates while you're close
    for (const G of this.guards) {
      const near = Math.hypot(G.x - g.player.pos.x, G.z - g.player.pos.z) < 70;
      if (near && !G.n) { const n = new NPC(g.world, V3(G.x, g.terrain.getHeight(G.x, G.z), G.z), 'villager', { static: true, app: { armor: 'knight', armorColor: G.tier === 'royal' ? '#e8e4f0' : '#a0a8b8', trimColor: '#e8c060', weapon: 'spear', cape: 'short', capeColor: G.tier === 'royal' ? '#a01830' : '#2a4ab0' } }); n.name = `${G.tier === 'royal' ? 'Royal' : 'Noble'} Ward Guard`; n.facing = G.yaw; n.custom = () => this.gateDialog(G.P, G.tier); const it = g.world.interactables.find((x) => x.npc === n); if (it) it.label = `Speak to the ${n.name}`; g.world.add(n); G.n = n; }
      else if (!near && G.n) { G.n.removeMe = true; g.world.interactables = g.world.interactables.filter((x) => x.npc !== G.n); G.n = null; }
    }
    // panicking citizens
    for (const e of g.world.entities) if (e.panic) {
      e.panic.t -= dt;
      const away = e.pos.clone().sub(e.panic.from); away.y = 0; away.normalize();
      e.pos.addScaledVector(away, 4.5 * dt); e.wander = e.pos.clone().addScaledVector(away, 8); e.t = 5;
      if (e.panic.t <= 0) e.panic = null;
    }
    // street events
    for (const ev of this.events) { ev.t -= dt; ev.update?.(dt); if (ev.t <= 0) ev.end?.(); }
    this.events = this.events.filter((e) => e.t > 0);
    this.eventT -= dt;
    if (this.eventT <= 0) { this.eventT = 50 + Math.random() * 30; if (!g.dungeon.active) this.streetEvent(); }
  }
}
