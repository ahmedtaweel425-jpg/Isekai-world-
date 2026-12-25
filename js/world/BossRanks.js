import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { REGIONS } from './Regions.js';
import { HEROINES } from '../story/HeroineData.js';
import { pick, rand } from '../core/utils.js';
import { xpUnit, BOSS_KE, FIRST_KE } from '../progression/XpCurve.js';

// ================================================================================================
// Task 6 · Boss Ranks. Six ranks — Ferocious, Predator, Tyrant, Cataclysm, Sovereign, Eternal — are
// given to every boss (world bosses, mini-bosses, dungeon / Abyss / Red Gate guardians, story bosses,
// the Academy sentinels, ruin wardens, bounties and legion generals). A rank sets:
//   • durability & damage, normalised to a reference hero of the boss's own level (so a Lv 22 world
//     boss and a Lv 999 Abyss lord feel like their rank, not like their raw level formula);
//   • resistance to %-max-HP damage-over-time;
//   • telegraphed signature attacks (each rank adds its own on top of the ranks below);
//   • phase breaks, enrage, barriers and the Eternal Judgment;
//   • rewards (first victory vs repeat victory) and which evolution trials the kill counts for.
// Nothing here adds a boss; every attack reuses BossDirector zones (red telegraph circles).
// ================================================================================================
// Task 6.1 rebalance: durability rises ~1.35× per rank (35 → 160 effective hits, barriers included), while
// danger comes from mechanics — faster cadence, more signature moves, harder-hitting telegraphs, enrage,
// phase breaks, barriers, Judgment and Starfall. cap / capT = the most one boss hit may remove (share of the
// hero's Max HP) for untelegraphed / telegraphed damage — no rank can one-shot a hero from full HP.
export const RANKS = [
  { key: 'ferocious', dps: 0.03, dotCap: 0.02, name: 'Ferocious', icon: '◆', color: '#7fe07a', hits: 35, die: 14, cap: 0.15, capT: 0.27, dot: 0.15, cad: 9.0, sig: 0.2, gold: 40, desc: 'Entry-level boss. Telegraphed slams — learn to read the red circles.' },
  { key: 'predator', dps: 0.045, dotCap: 0.03, name: 'Predator', icon: '◆◆', color: '#ffd23a', hits: 50, die: 10, cap: 0.2, capT: 0.38, dot: 0.12, cad: 7.5, sig: 0.35, gold: 90, desc: 'Aggressive hunter. Line pounces — step sideways, not back.' },
  { key: 'tyrant', dps: 0.06, dotCap: 0.04, name: 'Tyrant', icon: '◆◆◆', color: '#ff8a2a', hits: 70, die: 8, cap: 0.26, capT: 0.5, dot: 0.1, cad: 6.5, sig: 0.45, gold: 200, desc: 'Crushing blows and an enrage at half HP that speeds up every attack.' },
  { key: 'cataclysm', dps: 0.075, dotCap: 0.05, name: 'Cataclysm', icon: '✦', color: '#ff3a5a', hits: 95, die: 6.5, cap: 0.32, capT: 0.62, dot: 0.08, cad: 6.0, sig: 0.55, gold: 450, desc: 'Area-denial fields, phase breaks at 66% / 33%, and an opening after each field.' },
  { key: 'sovereign', dps: 0.09, dotCap: 0.06, name: 'Sovereign', icon: '✦✦', color: '#c070ff', hits: 125, die: 5.5, cap: 0.38, capT: 0.74, dot: 0.06, cad: 5.5, sig: 0.65, gold: 1000, desc: 'Barriers at each phase and cross-shaped Royal Decrees. Break the barrier, punish the opening.' },
  { key: 'eternal', dps: 0.105, dotCap: 0.07, name: 'Eternal', icon: '✦✦✦', color: '#fff3a0', hits: 160, die: 4.5, cap: 0.45, capT: 0.85, dot: 0.04, cad: 5.0, sig: 0.75, gold: 2500, desc: 'Starfall chases you; Eternal Judgment blasts the arena — stand at its feet, then strike while it is exposed.' },
];
export const RANK_IDX = Object.fromEntries(RANKS.map((r, i) => [r.key, i]));
export const rankByKey = (k) => RANKS[RANK_IDX[k] ?? 0];

// Reference hero measured in-game (Task 6 calibration): swordsman, gear tier min(4, Lv/6) on every slot,
// evolution tier reached at its level, no artifacts. [Lv, ATK, Max HP, DEF, damage reduction]
const REF = [[1, 30.1, 196, 31, 0], [5, 38.6, 301, 39, 0], [10, 59.4, 468, 62.1, 0], [20, 135.3, 920, 134.3, 0], [30, 208.9, 1333, 198.7, 0], [50, 374.3, 2542, 264, 0], [80, 597.2, 4109, 333.4, 0], [120, 895.3, 5957, 428.5, 0], [160, 1572.2, 9944, 598.1, 0], [220, 2373.4, 13850, 770.9, 0], [300, 3689, 19492, 1012.5, 0], [400, 6877.4, 32690, 1599, 0.15], [500, 9858, 42920, 2007, 0.15], [650, 20430.6, 80011, 3552, 0.15], [820, 30611.1, 109207, 4631.8, 0.15], [900, 36108.8, 124186, 5172, 0.15], [999, 43538.4, 143821, 5868.8, 0.15], [1000, 81781.9, 216039, 8814, 0.15]];   // 999 → 1000 = Tier 6 (×3)
export function refHero(L) {
  L = Math.max(1, Math.min(1000, L));
  let i = 0; while (i < REF.length - 2 && REF[i + 1][0] < L) i++;
  const a = REF[i], b = REF[i + 1], t = (L - a[0]) / (b[0] - a[0]);
  const lg = (x, y) => Math.exp(Math.log(x) + (Math.log(y) - Math.log(x)) * t);
  return { atk: lg(a[1], b[1]), hp: lg(a[2], b[2]), def: a[3] + (b[3] - a[3]) * t, red: a[4] + (b[4] - a[4]) * t };
}
// average basic hit ÷ (ATK after the boss's DEF), measured in-game for the reference hero (Task 6.1 calibration,
// ~400 hits pooled from 4 runs): ≈ 1.6 up to Lv 50 (short combos), rising to ≈ 2.15 by Lv 650–820 as combo
// finishers, crit and skill-weapon scaling grow. Single short samples scatter ±15% (crits).
const HIT_KS = [[1, 1.6], [50, 1.6], [300, 1.8], [650, 2.1], [820, 2.15], [1000, 2.1]];
export function hitK(L) { let i = 0; while (i < HIT_KS.length - 2 && HIT_KS[i + 1][0] < L) i++; const a = HIT_KS[i], b = HIT_KS[i + 1], t = Math.max(0, Math.min(1, (L - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * t; }
const ENEMY_HIT_K = 1.2;      // average enemy attack multiplier (atk.dmg)

// --------------------------------------------------------------------------------- rank assignment
const band = (L, cuts) => { let i = 0; while (i < cuts.length && L >= cuts[i]) i++; return RANKS[i].key; };
const GUARDIAN_CUTS = [15, 45, 200, 450, 900];          // dungeon & Abyss guardians by dungeon level
const ELITE_CUTS = [14, 60, 200, 450];                  // named elites by their own level
export function guardianRank(level) { return band(level, GUARDIAN_CUTS); }
export const ELITE_CUTS_BAND = (level) => band(level, ELITE_CUTS);
export const FIXED_RANK = {
  wb_dragon: 'tyrant', wb_lich: 'tyrant', wb_behemoth: 'tyrant', wb_titan: 'tyrant', wb_azgaroth: 'tyrant', wb_demonlord: 'sovereign',
  fate_dragonlord: 'eternal', fate_god_solaria: 'eternal', fate_god_kragmor: 'eternal', fate_god_sylvaine: 'eternal', fate_god_morthis: 'eternal', hb_celestia: 'eternal',
  dg_redgate: 'tyrant', acad_vault_0: 'predator', acad_vault_1: 'cataclysm',
};
const BIOME_NAME = { dragon: 'Dragon Archipelago', calamity: 'Calamity Continent' };
export class BossRanks {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    exp.d.br = exp.d.br || { first: {}, kills: {} };   // first victories & kill counts per boss id
    this.d = exp.d.br; this.t = 0; this.live = new Set();
    bus.on('kill', (e) => this.onKill(e));
    // rank a boss right after it spawns (a microtask, so the caller's own tweaks — fate tags, legion and
    // bounty multipliers, names — are already applied); the periodic scan below is only a fallback
    const sp = game.spawner, spawn = sp.spawnEnemy.bind(sp);
    sp.spawnEnemy = (...a) => { const e = spawn(...a); if (e) queueMicrotask(() => { if (!e.rank && this.isRankable(e)) this.apply(e); }); return e; };
    this.patchHud();
    // Task 6.1: per-hit damage caps (no one-shots) and the EXPOSED window after a boss's biggest move
    const W = game.world, dmg = W.damage.bind(W);
    W.damage = (t, a, o = {}) => {
      const pl = game.player, src = o.source, by = src?._rk || src?.owner?._rk;   // a boss's summons share its limits
      if (t === pl && by && a > 0) {
        const R = by.R, tele = o.color === '#ff5060';
        if (o.dot) a = Math.min(a, pl.maxHp * R.dotCap);   // burn / poison ticks from a boss's skills scale with rank
        else a = Math.min(a, (tele ? R.capT : R.cap) * pl.maxHp * (100 + Math.max(0, pl.def || 0)) / 100);
        if (!tele) {   // pressure governor: untelegraphed damage (melee, native skills, DoT) is limited to R.dps of Max HP per second
          const rk = by, mit = 100 / (100 + Math.max(0, pl.def || 0)), f = a * mit / pl.maxHp, room = Math.max(0, R.dps * 3 - rk.heat);
          if (f > room) a *= Math.max(0.25, room / f);
          rk.heat += a * mit / pl.maxHp;
        }
      }
      else if (t?._rk?.exposed > 0 && src === pl) a *= 1.3;
      return dmg(t, a, o);
    };
  }
  // ---- identity ------------------------------------------------------------------------------
  bossId(e) {
    if (e._bid) return e._bid;
    const D = this.game.dungeon?.active, W = e.worldBoss, El = e.elite;
    let id = W?.id || El?.id || null;
    if (id === 'fg') id = `fg_${D?.id || 'dungeon'}`;
    if (!id) {
      const n = e.name || '';
      id = /Reliquary Warden/.test(n) ? 'ruin_warden' : /^🎯/.test(n) ? `bounty_${n.replace(/\W+/g, '_')}` : (e.isBoss && /General/.test(n)) ? 'legion_general' : `boss_${e.type}`;
    }
    return (e._bid = id);
  }
  rankFor(e) {
    const id = this.bossId(e), D = this.game.dungeon?.active;
    if (FIXED_RANK[id]) return FIXED_RANK[id];
    if (id.startsWith('hb_')) return 'cataclysm';
    if (id.startsWith('dg_')) return guardianRank(D?.level ?? e.level);
    if (id.startsWith('fg_')) { const r = RANK_IDX[guardianRank(D?.level ?? e.level)]; return RANKS[Math.max(0, r - 1)].key; }
    if (id === 'ruin_warden' || id === 'legion_general') return 'predator';
    if (id.startsWith('bounty_')) return e.level >= 14 ? 'predator' : 'ferocious';
    if (id.startsWith('mb_') || id.startsWith('acad_')) return band(e.level, ELITE_CUTS);
    return band(e.level, ELITE_CUTS);
  }
  faction(e) {
    const id = this.bossId(e), g = this.game, D = g.dungeon?.active, T = e.fateTag;
    if (id.startsWith('fate_god_') || T?.kind === 'god') return 'The Four World Gods';
    if (id === 'fate_dragonlord') return 'Dragon Archipelago';
    if (id === 'hb_celestia') return 'Interdimensional Shrine';
    if (id.startsWith('hb_')) { const H = HEROINES[id.slice(3)]; return H ? `${REGIONS[H.home]?.short || BIOME_NAME[H.home] || 'Astraea'} · Corrupted Heroine` : 'Corrupted Heroine'; }
    if (id.startsWith('acad_')) return 'Royal Grand Academy';
    if (id === 'legion_general') return 'Enemy Legion';
    if (id === 'ruin_warden') return 'Ancient Ruins';
    if (id.startsWith('bounty_')) return 'Wanted · Bounty Board';
    if (id === 'dg_redgate' || D?.id === 'redgate') return 'Red Gate Rift';
    if (D?.id?.startsWith('abyss')) return 'The Abyss';
    if (D) return REGIONS[D.region]?.short || BIOME_NAME[D.region] || 'Labyrinth';
    if (e.worldBoss?.region) return REGIONS[e.worldBoss.region]?.short || 'Astraea';
    return this.regionName(e.home?.x ?? e.pos.x, e.home?.z ?? e.pos.z);
  }
  regionName(x, z) {
    const b = this.game.planet?.biomeAt?.(x, z); if (BIOME_NAME[b]) return BIOME_NAME[b];
    const R = this.exp.rules?.habitatAt?.(x, z); if (R) return R;
    let best = null, bd = Infinity; for (const r of Object.values(REGIONS)) { const d = Math.hypot(x - r.x, z - r.z) / r.r; if (d < bd) { bd = d; best = r; } }
    return bd < 1.4 ? best.short : 'The Wilds';
  }
  isRankable(e) { return e && e.alive && e.team === 'enemy' && !e.tourney && (e.worldBoss || e.elite); }

  // ---- apply a rank once, the first time the boss is seen ---------------------------------
  apply(e) {
    const key = this.rankFor(e), R = rankByKey(key), L = Math.max(1, e.level || 1), H = refHero(L);
    e.rank = key; e.rankFaction = this.faction(e);
    // durability: R.hits average basic hits from a reference hero of the boss's level (after its DEF)
    const frac = e.maxHp ? e.hp / e.maxHp : 1, i = RANK_IDX[key], barriers = i >= 4 ? 1.2 : 1;   // Sovereign+: two 10% barriers are part of the budget
    e.maxHp = Math.round(R.hits / barriers * H.atk * hitK(L) * 100 / (100 + (e.def || 0)));
    e.hp = Math.max(1, Math.round(e.maxHp * frac));
    // damage: a basic attack takes 1/R.die of the reference hero's HP (after the hero's DEF)
    this.mit = (h) => 100 / (100 + h.def) * (1 - h.red);
    e.atk = H.hp / R.die / ENEMY_HIT_K / this.mit(H);
    e.xpValue = Math.round(xpUnit(L) * BOSS_KE[i] * (this.exp.threat?.rew || 1));   // Task 6.1: boss XP by rank
    e.dotMul = R.dot;                                          // %-max-HP DoT resistance
    e.speed *= 1 + RANK_IDX[key] * 0.05;                       // higher ranks press harder
    e._rk = { R, H, t: rand(2.5, 4), phase: 0, enraged: false, judge: 12, seen: false, exposed: 0, heat: 0 };
    this.live.add(e);
  }
  sigDmg(e, f) { const rk = e._rk; return rk.H.hp * f / this.mit(rk.H); }   // raw damage that removes f of the reference HP
  say(e, text, color) { const g = this.game; g.fx.damageNumber(e.pos.clone().setY(e.pos.y + e.height + 1.2), `⚠ ${text}`, { color: color || e._rk.R.color, crit: true }); }

  // ---- signature attacks (all telegraphed with BossDirector zones) -------------------------
  act(e, tgt) {
    const B = this.game.bosses, rk = e._rk, R = rk.R, i = RANK_IDX[e.rank], col = new THREE.Color(R.color).getHex();
    const moves = ['slam'];
    if (i >= 1) moves.push('pounce', 'pounce');
    if (i >= 2) moves.push('crush');
    if (i >= 3) moves.push('field');
    if (i >= 4) moves.push('decree');
    if (i >= 5) moves.push('starfall');
    const m = pick(moves), v = new THREE.Vector3();
    e.startAction?.(m === 'slam' || m === 'crush' ? 'attack' : 'roar', 0.9);
    switch (m) {
      case 'slam': this.say(e, 'SAVAGE SLAM'); B.zone(tgt.pos, 4.5, 1.35, this.sigDmg(e, R.sig * 0.6), e, col, { knock: 8 }); break;
      case 'pounce': {
        this.say(e, 'POUNCE');
        const dir = v.set(tgt.pos.x - e.pos.x, 0, tgt.pos.z - e.pos.z).normalize().clone();
        for (let k = 1; k <= 6; k++) B.zone(e.pos.clone().addScaledVector(dir, k * 3.2), 2.6, 1.0 + k * 0.05, this.sigDmg(e, R.sig * 0.3), e, col, { knock: 12 });   // segments overlap: ~2 hit a standing hero (≈ 0.6 × sig in total)
        this.game.caster.after(1.25, () => { if (e.alive) { e.pos.addScaledVector(dir, 14); e.pos.y = this.game.world.getHeight(e.pos.x, e.pos.z); } });
        break;
      }
      case 'crush': this.say(e, `${R.name.toUpperCase()}'S CRUSH`); B.zone(tgt.pos, 6.5, 1.55, this.sigDmg(e, R.sig), e, col, { knock: 16 }); break;
      case 'field': {
        this.say(e, 'CATACLYSM FIELD');
        const spots = [0, 1, 2].map(() => tgt.pos.clone().add(v.set(rand(-9, 9), 0, rand(-9, 9))));
        for (let w = 0; w < 3; w++) for (const s of spots) B.zone(s, 4.2, 1.3 + w * 1.6, this.sigDmg(e, R.sig * 0.4), e, col, { knock: 6 });
        this.expose(e, 1.3 + 2 * 1.6 + 0.2, 2.5);   // the boss holds the field — an opening
        break;
      }
      case 'decree': {
        this.say(e, 'ROYAL DECREE');
        for (let a = 0; a < 4; a++) { const d = v.set(Math.sin(a * Math.PI / 2 + e.facing), 0, Math.cos(a * Math.PI / 2 + e.facing)).clone(); for (let k = 1; k <= 7; k++) B.zone(e.pos.clone().addScaledVector(d, k * 3.6), 2.8, 1.3 + k * 0.04, this.sigDmg(e, R.sig * 0.5), e, col, { knock: 10 }); }
        break;
      }
      case 'starfall': {   // Eternal: five stars fall where the hero stands, one every 0.6 s — keep moving
        this.say(e, 'STARFALL — KEEP MOVING');
        for (let k = 0; k < 5; k++) this.game.caster.after(k * 0.6, () => { if (e.alive && tgt.alive) B.zone(tgt.pos.clone(), 3.6, 1.1, this.sigDmg(e, R.sig * 0.25), e, col, { knock: 6 }); });
        break;
      }
      default: break;
    }
    if (m === 'decree') this.expose(e, 1.6, 2.5);
  }
  // after its biggest moves a Cataclysm+ boss is EXPOSED for a moment: +30% damage taken
  expose(e, delay, dur) { this.game.caster.after(delay, () => { if (!e.alive) return; e._rk.exposed = dur; this.say(e, 'EXPOSED — STRIKE NOW', '#9affc0'); }); }
  judgment(e) {   // Eternal: a lethal arena blast with a safe ring at the boss's feet
    const g = this.game, R = e._rk.R;
    this.say(e, 'ETERNAL JUDGMENT — STAND AT ITS FEET OR GET OUT', '#ffffff');
    bus.emit('toast', { text: `⚠ ${e.name}: ETERNAL JUDGMENT in 2.5 s — stand right next to it, leave the circle, or dodge through it!`, color: '#fff3a0' });
    e.startAction?.('roar', 2.4);
    g.bosses.zone(e.pos, 26, 2.5, this.sigDmg(e, 1.25), e, new THREE.Color(R.color).getHex(), { inner: 4.5, knock: 20 });
    this.expose(e, 2.7, 3.5);
  }
  phaseBreak(e, n) {
    const g = this.game, R = e._rk.R, i = RANK_IDX[e.rank];
    e.invuln = Math.max(e.invuln || 0, 1.5); e.atk *= 1.08;
    g.fx.ring(e.pos, new THREE.Color(R.color).getHex(), 18, 0.8); g.rig.addShake(0.4);
    for (const h of g.world.hostilesOf(e.team)) { const d = h.pos.distanceTo(e.pos); if (d < 10) h.knockback?.(h.pos.clone().sub(e.pos).setY(0.6).normalize(), 14); }
    if (i >= 4) { e.shield = Math.max(e.shield || 0, e.maxHp * 0.1); this.say(e, 'SOVEREIGN AEGIS — BREAK THE BARRIER'); }
    bus.emit('toast', { text: `${R.icon} ${e.name} — ${n === 1 ? 'PHASE II' : 'FINAL PHASE'}${i >= 4 ? ' · a barrier shields it' : ''}`, color: R.color });
  }

  // ---- per frame -------------------------------------------------------------------------------
  update(dt) {
    const g = this.game, pl = g.player;
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.4;
      for (const e of g.world.entities) if (!e.rank && this.isRankable(e)) this.apply(e);
    }
    if (g.mode !== 'play') return;
    for (const e of this.live) {
      if (!e.alive || e.removeMe) { this.live.delete(e); continue; }
      const rk = e._rk, R = rk.R, i = RANK_IDX[e.rank], tgt = e.target;
      rk.heat = Math.max(0, rk.heat - R.dps * dt);
      if (!rk.seen && pl.alive && e.pos.distanceTo(pl.pos) < 55) {
        rk.seen = true;
        bus.emit('toast', { text: `${R.icon} ${R.name.toUpperCase()}-RANK BOSS · ${e.name} · ${e.rankFaction} — ${R.desc}`, color: R.color });
      }
      if (!tgt?.alive || e.stunned || e.pos.distanceTo(tgt.pos) > 40) continue;
      // phase breaks (Cataclysm+, for bosses without their own phase system) & enrage (Tyrant+)
      const f = e.hp / e.maxHp;
      if (i >= 3 && (e.phases || 1) <= 1) { const want = f < 0.34 ? 2 : f < 0.67 ? 1 : 0; if (want > rk.phase) { rk.phase = want; this.phaseBreak(e, want); } }
      else if (i >= 4 && (e.phases || 1) > 1 && (e.phase || 1) - 1 > rk.phase) { rk.phase = (e.phase || 1) - 1; e.shield = Math.max(e.shield || 0, e.maxHp * 0.1); this.say(e, 'SOVEREIGN AEGIS — BREAK THE BARRIER'); }
      if (i >= 2 && !rk.enraged && f < 0.5) { rk.enraged = true; e.enraged = true; e.speed *= 1.2; this.say(e, 'ENRAGED'); }
      if (rk.exposed > 0) rk.exposed -= dt;
      rk.t -= dt * (rk.enraged ? 1.35 : 1) * (rk.exposed > 0 ? 0.3 : 1);
      if (rk.t <= 0) { rk.t = R.cad * rand(0.85, 1.15); this.act(e, tgt); }
      if (i >= 5) { rk.judge -= dt; if (rk.judge <= 0) { rk.judge = rand(18, 22); this.judgment(e); } }
    }
  }

  // ---- rewards: first victory vs repeat ----------------------------------------------------------
  onKill(e) {
    if (!e.rank && e.team === 'enemy' && !e.tourney && (e.worldBoss || e.elite)) this.apply(e);   // killed before it was ever ranked
    if (!e.rank || e.lastHitBy?.team !== 'player') return;
    const g = this.game, id = this.bossId(e), R = rankByKey(e.rank), i = RANK_IDX[e.rank], first = !this.d.first[id];
    this.d.kills[id] = (this.d.kills[id] || 0) + 1;
    const lv = Math.max(1, e.level || 1), gold = Math.round(R.gold * (1 + lv / 20) * (first ? 3 : 1));
    g.player.addGold?.(gold, true);
    const MATS = [['wolf_pelt', 'spirit_essence'], ['spirit_essence', 'mithril_ore'], ['mithril_ore', 'golem_heart'], ['adamantite', 'dragon_scale'], ['dragon_scale', 'abyss_shard'], ['abyss_shard', 'demon_horn']][i];
    for (const m of MATS) g.inventory?.add?.(m, (first ? 3 : 1) + i, true);
    if (first) {
      this.d.first[id] = { at: Date.now(), rank: e.rank, name: e.name, lv };
      g.player.addXp?.(Math.round(xpUnit(lv) * FIRST_KE[i]), 'boss');
      this.exp.banner?.(`${R.icon} FIRST VICTORY · ${R.name.toUpperCase()}-RANK`, `${e.name.toUpperCase()} · +${gold.toLocaleString()} GOLD · ${MATS.join(' & ').replace(/_/g, ' ').toUpperCase()}`, R.color);
    } else bus.emit('toast', { text: `${R.icon} ${R.name} spoils: +${gold.toLocaleString()} gold, ${MATS.map((m) => m.replace(/_/g, ' ')).join(' & ')} ×${1 + i}`, color: R.color });
    bus.emit('bossRankKill', { e, id, rank: e.rank, first });
  }
  slainAtLeast(minRank) { let n = 0; for (const v of Object.values(this.d.first)) if (RANK_IDX[v.rank] >= RANK_IDX[minRank]) n++; return n; }

  // ---- UI: boss bar shows name · rank · faction · HP ---------------------------------------------
  patchHud() {
    const hud = this.game.ui?.hud; if (!hud?.update) return;
    const up = hud.update.bind(hud), E = hud.els;
    const bar = E?.boss; if (!bar) return;
    const badge = document.createElement('div'); badge.className = 'boss-rank'; bar.insertBefore(badge, bar.firstChild);
    hud.update = (...a) => {
      const r = up(...a);
      if (!bar.classList.contains('hidden')) {
        const g = this.game, pl = g.player, bossy = (e) => (e.isBoss || e.elite || e.tourney) && e.alive && e.team === 'enemy';
        const b = (pl.lockTarget && bossy(pl.lockTarget)) ? pl.lockTarget : g.world.entities.find((e) => bossy(e) && e.pos.distanceToSquared(pl.pos) < 80 * 80);
        const R = b?.rank && rankByKey(b.rank);
        badge.style.display = R ? '' : 'none';
        if (R) {
          const html = `<b style="color:${R.color};border-color:${R.color}">${R.icon} ${R.name.toUpperCase()}-RANK</b><span>${b.rankFaction || ''}</span>`;
          if (badge._h !== html) { badge.innerHTML = html; badge._h = html; }
          bar.style.setProperty('--rank', R.color); bar.dataset.rank = R.key;
          if (E.bossT && !E.bossT.textContent.includes('%')) E.bossT.textContent += `  ·  ${Math.max(0, Math.ceil(b.hp / b.maxHp * 100))}%`;
        } else delete bar.dataset.rank;
      }
      return r;
    };
  }
}
