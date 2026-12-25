import { xpUnit, GUILD_KE } from '../progression/XpCurve.js';
import * as THREE from 'three';
import { Entity } from '../world/Entity.js';
import { buildCharacter, MeshKit } from '../character/CharacterBuilder.js';
import { buildWolf } from '../world/MonsterModels.js';
import { planRoute } from '../world/Pathing.js';
import { randomAppearance } from '../world/Allies.js';
import { ENEMY_TYPES } from '../world/Enemy.js';
import { REGIONS, CIRCLES, DUNGEONS, LAIRS, VILLAGES } from '../world/Regions.js';
import { ITEMS } from '../economy/Items.js';
import { bus } from '../core/EventBus.js';
import { pick, rand, randInt, angleDamp, TAU } from '../core/utils.js';

export const RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];
export const RANK_PTS = [0, 80, 240, 550, 1100, 2000, 3600, 6000, 10000];
export const RANK_COLORS = ['#a0a0a0', '#8ad08a', '#60c0ff', '#4a8aff', '#c070ff', '#ff70b0', '#ffb340', '#ff6040', '#ffe060'];

const KILL_TARGETS = [
  { type: 'slime', r: 0 }, { type: 'goblin', r: 0 }, { type: 'wolf', r: 1 }, { type: 'skeleton', r: 2 }, { type: 'darkmage', r: 3 },
  { type: 'orc', r: 3 }, { type: 'griffin', r: 4 }, { type: 'golem', r: 4 }, { type: 'wyvern', r: 5 }, { type: 'imp', r: 5 }, { type: 'demon_soldier', r: 6 },
];
const GATHER = [['moonleaf', 0], ['iron_ore', 0], ['wood', 0], ['frostcap', 1], ['spirit_moss', 3], ['fireblossom', 3], ['mithril_ore', 4], ['bloodroot', 5], ['abyss_shard', 6]];
const BOSS_RANK = { behemoth: 5, dragon: 6, storm_titan: 6, lich_king: 7, demon_general: 7, fallen_hero: 5 };

// ------------------------------------------------------------------------------------------------
// Escort caravan (wagon + draft beast). Team 'militia': monsters attack it, the player cannot.
// ------------------------------------------------------------------------------------------------
export class Caravan extends Entity {
  constructor(world, path, quest) {
    super(world, { team: 'militia', kind: 'caravan', name: 'Merchant Caravan', hp: 900, radius: 1.6, speed: 4.2, mass: 6 });
    this.path = path; this.idx = 1; this.quest = quest;
    const root = MeshKit.root();
    const { part, UNIT } = MeshKit;
    part(root, UNIT.box, 0x8a5a3a, 0, 1.4, 0, 2.2, 1.2, 3.6);
    part(root, new THREE.CylinderGeometry(1.3, 1.3, 3.6, 10, 1, false, 0, Math.PI), 0xf0e8d0, 0, 2.0, 0, 1, 1, 1, { rx: Math.PI / 2, rz: Math.PI / 2 });
    for (const [x, z] of [[1.2, 1.2], [-1.2, 1.2], [1.2, -1.2], [-1.2, -1.2]]) part(root, UNIT.cyl, 0x4a3020, x, 0.6, z, 0.6, 0.15, 0.6, { rz: Math.PI / 2 });
    part(root, UNIT.box, 0x6a4a2a, 0, 1.2, 3, 0.2, 0.2, 2.6);
    MeshKit.bake(root, true);
    this.root.add(root);
    this.ox = buildWolf(0x8a6040, 1.2, 0x202020);
    this.ox.root.position.z = 4.4;
    this.root.add(this.ox.root);
    this.height = 3;
    world.scene.add(this.root);
    this.pos.copy(path[0]);
    this.ambushT = 12;
    this.still = 0; this.tries = 0; this.mark = this.pos.clone();
  }
  // Something is in the way (a crowd, a new building…): look for another way round, and as a last resort step past it.
  unstick(dt) {
    if (Math.hypot(this.pos.x - this.mark.x, this.pos.z - this.mark.z) > 1.5) { this.mark.copy(this.pos); this.still = 0; this.tries = 0; return; }
    this.still += dt; if (this.still < 2.5) return;
    this.still = 0;
    const route = this.tries++ < 2 && planRoute(this.world, this.pos, this.path[this.path.length - 1]);
    if (route) { this.path = route; this.idx = 1; return; }
    const t = this.path[this.idx]; this.pos.set(t.x, this.world.getHeight(t.x, t.z), t.z); this.warps = (this.warps || 0) + 1; this.tries = 0;
  }
  update(dt) {
    const w = this.world;
    if (!this.alive) { this.deadT += dt; if (this.deadT > 2) this.removeMe = true; return; }
    const target = this.path[this.idx];
    const dx = target.x - this.pos.x, dz = target.z - this.pos.z, d = Math.hypot(dx, dz);
    const pl = w.game.player;
    const wait = pl.pos.distanceTo(this.pos) > 45;
    let mv = 0;
    if (d < (this.idx === this.path.length - 1 ? 3 : 1.2)) { this.idx++; if (this.idx >= this.path.length) { this.quest && w.game.guild.completeEscort(this); this.removeMe = true; return; } }
    else if (!wait) { this.pos.x += dx / d * this.speed * dt; this.pos.z += dz / d * this.speed * dt; this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 3, dt); mv = 1; this.unstick(dt); }
    if (this.quest) this.quest.at = [Math.round(this.pos.x), Math.round(this.pos.z), Math.round(this.hp)];   // saved with the quest: the caravan is there again after a reload
    this.applyPhysics(dt);
    this.root.rotation.y = this.facing;
    this.ox.animate(dt, { move: mv, speed: this.speed * mv });
    this.ambushT -= dt;
    if (this.ambushT <= 0 && !wait) {
      this.ambushT = rand(22, 32);
      const types = this.quest?.ambush || ['goblin', 'wolf'];
      const ang = rand(0, TAU);
      let came = 0;
      for (let i = 0, n = randInt(3, 5); i < n; i++) if (w.game.spawner.spawnEnemy(pick(types), this.pos.clone().add(new THREE.Vector3(Math.cos(ang) * 22 + rand(-4, 4), 0, Math.sin(ang) * 22 + rand(-4, 4))), this.quest?.level)) came++;
      if (came) bus.emit('toast', { text: '⚠ Ambush! Protect the caravan!' }); else this.ambushT = 6;   // still inside a safe zone
    }
  }
  onDeath() { this.world.game.guild.failEscort(this); }
  dispose() { this.world.scene.remove(this.root); }
}

// ------------------------------------------------------------------------------------------------
// Rival adventurer: roams waypoints with its party, hunts monsters (team 'militia').
// ------------------------------------------------------------------------------------------------
export class RivalAdventurer extends Entity {
  constructor(world, party, idx) {
    const app = randomAppearance(Math.random() * 1e6, party.look ? party.look(idx) : {});
    super(world, { team: 'militia', kind: 'rival', name: `${party.members[idx]} 〔${party.rank}〕`, hp: 400 + party.power * 80, atk: 10 + party.power * 3.5, speed: 6.5, radius: 0.5 });
    this.party = party; this.idx = idx;
    this.rig = buildCharacter({ ...app, outline: true, aura: party.aura });
    this.root.add(this.rig.root); this.height = this.rig.height;
    world.scene.add(this.root);
    this.atkCd = 0; this.action = null; this.actionT = 0; this.regen = 0;
  }
  update(dt) {
    const w = this.world, P = this.party;
    if (!this.alive) { this.deadT += dt; this.rig.animate(dt, { dead: true }); if (this.deadT > 20) { this.alive = true; this.hp = this.maxHp; this.deadT = 0; this.rig.body.rotation.x = 0; } return; }
    this.atkCd -= dt;
    const tgt = w.nearestHostile(this.pos, 'militia', 22, null, -1);
    let move = 0, sp = 0;
    if (tgt) {
      const dx = tgt.pos.x - this.pos.x, dz = tgt.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 10, dt);
      if (d > 2.4 + tgt.radius) { sp = this.speed; this.pos.x += dx / d * sp * dt; this.pos.z += dz / d * sp * dt; move = 1; }
      else if (this.atkCd <= 0) {
        this.atkCd = 0.9; this.action = pick(['slash1', 'slash2', 'slash3']); this.actionT = 0;
        w.caster.after(0.25, () => { if (tgt.alive && this.alive) { const dealt = w.damage(tgt, this.atk, { source: this, melee: true, knockDir: new THREE.Vector3(dx / (d || 1), 0.2, dz / (d || 1)), knock: 4 }); if (!tgt.alive) P.points += tgt.xpValue; void dealt; } });
      }
    } else {
      const wp = P.waypoints[P.wi];
      const ang = (this.idx / 3) * TAU;
      const tx = P.center.x + Math.cos(ang) * 3, tz = P.center.z + Math.sin(ang) * 3;
      const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 1) { sp = Math.min(this.speed, d * 2); this.pos.x += dx / d * sp * dt; this.pos.z += dz / d * sp * dt; move = sp / this.speed; this.facing = angleDamp(this.facing, Math.atan2(dx, dz), 6, dt); }
      void wp;
      this.regen += dt; if (this.regen > 1) { this.regen = 0; this.heal(this.maxHp * 0.03, true); }
    }
    if (this.action) { this.actionT += dt / 0.55; if (this.actionT >= 1) this.action = null; }
    this.applyPhysics(dt);
    this.root.rotation.y = this.facing;
    this.rig.animate(dt, { move, speed: sp, grounded: this.grounded, action: this.action, actionT: this.actionT, power: 0.35 });
  }
  dispose() { this.world.scene.remove(this.root); this.rig.dispose?.(); }
}

const RIVALS = [
  { name: 'Crimson Fang', rank: 'A', power: 5, aura: 'fire', members: ['Gareth', 'Vex', 'Lumi'], points: 2400, look: () => ({ capeColor: '#a01830', armorColor: '#5a1a1a' }) },
  { name: 'Silver Lance Order', rank: 'B', power: 4, aura: 'holy', members: ['Sir Rowan', 'Ilse', 'Brother Tam'], points: 1500, look: () => ({ armor: 'knight', armorColor: '#a0a8b8', capeColor: '#e8e4f0' }) },
  { name: 'Moonlit Sisters', rank: 'S', power: 7, aura: 'shadow', members: ['Selene', 'Nyx', 'Luna'], points: 4100, look: () => ({ armor: 'ninja', armorColor: '#2a2a44', hairStyle: 'long' }) },
  { name: 'Iron Beard Company', rank: 'C', power: 3, aura: 'earth', members: ['Durin', 'Bofrek', 'Hilde'], points: 700, look: () => ({ race: 'dwarf', armor: 'samurai', armorColor: '#6a4a2a', weapon: 'greatsword' }) },
];

export class Guild {
  constructor(game) {
    this.game = game;
    const s = game.state;
    if (!s.guild) s.guild = { points: 0, rank: 0, active: [], board: [], completed: 0, boardT: 0, registered: s.progress.zeroStart !== true };
    this.d = s.guild;
    if (this.d.registered === undefined) this.d.registered = true; // older saves were always registered
    this.rivals = RIVALS.map((r, i) => ({ ...r, center: new THREE.Vector3(), wi: 0, waypoints: [], ents: [], i }));
    if (!this.d.board.length) this.refreshBoard();
    bus.on('kill', (e) => this.onKill(e));
  }
  get rank() { return this.d.rank; }
  get rankName() { return RANKS[this.d.rank]; }
  get registered() { return !!this.d.registered || this.game.state.creative; }
  register() {
    if (this.d.registered) return;
    this.d.registered = true; this.d.rank = 0; this.d.points = 0;
    bus.emit('toast', { text: '🪪 Adventurer Card issued — you are now an F-Rank Adventurer!', cls: 'levelup' });
    this.game.audio.play('levelup');
    this.game.state.save();
  }
  spawnRivals() {
    const pts = [...CIRCLES.map((c) => new THREE.Vector3(c.x, 0, c.z)), ...VILLAGES.map((v) => new THREE.Vector3(v.x, 0, v.z))];
    for (const P of this.rivals) {
      P.waypoints = Array.from({ length: 5 }, () => pick(pts).clone());
      P.center.copy(P.waypoints[0]).add(new THREE.Vector3(rand(-20, 20), 0, rand(-20, 20)));
      for (let i = 0; i < 3; i++) {
        const e = new RivalAdventurer(this.game.world, P, i);
        e.pos.set(P.center.x + i * 2, this.game.world.getHeight(P.center.x, P.center.z), P.center.z);
        this.game.world.add(e); P.ents.push(e);
      }
    }
  }
  addPoints(n) {
    if (!this.registered) return;
    this.d.points += n;
    while (this.d.rank < RANKS.length - 1 && this.d.points >= RANK_PTS[this.d.rank + 1]) {
      this.d.rank++;
      bus.emit('toast', { text: `🏅 Guild Rank Up! You are now ${RANKS[this.d.rank]}-Rank!`, cls: 'levelup' });
      this.game.audio.play('levelup');
    }
  }
  // ------------------------------------------------------------------ quests
  makeQuest() {
    const R = this.d.rank;
    const lvl = Math.max(1, this.game.player?.level || 1);
    const roll = Math.random();
    const reward = (mul) => ({ gold: Math.round((60 + R * 90 + lvl * 12) * mul), pts: Math.round((20 + R * 25) * mul), xp: Math.round(xpUnit(lvl) * GUILD_KE * mul) });
    let q;
    if (roll < 0.36) {
      const pool = KILL_TARGETS.filter((k) => k.r <= R + 1);
      const k = pick(pool);
      const n = randInt(5, 12);
      q = { type: 'kill', target: k.type, n, title: `Extermination: ${ENEMY_TYPES[k.type].name} ×${n}`, desc: `Monsters threaten the trade roads. Slay ${n} ${ENEMY_TYPES[k.type].name}s anywhere in the world.`, rank: Math.max(0, k.r), ...reward(1 + k.r * 0.2) };
    } else if (roll < 0.52) {
      const L = pick(LAIRS.filter((l) => BOSS_RANK[l.type] <= R + 3) .concat(LAIRS.slice(0, 1)));
      q = { type: 'boss', target: L.type, n: 1, title: `Subjugation: ${ENEMY_TYPES[L.type].name}`, desc: `A calamity-class monster dwells at ${L.name}. Subjugate it. (Marked ☠ on the map.)`, rank: BOSS_RANK[L.type], loc: [L.x, L.z], ...reward(5) };
    } else if (roll < 0.68) {
      const from = CIRCLES[0], to = pick(CIRCLES.filter((c) => c.id !== 'c_aurelia' && c.id !== 'c_netheris'));
      q = { type: 'escort', n: 1, from: from.id, to: to.id, title: `Escort Caravan → ${to.name}`, desc: `Protect a merchant caravan from ${from.name} to ${to.name}. Stay close — it waits for you. Bandits and beasts will ambush it.`, rank: Math.min(5, Math.floor(Math.hypot(to.x, to.z) / 200)), ...reward(2.5) };
    } else if (roll < 0.82) {
      const D = pick(DUNGEONS.filter((d) => d.level <= lvl + 12));
      q = { type: 'dungeon', target: D.id, n: 1, title: `Dungeon Raid: ${D.name}`, desc: `Clear the ${D.name} and defeat its guardian. Entrance marked ⛩ on the map.`, rank: Math.floor(D.level / 5), loc: [D.x, D.z], ...reward(3.5 + D.level * 0.1) };
    } else {
      const pool = GATHER.filter((g) => g[1] <= R + 1);
      const [id] = pick(pool);
      const n = randInt(4, 9);
      q = { type: 'gather', target: id, n, title: `Gathering: ${ITEMS[id].name} ×${n}`, desc: `The alchemists need ${ITEMS[id].name}. Gather from resource nodes, monsters or merchants.`, rank: GATHER.find((g) => g[0] === id)[1], ...reward(0.9) };
    }
    q.id = 'q' + Date.now().toString(36) + Math.floor(Math.random() * 1000);
    q.progress = 0;
    return q;
  }
  refreshBoard() { this.d.board = Array.from({ length: 8 }, () => this.makeQuest()); this.d.boardT = 300; }
  accept(id) {
    if (!this.registered) { bus.emit('toast', { text: '📜 Register at the Adventurer\'s Guild in Aurelia first.' }); return; }
    if (this.d.active.length >= 3) { bus.emit('toast', { text: 'You can only take 3 quests at once.' }); return; }
    const q = this.d.board.find((x) => x.id === id);
    if (!q) return;
    if (q.rank > this.d.rank + 1 && !this.game.state.creative) { bus.emit('toast', { text: `Requires ${RANKS[Math.max(0, q.rank - 1)]}-Rank or higher.` }); return; }
    this.d.board = this.d.board.filter((x) => x !== q);
    this.d.active.push(q);
    if (q.type === 'gather') q.progress = Math.min(q.n, this.game.inventory.count(q.target));
    if (q.type === 'escort') this.startEscort(q);
    bus.emit('toast', { text: `📜 Quest accepted: ${q.title}` });
    this.game.audio.play('ui');
    this.checkComplete(q);
  }
  abandon(id) { this.d.active = this.d.active.filter((q) => q.id !== id); const c = this.game.world.entities.find((e) => e.kind === 'caravan' && e.quest?.id === id); if (c) { c.removeMe = true; } }
  startEscort(q) {
    const from = CIRCLES.find((c) => c.id === q.from), to = CIRCLES.find((c) => c.id === q.to);
    this.spawnCaravan(q, new THREE.Vector3(from.x + 6, 0, from.z + 8));
    this.game.travel?.teleportTo(from.x + 4, from.z + 14);
  }
  spawnCaravan(q, start) {
    const to = CIRCLES.find((c) => c.id === q.to), end = new THREE.Vector3(to.x, 0, to.z);
    q.ambush = this.game.spawner.typesForRegion(to.region === 'wilds' ? 'aurelia' : to.region);
    q.level = Math.max(1, this.game.player.level - 1);
    const c = new Caravan(this.game.world, planRoute(this.game.world, start, end) || [start, end], q);
    c.pos.y = this.game.world.getHeight(c.pos.x, c.pos.z);
    this.game.world.add(c);
    return c;
  }
  completeEscort(c) { const q = this.d.active.find((x) => x.id === c.quest.id); if (q) { q.progress = 1; this.checkComplete(q); } }
  failEscort(c) { const q = this.d.active.find((x) => x.id === c.quest?.id); if (q) { this.d.active = this.d.active.filter((x) => x !== q); bus.emit('toast', { text: '❌ The caravan was destroyed. Quest failed.', cls: 'levelup' }); } }
  onKill(e) {
    for (const q of this.d.active) {
      if ((q.type === 'kill' || q.type === 'boss') && e.type === q.target && (e.lastHitBy?.team === 'player')) { q.progress++; this.checkComplete(q); }
    }
    // rivals compete for points
    for (const P of this.rivals) if (Math.random() < 0.02) P.points += randInt(5, 30);
  }
  onItem(id, n) { for (const q of this.d.active) if (q.type === 'gather' && q.target === id) { q.progress = Math.min(q.n, this.game.inventory.count(id)); this.checkComplete(q); } }
  onDungeonCleared(id) { for (const q of this.d.active) if (q.type === 'dungeon' && q.target === id) { q.progress = 1; this.checkComplete(q); } }
  onCraft() {}
  checkComplete(q) {
    if (q.progress < q.n) return;
    if (q.type === 'gather' && !this.game.inventory.remove(q.target, q.n)) return;
    this.d.active = this.d.active.filter((x) => x !== q);
    const edictMul = this.game.kingdom?.edictActive('freepass') ? 1.5 : 1;
    this.game.player.addGold(q.gold);
    this.game.player.addXp(q.xp, 'quest');
    this.addPoints(Math.round(q.pts * edictMul));
    this.d.completed++;
    if (Math.random() < 0.4) this.game.inventory.add(pick(['potion_hp', 'hi_potion', 'taming_charm', 'potion_mp']), 1);
    bus.emit('toast', { text: `✅ Quest Complete: ${q.title} (+${q.gold}g, +${Math.round(q.pts * edictMul)} guild pts)`, cls: 'levelup' });
    this.game.audio.play('levelup');
  }
  questTarget(q) {
    if (q.loc) return { x: q.loc[0], z: q.loc[1] };
    if (q.type === 'escort') { const c = this.game.world.entities.find((e) => e.kind === 'caravan' && e.quest?.id === q.id); if (c) return { x: c.pos.x, z: c.pos.z }; const to = CIRCLES.find((x) => x.id === q.to); return { x: to.x, z: to.z }; }
    return null;
  }
  update(dt) {
    this.d.boardT -= dt;
    if (this.d.boardT <= 0) this.refreshBoard();
    this.escT = (this.escT || 0) - dt;
    if (this.escT <= 0) {   // an accepted escort whose caravan is not in the world (reloaded save): bring it back where it stood
      this.escT = 3;
      for (const q of this.d.active) if (q.type === 'escort' && !this.game.dungeon?.active && !this.game.world.entities.some((e) => e.kind === 'caravan' && e.quest?.id === q.id)) {
        const from = CIRCLES.find((c) => c.id === q.from), at = q.at || [from.x + 6, from.z + 8, 900];
        const c = this.spawnCaravan(q, new THREE.Vector3(at[0], 0, at[1])); c.hp = Math.max(c.maxHp * 0.3, at[2]);
      }
    }
    for (const P of this.rivals) {
      const wp = P.waypoints[P.wi]; if (!wp) continue;
      const leader = P.ents[0];
      if (!leader) continue;
      const busy = this.game.world.nearestHostile(leader.pos, 'militia', 22, null, -1);
      if (busy) continue;
      const dx = wp.x - P.center.x, dz = wp.z - P.center.z, d = Math.hypot(dx, dz);
      if (d < 4) P.wi = (P.wi + 1) % P.waypoints.length;
      else { P.center.x += dx / d * 4 * dt; P.center.z += dz / d * 4 * dt; }
      // teleport if far from everything to keep CPU sane
      if (leader.pos.distanceTo(P.center) > 60) for (const e of P.ents) e.pos.set(P.center.x, this.game.world.getHeight(P.center.x, P.center.z), P.center.z);
    }
  }
  leaderboard() {
    const me = { name: `${this.game.player.name} (You)`, rank: this.rankName, points: this.d.points, me: true };
    return [me, ...this.rivals.map((r) => ({ name: r.name, rank: r.rank, points: r.points }))].sort((a, b) => b.points - a.points);
  }
}
void REGIONS;
