import * as THREE from 'three';
import { Window } from '../ui/Window.js';
import { bus } from '../core/EventBus.js';

// ================================================================================================
// Expansion 3 · 50 named Artifacts (F → SSS). Each has stat multipliers and one special effect.
// Sources: world bosses, mini-bosses, Red Gates, dungeons, the Abyss, Noble House vaults and the
// ancient ruins revealed by residents' Artifact Clues. Three can be equipped at once.
// ================================================================================================
export const RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];
export const RANK_COLOR = { F: '#9a9a9a', E: '#8ad08a', D: '#60c0ff', C: '#4a8aff', B: '#c070ff', A: '#ff70b0', S: '#ffb340', SS: '#ff6040', SSS: '#ffe060' };
const RK = Object.fromEntries(RANKS.map((r, i) => [r, i]));
// effect kinds (all handled by ArtifactSystem below)
const FX = {
  chain: (v) => `${Math.round(v * 100)}% chance on hit to arc lightning to 3 foes`,
  heal: (v) => `Kills restore ${Math.round(v * 100)}% HP`,
  barrier: (v) => `Below 30% HP: a ${Math.round(v * 100)}% max-HP barrier (60 s cooldown)`,
  nova: (v) => `Every 8 s: an arcane nova dealing ${Math.round(v * 100)}% ATK around you`,
  timestop: (v) => `Ultimates freeze nearby foes in time for ${v} s`,
  revive: () => 'Once every 10 minutes, survive a fatal blow at 30% HP',
  soul: (v) => `Each kill: +${(v * 100).toFixed(1)}% ATK (stacks 30×, this session)`,
  blade: (v) => `Every 5 s a spectral blade strikes the nearest foe for ${Math.round(v * 100)}% ATK`,
  refund: (v) => `${Math.round(v * 100)}% chance for skills to cost no mana`,
  breath: (v) => `${Math.round(v * 100)}% chance on hit to breathe dragonfire in a cone`,
};
// [name, rank, stats, effect, value, source]
const RAW = [
  ['Rusted Lucky Coin', 'F', { gold: 0.1 }, 'refund', 0.04, 'drop'], ['Traveller\'s Charm', 'F', { spd: 0.04 }, 'heal', 0.02, 'drop'], ['Cracked Mana Bead', 'F', { mp: 0.08 }, 'refund', 0.05, 'drop'], ['Wooden Ward Totem', 'F', { def: 0.06 }, 'barrier', 0.08, 'drop'],
  ['Slime Core Pendant', 'E', { hp: 0.08 }, 'heal', 0.03, 'drop'], ['Wolf-Fang Necklace', 'E', { atk: 0.05 }, 'breath', 0.04, 'drop'], ['Novice\'s Spellbook', 'E', { mp: 0.1 }, 'nova', 0.4, 'drop'], ['Goblin King\'s Thimble', 'E', { gold: 0.15 }, 'refund', 0.06, 'drop'], ['Stormglass Shard', 'E', { crit: 0.03 }, 'chain', 0.05, 'drop'],
  ['Moonleaf Circlet', 'D', { mp: 0.12, cdr: 0.03 }, 'refund', 0.08, 'dungeon'], ['Iron Saint\'s Gauntlet', 'D', { def: 0.1, hp: 0.06 }, 'barrier', 0.12, 'dungeon'], ['Ember Heart', 'D', { atk: 0.07 }, 'breath', 0.06, 'dungeon'], ['Phantom Thief\'s Gloves', 'D', { crit: 0.05, gold: 0.1 }, 'blade', 0.4, 'dungeon'], ['Bone-Carved Rosary', 'D', { hp: 0.1 }, 'heal', 0.04, 'dungeon'], ['Thunderbird Feather', 'D', { spd: 0.06 }, 'chain', 0.08, 'dungeon'],
  ['Twin Serpent Bangle', 'C', { atk: 0.08, crit: 0.04 }, 'chain', 0.1, 'redgate'], ['Glacier Heart Locket', 'C', { def: 0.12, mp: 0.1 }, 'barrier', 0.15, 'redgate'], ['Vampire\'s Signet', 'C', { lifesteal: 0.04, atk: 0.06 }, 'heal', 0.05, 'redgate'], ['Clockwork Compass', 'C', { spd: 0.08, cdr: 0.05 }, 'refund', 0.1, 'redgate'], ['Wyvern-Scale Buckler', 'C', { def: 0.15 }, 'breath', 0.08, 'redgate'], ['Grimoire of Lesser Stars', 'C', { mp: 0.15 }, 'nova', 0.7, 'redgate'],
  ['Silverleaf Heirloom Brooch', 'B', { hp: 0.12, mp: 0.12 }, 'heal', 0.06, 'vault'], ['Ironhelm Forge-Hammer Pin', 'B', { atk: 0.1, def: 0.1 }, 'nova', 0.9, 'vault'], ['Black Rose of House Vane', 'B', { crit: 0.08, atk: 0.08 }, 'blade', 0.7, 'vault'], ['Dawn-Sigil of House Lumina', 'B', { hp: 0.15, cdr: 0.05 }, 'barrier', 0.2, 'vault'], ['Crimson Oath of House Draven', 'B', { atk: 0.12, lifesteal: 0.03 }, 'soul', 0.004, 'vault'], ['Nocturne Blood Chalice', 'B', { lifesteal: 0.06, mp: 0.1 }, 'heal', 0.07, 'vault'],
  ['Wind-God\'s Sandals', 'A', { spd: 0.14, cdr: 0.06 }, 'chain', 0.14, 'ruin'], ['Eye of the Tempest', 'A', { crit: 0.1, atk: 0.1 }, 'chain', 0.18, 'ruin'], ['Heart of the World-Tree', 'A', { hp: 0.22, mp: 0.15 }, 'heal', 0.08, 'ruin'], ['Abyss-Gazer Monocle', 'A', { crit: 0.12, boss: 0.1 }, 'blade', 0.9, 'elite'], ['Titan\'s Shoulder Seal', 'A', { def: 0.2, hp: 0.15 }, 'barrier', 0.25, 'elite'], ['Pyre-Lord\'s Ember Crown', 'A', { atk: 0.14 }, 'breath', 0.12, 'elite'],
  ['Chronos Hourglass', 'S', { cdr: 0.15, spd: 0.1 }, 'timestop', 3, 'boss'], ['Soul-Eater Gram', 'S', { atk: 0.2, lifesteal: 0.05 }, 'soul', 0.006, 'boss'], ['Mjölnir Fragment', 'S', { atk: 0.15, crit: 0.08 }, 'chain', 0.22, 'boss'], ['Lich King\'s Phylactery', 'S', { mp: 0.3, cdr: 0.1 }, 'revive', 1, 'boss'], ['Behemoth\'s Primal Horn', 'S', { hp: 0.3, def: 0.15 }, 'nova', 1.4, 'boss'], ['Sunfall Prism', 'S', { atk: 0.18, mp: 0.15 }, 'refund', 0.2, 'ruin'],
  ['Aegis of the First Emperor', 'SS', { def: 0.3, hp: 0.3 }, 'barrier', 0.4, 'abyss'], ['Excalibur\'s Broken Hilt', 'SS', { atk: 0.25, crit: 0.12 }, 'blade', 1.5, 'abyss'], ['Seraph\'s Halo of Judgement', 'SS', { hp: 0.2, boss: 0.2 }, 'nova', 2, 'abyss'], ['Gungnir\'s Promise', 'SS', { crit: 0.18, atk: 0.2 }, 'chain', 0.3, 'boss'], ['Mirror of Tsukuyomi', 'SS', { cdr: 0.2, mp: 0.25 }, 'timestop', 4, 'ruin'], ['Demon Lord\'s Black Grail', 'SS', { lifesteal: 0.1, atk: 0.2 }, 'soul', 0.008, 'boss'],
  ['Crown of the Abyssal Dragon', 'SSS', { atk: 0.35, hp: 0.3, boss: 0.25 }, 'breath', 0.25, 'abyss'], ['Astral Dragon Heartstone', 'SSS', { mp: 0.5, cdr: 0.2 }, 'nova', 3, 'abyss'], ['Genesis Codex', 'SSS', { atk: 0.3, mp: 0.3, cdr: 0.15 }, 'refund', 0.35, 'ruin'], ['Hourglass of the End of Time', 'SSS', { spd: 0.2, cdr: 0.25 }, 'timestop', 6, 'abyss'], ['Ouroboros Ring of Eternity', 'SSS', { hp: 0.4, def: 0.3 }, 'revive', 1, 'abyss'],
];
export const ARTIFACTS = RAW.map(([name, rank, stats, fx, v, src], i) => ({ id: 'art' + i, name, rank, stats, fx, v, src, desc: FX[fx](v) }));
export const ART_MAP = new Map(ARTIFACTS.map((a) => [a.id, a]));
const SRC_TEXT = { drop: 'Rare drop from any monster', dungeon: 'Dungeon guardian hoards', redgate: 'Red Gate pocket dimensions', vault: 'Noble House vaults', ruin: 'Ancient ruins (follow residents\' Artifact Clues)', elite: 'Mini-bosses', boss: 'World Bosses', abyss: 'The 7-Layer Abyss' };
// Ancient ruin sites revealed one per Artifact Clue
export const RUINS = [[-330, -390], [380, 140], [-410, 230], [1700, 120], [2250, -560], [-420, 1820], [180, 2010], [-120, 2250]];

export class ArtifactSystem {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    exp.d.art = exp.d.art || { owned: [], eq: [null, null, null], found: {} };
    this.d = exp.d.art;
    this.soul = 0; this.cds = { barrier: 0, nova: 8, blade: 5, revive: 0 }; this.reliq = new Map();
    this.ui = new ArtifactUI(game, this); game.ui.windows.push(this.ui);
    bus.on('kill', (e) => this.onKill(e));
    bus.on('skill:cast', ({ ult }) => this.onCast(ult));
    const G = game.guild, dc = G.onDungeonCleared.bind(G);
    G.onDungeonCleared = (id) => { dc(id); this.drop(id === 'redgate' ? 'redgate' : id.startsWith('abyss') ? 'abyss' : 'dungeon'); };
    this.vaults();
  }
  has(fx) { return this.d.eq.map((id) => ART_MAP.get(id)).filter((a) => a && a.fx === fx); }
  give(a, why) {
    if (!a || this.d.owned.includes(a.id)) return false;
    this.d.owned.push(a.id);
    const free = this.d.eq.indexOf(null); if (free >= 0) this.d.eq[free] = a.id;
    this.game.expansion?.banner(`🏺 ${a.rank}-RANK ARTIFACT: ${a.name.toUpperCase()}`, `${why || 'OBTAINED'} · ${a.desc.toUpperCase()}`, RANK_COLOR[a.rank]);
    this.game.audio?.play('levelup'); this.game.player.recalc(false); this.game.state.save();
    return true;
  }
  drop(src, minRank = 0) {
    const pool = ARTIFACTS.filter((a) => a.src === src && !this.d.owned.includes(a.id) && RK[a.rank] >= minRank);
    const any = pool.length ? pool : ARTIFACTS.filter((a) => !this.d.owned.includes(a.id) && RK[a.rank] >= minRank && RK[a.rank] <= RK.SS);
    if (!any.length) return null;
    const a = any[Math.floor(Math.random() * any.length)];
    this.give(a, { boss: 'WORLD BOSS SPOILS', elite: 'MINI-BOSS SPOILS', redgate: 'RED GATE CLEARED', dungeon: 'GUARDIAN\'S HOARD', abyss: 'FROM THE ABYSS', vault: 'NOBLE VAULT OPENED', ruin: 'ANCIENT RELIQUARY', drop: 'LUCKY FIND' }[src]);
    return a;
  }
  onKill(e) {
    const pl = this.game.player;
    if (e?.worldBoss) this.drop('boss');
    else if (e?.elite && Math.random() < 0.35) this.drop('elite');
    else if (e?.team === 'enemy' && Math.random() < 0.004) this.drop('drop');
    if (e?.team === 'enemy') {
      for (const a of this.has('heal')) pl.hp = Math.min(pl.maxHp, pl.hp + pl.maxHp * a.v);
      const s = this.has('soul'); if (s.length && this.soul < 30) { this.soul++; pl.recalc(false); }
    }
  }
  onCast(ult) {
    const g = this.game, pl = g.player;
    for (const a of this.has('refund')) if (Math.random() < a.v) { pl.mp = pl.maxMp; break; }
    if (ult) for (const a of this.has('timestop')) {
      g.fx.slowMo(0.35, 0.6); g.expansion?.banner('⏳ TIME STOP', a.name.toUpperCase(), '#9ae8ff');
      const frozen = g.world.hostilesOf('player').filter((e) => e.pos.distanceToSquared(pl.pos) < 30 * 30);
      for (const e of frozen) e.localTime = 0.05;
      setTimeout(() => { for (const e of frozen) e.localTime = 1; }, a.v * 1000);
    }
  }
  // hit-based effects (called from the Expansion damage hook)
  onPlayerHit(target, amount) {
    const g = this.game, pl = g.player, W = g.world;
    for (const a of this.has('chain')) if (Math.random() < a.v) {
      const foes = W.hostilesOf('player').filter((e) => e !== target && e.pos.distanceToSquared(target.pos) < 12 * 12).slice(0, 3);
      for (const f of foes) { W.damage(f, amount * 0.5, { source: null, element: 'lightning' }); g.fx.flash(f.pos.clone().setY(f.pos.y + 1), 0xffe94a, 1.5, 0.2); }
    }
    for (const a of this.has('breath')) if (Math.random() < a.v) {
      const f = new THREE.Vector3(Math.sin(pl.facing), 0, Math.cos(pl.facing));
      for (const e of W.hostilesOf('player')) { const d = e.pos.clone().sub(pl.pos); const l = d.length(); if (l < 9 && d.normalize().dot(f) > 0.6) W.damage(e, pl.atk * 1.6, { source: null, element: 'fire' }); }
      g.particles.burst({ pos: pl.pos.clone().addScaledVector(f, 3).setY(pl.pos.y + 1.2), count: 30, color: 0xff6020, color2: 0xffd040, speed: 10, life: 0.5, size: 0.7 });
    }
  }
  tryRevive(pl) {
    if (!this.has('revive').length || this.cds.revive > 0) return false;
    this.cds.revive = 600; pl.alive = true; pl.hp = pl.maxHp * 0.3; pl.invuln = 3;
    this.game.fx.pillar(pl.pos, 0xffe060, 3, 40, 1.2);
    this.game.expansion?.banner('🏺 ARTIFACT RESURRECTION', this.has('revive')[0].name.toUpperCase(), '#ffe060');
    return true;
  }
  applyStats(pl) {
    const t = { atk: 0, hp: 0, mp: 0, def: 0, spd: 0, crit: 0, cdr: 0, lifesteal: 0, gold: 0, boss: 0 };
    for (const id of this.d.eq) { const a = ART_MAP.get(id); if (a) for (const [k, v] of Object.entries(a.stats)) t[k] += v; }
    t.atk += this.soul * (this.has('soul')[0]?.v || 0);
    pl.atk *= 1 + t.atk; pl.maxHp = Math.round(pl.maxHp * (1 + t.hp)); pl.maxMp = Math.round(pl.maxMp * (1 + t.mp)); pl.def *= 1 + t.def; pl.speed *= 1 + t.spd;
    const P = pl.passive; P.crit = (P.crit || 0) + t.crit; P.cdr = Math.min(0.65, (P.cdr || 0) + t.cdr); P.lifesteal = (P.lifesteal || 0) + t.lifesteal; P.gold = (P.gold || 0) + t.gold; P.boss = (P.boss || 0) + t.boss;
  }
  // Noble House vaults and ancient ruin reliquaries
  vaults() {
    const g = this.game, R = this.exp.residents;
    for (const rec of R.records.filter((r) => r.noble)) {
      const key = rec.noble.key, pos = rec.door.clone().add(new THREE.Vector3(3, 0, 0));
      g.world.interactables.push({ pos, r: 3, label: `🏺 ${rec.noble.name} Vault`, kind: 'vault', cond: () => !this.d.found['vault:' + key], action: () => {
        const rep = this.exp.cityLife?.d.rep[key], fr = R.d.friend[rec.id] || 0, ok = (rep ?? fr) >= 40 || fr >= 60 || g.state.creative;
        if (!ok) { g.ui.dialog.show({ name: `${rec.noble.name} Vault`, sub: 'Sealed vault', icon: '🔒' }, `The vault is sealed with the ${rec.noble.name} crest. Earn the family's trust (standing 40+, or 60 friendship with ${rec.owner}) and they will open it for you.`, []); return; }
        this.d.found['vault:' + key] = true; this.drop('vault');
      } });
    }
  }
  ruinsRevealed() { return Math.min(RUINS.length, this.exp.residents.d.clues || 0); }
  targets() { const out = []; for (let i = 0; i < this.ruinsRevealed(); i++) if (!this.d.found['ruin' + i]) out.push({ x: RUINS[i][0], z: RUINS[i][1] }); return out; }
  update(dt) {
    const g = this.game, pl = g.player, W = g.world;
    for (const k in this.cds) this.cds[k] -= dt;
    if (!pl.alive) return;
    if (this.cds.barrier <= 0 && pl.hp < pl.maxHp * 0.3) for (const a of this.has('barrier')) { this.cds.barrier = 60; pl.shield = Math.max(pl.shield || 0, pl.maxHp * a.v); g.fx.ring(pl.pos, 0x9ae8ff, 4, 0.6); break; }
    if (this.cds.nova <= 0) { this.cds.nova = 8; for (const a of this.has('nova')) { let n = 0; for (const e of W.hostilesOf('player')) if (e.pos.distanceToSquared(pl.pos) < 81) { W.damage(e, pl.atk * a.v, { source: null, element: 'void' }); n++; } if (n) g.fx.ring(pl.pos, 0xc080ff, 9, 0.5); } }
    if (this.cds.blade <= 0) { this.cds.blade = 5; for (const a of this.has('blade')) { const e = W.nearestHostile(pl.pos, 'player', 20, null, -1); if (e) { W.damage(e, pl.atk * a.v, { source: null, element: 'spatial' }); g.fx.flash(e.pos.clone().setY(e.pos.y + 1.2), 0xa0e8ff, 1.6, 0.25); } } }
    // ancient ruins: a guardian and a reliquary appear once you arrive at a revealed site
    for (let i = 0; i < this.ruinsRevealed(); i++) {
      if (this.d.found['ruin' + i] || this.reliq.has(i)) continue;
      const [x, z] = RUINS[i]; if (Math.hypot(x - pl.pos.x, z - pl.pos.z) > 70) continue;
      const y = g.terrain.getHeight(x, z), pos = new THREE.Vector3(x, y, z);
      const guard = g.spawner.spawnEnemy('golem', pos.clone().add(new THREE.Vector3(5, 0, 0)), pl.level + 4);
      if (guard) { guard.name = 'Ancient Reliquary Warden'; guard.maxHp *= 3; guard.hp = guard.maxHp; guard.elite = true; }
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.1), new THREE.MeshToonMaterial({ color: 0x8a7a5a })); m.position.copy(pos).setY(y + 0.55); g.renderer.scene.add(m);
      this.reliq.set(i, m);
      g.world.interactables.push({ pos, r: 3.5, label: 'Open the Ancient Reliquary', kind: 'ruin', cond: () => !this.d.found['ruin' + i], action: () => {
        if (guard?.alive) { bus.emit('toast', { text: 'The Reliquary Warden still guards it!' }); return; }
        this.d.found['ruin' + i] = true; m.removeFromParent(); this.drop('ruin');
      } });
      bus.emit('toast', { text: '🏛 You found the ancient ruin from the Artifact Clue!' });
    }
  }
}

export class ArtifactUI extends Window {
  constructor(game, S) { super(game, '🏺 Artifact Vault', [['equip', '⚜ Equip (3 slots)'], ['codex', '📜 Codex of 50']]); this.S = S; this.sel = null; }
  card(a, owned) {
    return `<div class="card ${owned ? '' : 'dim'}" ${owned ? `data-art="${a.id}"` : ''} style="border-color:${owned ? RANK_COLOR[a.rank] : ''}"><div class="t"><span style="color:${RANK_COLOR[a.rank]};font-weight:900">[${a.rank}]</span> ${owned ? a.name : '???'}</div>
      <div class="s">${owned ? Object.entries(a.stats).map(([k, v]) => `+${Math.round(v * 100)}% ${k.toUpperCase()}`).join(' · ') : 'Undiscovered'}</div><div class="s">${owned ? '✦ ' + a.desc : 'Source: ' + SRC_TEXT[a.src]}</div></div>`;
  }
  renderBody(B) {
    const S = this.S, d = S.d;
    this.extra.innerHTML = `<span class="muted">${d.owned.length}/50 found · Clues ${S.exp.residents.d.clues || 0} · Ruins revealed ${S.ruinsRevealed()}</span>`;
    if (this.tab === 'equip') {
      B.innerHTML = `<div class="row" style="gap:8px;margin-bottom:8px">${d.eq.map((id, i) => { const a = ART_MAP.get(id); return `<div class="card" style="flex:1;min-width:140px;border-color:${a ? RANK_COLOR[a.rank] : ''}"><div class="t">Slot ${i + 1}</div><div class="s">${a ? `<b style="color:${RANK_COLOR[a.rank]}">[${a.rank}] ${a.name}</b><br>${a.desc}` : '— empty —'}</div>${a ? `<button class="btn small" data-un="${i}">Unequip</button>` : ''}</div>`; }).join('')}</div>
        <div class="muted" style="font-size:12px;margin-bottom:6px">Tap an owned artifact to equip it in the first free slot (or replace slot 1).</div>
        <div class="cards">${d.owned.map((id) => this.card(ART_MAP.get(id), true)).join('') || '<div class="muted">No artifacts yet. Defeat World Bosses, clear Red Gates, open Noble vaults and follow Artifact Clues to ancient ruins.</div>'}</div>`;
      this.on('[data-un]', 'click', (n) => { d.eq[+n.dataset.un] = null; this.game.player.recalc(false); this.render(); });
      this.on('[data-art]', 'click', (n) => { const id = n.dataset.art; if (d.eq.includes(id)) return; const i = d.eq.indexOf(null); d.eq[i >= 0 ? i : 0] = id; this.game.player.recalc(false); this.render(); });
    } else {
      B.innerHTML = `${RANKS.slice().reverse().map((r) => `<div class="h2" style="color:${RANK_COLOR[r]}">${r}-Rank</div><div class="cards">${ARTIFACTS.filter((a) => a.rank === r).map((a) => this.card(a, d.owned.includes(a.id))).join('')}</div>`).join('')}`;
    }
  }
}
