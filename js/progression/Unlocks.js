import { bus } from '../core/EventBus.js';
import { SKILLS, SKILL_MAP } from '../skills/SkillDatabase.js';
import { CLASSES } from '../character/CharacterData.js';
import { EVOLUTION, CORE_CLASSES } from '../character/ClassSystem.js';
import { isZero, CLASS_SKILL_LEVELS, ULT_LEVEL, SLOT_LEVELS, KINGDOM_REQ } from '../core/Progression.js';
import { DUNGEONS } from '../world/Regions.js';
import { MINI_BOSSES, WORLD_BOSSES } from '../world/Bosses.js';
import { HEROINES, HEROINE_KEYS } from '../story/HeroineData.js';
import { archetypeOf } from '../combat/AnimeCombat.js';
import { evoReqs, TIER_NAMES, SIG, TIER_LABEL } from './EvolutionData.js';
import { RANKS as BOSS_RANKS, RANK_IDX, rankByKey, guardianRank, ELITE_CUTS_BAND } from '../world/BossRanks.js';
import { ARTIFACTS, RANKS as ART_RANKS } from '../economy/Artifacts.js';
import { ABYSS } from '../expansion/Realms.js';

// ================================================================================================
// Expansion Update 7 · Progressive locks. Every one of the 1,500+ skills, every class evolution
// tier and the advanced features gets ONE requirement: a level milestone or a specific trial
// (combo hits with a weapon archetype, clearing a dungeon, defeating a boss, owning artifacts,
// a heroine bond chapter, or hunting a monster type). Locks apply to new Story worlds (zero-start);
// Creative and veteran saves keep everything they had. Requirements are deterministic (hashed ids).
// ================================================================================================
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const RAR = { common: 0, rare: 1, epic: 2, legendary: 3 };
const ARCH_OF_FORM = { arc: 'blade', blink: 'dagger', barrage: 'dagger', chain: 'spear', orbit: 'bow', beam: 'staff', meteor: 'heavy', nova: 'heavy', domain: 'staff', summon: 'staff', barrier: 'heavy', singularity: 'staff' };
// weapon families of the hit counter (archetypeOf): every weapon listed counts for its family
export const ARCH_NAME = { blade: 'Sword, Katana or Scythe', spear: 'Spear', heavy: 'Greatsword or Hammer', dagger: 'Twin Daggers', bow: 'Bow', staff: 'Staff' };
const WPN_NAME = { sword: 'Sword', katana: 'Katana', scythe: 'Scythe', spear: 'Spear', greatsword: 'Greatsword', hammer: 'Hammer', daggers: 'Twin Daggers', bow: 'Bow', staff: 'Staff' };
const KILL_OF_EL = { fire: 'imp', ice: 'wolf', lightning: 'griffin', wind: 'griffin', earth: 'golem', nature: 'slime', holy: 'skeleton', shadow: 'darkmage', blood: 'orc', plasma: 'golem', soul: 'skeleton', gravity: 'golem', spatial: 'wyvern', time: 'darkmage', void: 'demon_soldier', chaos: 'demon_soldier' };
const MON_NAME = { slime: 'Slimes', goblin: 'Goblins', wolf: 'Wolves', griffin: 'Griffins', golem: 'Golems', darkmage: 'Abyssal Cultists', skeleton: 'Skeleton Knights', orc: 'Orcs', imp: 'Imps', wyvern: 'Wyverns', demon_soldier: 'Demon Legionnaires', elf_ranger: 'Sylvan Rangers', royal_knight: 'Aurelian Knights' };
export const GOD_IDS = ['fate_god_solaria', 'fate_god_kragmor', 'fate_god_sylvaine', 'fate_god_morthis'];
export const monName = (t) => MON_NAME[t] || t;
const DSORT = () => [...DUNGEONS].sort((a, b) => a.level - b.level);
const BOSS_LIST = [...MINI_BOSSES.map((m) => ({ id: m.id, name: m.name, lv: 20 })), ...WORLD_BOSSES.map((w) => ({ id: w.id, name: w.name.split(',')[0], lv: w.id === 'wb_demonlord' ? 820 : 60 }))];

// ------------------------------------------------------------------------------------------------
// Requirement helpers: { t: 'lv'|'combo'|'kills'|'dungeon'|'boss'|'art'|'bond'|'all', ... }
function conditionFor(id, vlv, h) {
  const pick = h % 6;
  if (pick === 0) return { t: 'combo', arch: ARCH_OF_FORM[SKILL_MAP.get(id)?.form] || 'blade', n: Math.round(40 + vlv * 6) };
  if (pick === 1) return { t: 'kills', mon: KILL_OF_EL[SKILL_MAP.get(id)?.element] || 'wolf', n: Math.round(15 + vlv * 2) };
  if (pick === 2) { const ok = DSORT().filter((d) => d.level <= Math.max(5, vlv * 0.9)); const D = ok.length ? ok[Math.max(0, ok.length - 1 - (h >>> 4) % 3)] : DSORT()[0]; return { t: 'dungeon', id: D.id }; }
  if (pick === 3) { if (vlv >= 900) return { t: 'boss', id: 'fate_dragonlord' }; if (vlv >= 780) return { t: 'boss', id: 'wb_demonlord' }; const pool = BOSS_LIST.filter((b) => (vlv < 120 ? b.lv <= 20 : b.lv === 60)); return { t: 'boss', id: pool[(h >>> 5) % pool.length].id }; }
  if (pick === 4) return { t: 'art', n: Math.min(50, 1 + Math.floor(vlv / 22)) };
  const k = HEROINE_KEYS[(h >>> 6) % HEROINE_KEYS.length];
  return vlv > 420 ? { t: 'bond', k, persona: true } : { t: 'bond', k, s: 1 + Math.min(3, Math.floor(vlv / 110)) };
}
export const SKILL_REQ = new Map();
{
  const rank = SKILLS.map((s) => ({ s, k: (s.unique ? 40 : RAR[s.rarity] * 10) + (s.level || 0) + (hash(s.id) % 1000) / 1000 })).sort((a, b) => a.k - b.k);
  rank.forEach(({ s }, i) => {
    const u = i / (rank.length - 1), vlv = Math.max(2, Math.round(2 + 998 * Math.pow(u, 0.8))), h = hash(s.id);
    SKILL_REQ.set(s.id, h % 100 < (s.unique ? 60 : 35) ? { ...conditionFor(s.id, vlv, h), vlv } : { t: 'lv', v: vlv, vlv });
  });
}
// class signature skills follow the class's own learning levels (used by the player's class only)
export const EVO_REQ = {};
for (const c of Object.keys(EVOLUTION)) EVO_REQ[c] = evoReqs(c);   // Task 6: per-class trials (6 tiers: Lv 1 / 50 / 150 / 350 / 650 / 1000)
export const classArch = (c) => archetypeOf(CLASSES[c]?.weapon);
const ART_RK = Object.fromEntries(ART_RANKS.map((r, i) => [r, i]));
const dungeonLevel = (id) => (DUNGEONS.find((d) => d.id === id) || ABYSS.find((d) => d.id === id))?.level || 0;
export const FEATURES = [
  { id: 'f_slots', name: 'Skill Slots 2–4', req: { t: 'lv', v: SLOT_LEVELS[3] }, desc: `Extra active skill slots open at Lv ${SLOT_LEVELS.slice(1).join(' / ')}.` },
  { id: 'f_ult', name: 'Class Ultimate', req: { t: 'lv', v: ULT_LEVEL }, desc: 'Your class ultimate awakens (X).' },
  { id: 'f_squad', name: 'Squad Combo Ultimate', req: { t: 'all', of: [{ t: 'lv', v: 10 }, { t: 'squad', n: 1 }] }, desc: 'Your party joins your ultimate in a Combo Ultimate.' },
  { id: 'f_banquet', name: 'Heroine Banquets', req: { t: 'all', of: [{ t: 'lv', v: 12 }, { t: 'heroines', n: 2 }] }, desc: 'Host banquets to grow familiarity between heroines.' },
  { id: 'f_kingdom', name: 'Found a Kingdom', req: { t: 'all', of: [{ t: 'lv', v: KINGDOM_REQ.level }, { t: 'grank', n: KINGDOM_REQ.rank }] }, desc: 'Raise the Sovereign Banner on the Frontier.' },
  { id: 'f_art2', name: 'Artifact Slot 2', req: { t: 'lv', v: 15 }, desc: 'Equip a second artifact.' },
  { id: 'f_art3', name: 'Artifact Slot 3', req: { t: 'all', of: [{ t: 'lv', v: 45 }, { t: 'wboss', n: 1 }] }, desc: 'Equip a third artifact.' },
  { id: 'f_fusion', name: 'Dual-Class Fusion', req: { t: 'all', of: [{ t: 'lv', v: 50 }, { t: 'dcount', n: 3 }] }, desc: 'Fuse a second class into your hero.' },
  { id: 'f_forbidden', name: 'Forbidden Magic Circle', req: { t: 'all', of: [{ t: 'lv', v: 100 }, { t: 'core', n: 5 }] }, desc: 'Magic circles beyond tier X.' },
];
export const FEATURE_MAP = new Map(FEATURES.map((f) => [f.id, f]));

// ================================================================================================
export class Unlocks {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    const first = !exp.d.u7;
    exp.d.u7 = exp.d.u7 || { c: {}, evo: {}, feat: {}, pins: [], done: {}, tracker: true, init: false };
    this.d = exp.d.u7; this.t = 0; this.pending = [];
    this.locked = isZero(game.state) && !game.state.creative;
    this.d.cls = this.d.cls || null;
    this.hookCounters();
    this.hookClassRecords();
    this.hookLearn();
    this.hookEvolution();
    this.hookFeatures();
    if (first) this.grandfather();
    if (this.locked) this.reseal();
  }
  c(k) { return this.d.c[k] || 0; }
  inc(k, v = 1) { this.d.c[k] = (this.d.c[k] || 0) + v; }

  // ---------------------------------------------------------------------------------------------
  // Progress counters used by trials and the Quest Tome
  hookCounters() {
    const g = this.game, pl = g.player, W = g.world, dmg = W.damage.bind(W);
    W.damage = (t, amount, o = {}) => {
      const hp = t.hp, r = dmg(t, amount, o);
      if (o.source === pl && t.team === 'enemy' && hp > t.hp) { this.inc('hit:' + archetypeOf(pl.weaponType)); { const c = pl.profile.classId; if (archetypeOf(pl.weaponType) === classArch(c)) this.cp(c).hits++; } if (o.element) t._lastEl = o.element; }
      return r;
    };
    bus.on('kill', (e) => {
      if (e.team !== 'enemy' || e.lastHitBy?.team !== 'player') return;
      this.inc('kill'); this.inc('k:' + e.type);
      const hab = this.habitat(e.pos.x, e.pos.z);
      this.inc(`h:${hab}|${e.type}`); this.inc('h:' + hab);
      if (g.sky?.isNight()) this.inc('n:' + hab);
      if (e.elite || e.isBoss) this.inc('el:' + hab);
      if (e._lastEl) this.inc('e:' + e._lastEl);
      if (g.dungeon?.active) this.inc('dk:' + g.dungeon.active.id);
      for (const b of [10, 25, 50, 100, 200, 300, 500, 700, 850, 1000]) if (e.level >= b) this.inc(`lvk:${hab}|${b}`);
    });
    bus.on('gold', (v) => { if (v > 0) this.inc('gold', v); });
    const C5 = this.exp.combat5;
    if (C5) { const hs = C5.hitStop.bind(C5); C5.hitStop = () => { if (C5.stopT <= 0) this.inc('hitstop'); hs(); }; }
    const tp = pl.tryParry.bind(pl); pl.tryParry = (s, o) => { const r = tp(s, o); if (r) this.inc('parry'); return r; };
    const cs = pl.castSkill.bind(pl); pl.castSkill = (sk, u) => { const r = cs(sk, u); if (r) this.inc('cast'); return r; };
  }
  // ---- Task 6: per-class records (hits with the class's weapon family, bosses & dungeons as that class)
  cp(c) { const D = this.d.cls || (this.d.cls = {}); return D[c] || (D[c] = { hits: 0, bosses: {}, dungeons: {} }); }
  hookClassRecords() {
    const g = this.game, pl = g.player;
    if (!this.d.clsMigrated) this.migrateClassRecords();
    // Task 6.1: saves that already won the Four Gods war (route.gods) credit the four gods to the class played now, once
    if (!this.d.godsMigrated) { const R = this.exp.fates?.d.route; if (R && ['survival', 'destruction'].includes(R.gods)) { const r = this.cp(pl.profile.classId); for (const id of GOD_IDS) r.bosses[id] = 'eternal'; } this.d.godsMigrated = 1; }
    bus.on('bossRankKill', ({ id, rank }) => { const r = this.cp(pl.profile.classId); if (!(id in r.bosses) || RANK_IDX[rank] > RANK_IDX[r.bosses[id]]) r.bosses[id] = rank; });
    const G = g.guild, dc = G.onDungeonCleared.bind(G);
    G.onDungeonCleared = (id) => { dc(id); if (id !== 'redgate') { const lv = g.dungeon?.active?.level ?? dungeonLevel(id); const r = this.cp(pl.profile.classId); r.dungeons[id] = Math.max(r.dungeons[id] || 0, lv); } };
  }
  // Saves from before Task 6 had one shared counter per weapon family and global boss / dungeon records.
  // They are credited ONCE to the class being played when this version first loads; tiers already earned
  // (d.evo) are never touched. Other classes start their own records from zero.
  migrateClassRecords() {
    const g = this.game, c = g.player.profile.classId, r = this.cp(c);
    r.hits = Math.max(r.hits, this.c('hit:' + classArch(c)));
    const slain = g.state.bosses?.slain || {};
    for (const id of Object.keys(slain)) r.bosses[id] = r.bosses[id] || this.knownRank(id);
    for (const [id] of Object.entries(g.state.dungeons?.cleared || {})) if (id !== 'redgate') { const lv = dungeonLevel(id); r.dungeons[id] = Math.max(r.dungeons[id] || 0, lv); }
    this.d.clsMigrated = { at: Date.now(), cls: c };
  }
  knownRank(id) {   // rank of a boss known only by id (old saves)
    const F = { wb_demonlord: 'sovereign' }; if (F[id]) return F[id];
    if (id.startsWith('wb_')) return 'tyrant';
    const M = MINI_BOSSES.find((m) => m.id === id);
    if (M) { const lv = this.game.bosses?.levelFor?.(M.x, M.z, 3) ?? 10; return ELITE_CUTS_BAND(lv); }
    return 'ferocious';
  }
  // Task 6.1: the Four World Gods, defeated as class c (Pantheon trial or the Dragon Alliance war)
  godsSlain(c) { const b = this.cp(c).bosses; return GOD_IDS.filter((id) => id in b).length; }
  godsSlainAny() { return Object.keys(this.d.cls || {}).some((c) => this.godsSlain(c) >= 4); }
  bossCount(c, minRank) { const r = this.cp(c); return Object.values(r.bosses).filter((k) => RANK_IDX[k] >= RANK_IDX[minRank]).length; }
  dungeonCount(c, lv) { return Object.values(this.cp(c).dungeons).filter((v) => v >= lv).length; }
  artCount(minRank) { const own = new Set(this.exp.artifacts?.d.owned || []); return ARTIFACTS.filter((a) => own.has(a.id) && (!minRank || ART_RK[a.rank] >= ART_RK[minRank])).length; }
  habitat(x, z) {
    const R = this.exp.rules, h = R?.habitatAt(x, z); if (h) return h;
    const b = this.game.planet?.biomeAt(x, z);
    return b === 'dragon' ? 'Dragon Archipelago' : b === 'calamity' ? 'Calamity Continent' : 'Wilds of Astraea';
  }

  // ---------------------------------------------------------------------------------------------
  // requirement evaluation & text
  met(r) {
    if (!r) return true;
    const g = this.game, st = g.state, F = this.exp.fates;
    switch (r.t) {
      case 'lv': return g.player.level >= r.v;
      case 'combo': return this.c('hit:' + r.arch) >= r.n;
      case 'chits': return this.cp(r.c).hits >= r.n;
      case 'cboss': return this.bossCount(r.c, r.rank) >= r.n;
      case 'cbossid': return r.id in this.cp(r.c).bosses;
      case 'cdungeon': return this.dungeonCount(r.c, r.lv) >= r.n;
      case 'gods4': return this.godsSlain(r.c) >= 4;
      case 'artr': return this.artCount(r.rank) >= r.n;
      case 'tier': return (this.d.evo[r.c || g.player.profile.classId] || 0) >= r.v;
      case 'kills': return this.c('k:' + r.mon) >= r.n;
      case 'dungeon': return !!st.dungeons?.cleared?.[r.id];
      case 'dcount': return Object.keys(st.dungeons?.cleared || {}).length >= r.n;
      case 'boss': return r.id === 'fate_dragonlord' ? this.dragonDone() || this.godsSlainAny() : !!g.bosses?.d.slain[r.id];
      case 'wboss': return WORLD_BOSSES.filter((w) => g.bosses?.d.slain[w.id]).length >= r.n;
      case 'art': return this.artCount() >= r.n;
      case 'bond': { const s = F?.d.h[r.k]; return !!s && (r.persona ? s.persona : s.stage >= r.s); }
      case 'squad': return (g.party?.d.heroes?.length || 0) >= r.n;
      case 'heroines': return HEROINE_KEYS.filter((k) => F?.d.h[k].rec).length >= r.n;
      case 'grank': return !!g.guild?.registered && g.guild.rank >= r.n;
      case 'core': return (this.exp.classes?.d.core || 0) >= r.n;
      case 'all': return r.of.every((x) => this.met(x));
      default: return false;
    }
  }
  prog(r) {   // [current, target] for progress bars
    const g = this.game, st = g.state, F = this.exp.fates;
    switch (r.t) {
      case 'lv': return [g.player.level, r.v];
      case 'combo': return [this.c('hit:' + r.arch), r.n];
      case 'chits': return [this.cp(r.c).hits, r.n];
      case 'cboss': return [this.bossCount(r.c, r.rank), r.n];
      case 'cbossid': return [r.id in this.cp(r.c).bosses ? 1 : 0, 1];
      case 'cdungeon': return [this.dungeonCount(r.c, r.lv), r.n];
      case 'gods4': return [this.godsSlain(r.c), 4];
      case 'artr': return [this.artCount(r.rank), r.n];
      case 'tier': return [Math.min(r.v, this.d.evo[r.c || this.game.player.profile.classId] || 0), r.v];
      case 'kills': return [this.c('k:' + r.mon), r.n];
      case 'dcount': return [Object.keys(st.dungeons?.cleared || {}).length, r.n];
      case 'wboss': return [WORLD_BOSSES.filter((w) => g.bosses?.d.slain[w.id]).length, r.n];
      case 'art': return [this.artCount(), r.n];
      case 'boss': if (r.id === 'fate_dragonlord' && F?.d.route.dragon === 'ally') return [this.dragonDone() ? 4 : (F.d.flags.gods?.slain?.length || 0), 4]; return [this.met(r) ? 1 : 0, 1];
      case 'bond': { const s = F?.d.h[r.k]; return r.persona ? [s?.persona ? 1 : 0, 1] : [s?.stage || 0, r.s]; }
      case 'squad': return [g.party?.d.heroes?.length || 0, r.n];
      case 'heroines': return [HEROINE_KEYS.filter((k) => F?.d.h[k].rec).length, r.n];
      case 'grank': return [g.guild?.registered ? g.guild.rank + 1 : 0, r.n + 1];
      case 'core': return [this.exp.classes?.d.core || 0, r.n];
      case 'all': { let a = 0, b = 0; for (const x of r.of) { const [c, m] = this.prog(x); a += Math.min(1, c / m); b++; } return [Math.round(a * 100), b * 100]; }
      default: return [this.met(r) ? 1 : 0, 1];
    }
  }
  text(r) {
    switch (r.t) {
      case 'lv': return `Reach Lv ${r.v}`;
      case 'combo': return `Land ${r.n.toLocaleString()} hits with a ${ARCH_NAME[r.arch]}`;
      case 'chits': { const w = CLASSES[r.c]?.weapon, fam = ARCH_NAME[classArch(r.c)], own = WPN_NAME[w]; return `Land ${r.n.toLocaleString()} hits as a ${CLASSES[r.c]?.name || r.c} wielding your ${own}${fam !== own ? ` (any ${fam})` : ''} — attacks, skills and lingering damage count`; }
      case 'cboss': { const R = rankByKey(r.rank); return `Defeat ${r.n} different ${R.icon} ${R.name}-rank${r.rank === 'eternal' ? '' : ' or stronger'} boss${r.n > 1 ? 'es' : ''} as a ${CLASSES[r.c]?.name || r.c}${r.rank === 'sovereign' ? ' — e.g. the guardians of the Elder Wyrm Sanctum, Abyss V–VII or the Heart of Calamity, the Four Gods; the Demon King counts but is optional' : ''}`; }
      case 'cbossid': return `Defeat Vaelthrax, the Demon Lord (✦✦ Sovereign) as a ${CLASSES[r.c]?.name || r.c}`;
      case 'cdungeon': return r.lv >= 999 ? `Clear Abyss Layer VII (Lv 999) as a ${CLASSES[r.c]?.name || r.c}` : `Clear ${r.n} dungeon${r.n > 1 ? 's' : ''} of Lv ${r.lv}+ as a ${CLASSES[r.c]?.name || r.c}`;
      case 'gods4': return `Defeat all Four World Gods as a ${CLASSES[r.c]?.name || r.c} — challenge them at the Divine Pantheon (Trial of the Four Gods) or face them in the Dragon Alliance war. The Dragon Lord himself is optional`;
      case 'artr': return `including ${r.n} of rank ${r.rank} or higher`;
      case 'tier': return `Reach evolution tier ${r.v + 1} (${TIER_LABEL[r.v]})`;
      case 'kills': return `Defeat ${r.n.toLocaleString()} ${monName(r.mon)}`;
      case 'dungeon': { const D = DUNGEONS.find((d) => d.id === r.id); return `Clear the dungeon ${D?.name || r.id} (Lv ${D?.level ?? '?'})`; }
      case 'dcount': return `Clear ${r.n} different dungeons`;
      case 'boss': return r.id === 'fate_dragonlord' ? 'Defeat the Dragon Lord Aethelgard (Lv 960) — or defeat all Four Gods (Trial at the Divine Pantheon)' : `Defeat ${BOSS_LIST.find((b) => b.id === r.id)?.name || r.id}${r.id === 'wb_demonlord' ? ' (Lv 820)' : ''}`;
      case 'wboss': return `Defeat ${r.n} World Boss${r.n > 1 ? 'es' : ''}`;
      case 'art': return `Own ${r.n} unique artifact${r.n > 1 ? 's' : ''}`;
      case 'bond': return r.persona ? `Unlock ${HEROINES[r.k].name}'s Secret Persona` : `Reach bond chapter ${r.s}/4 with ${HEROINES[r.k].name}`;
      case 'squad': return `Recruit ${r.n} squad hero`;
      case 'heroines': return `Recruit ${r.n} heroines`;
      case 'grank': return `Reach Guild ${['F', 'E', 'D', 'C', 'B', 'A', 'S'][r.n]}-Rank`;
      case 'core': return `Forge Mana Core rank ${r.n}`;
      case 'all': return r.of.map((x) => this.text(x)).join(' + ');
      default: return '?';
    }
  }
  // Tier 6 story trial: slay the Dragon Lord (hero / usurp routes), or — on the Dragon Alliance route, where he is
  // never fought — defeat all Four Gods (resolveGods() records route.gods only after all four have fallen).
  dragonDone() {
    const R = this.exp.fates?.d.route; if (!R) return false;
    return ['hero', 'usurp'].includes(R.dragon) || (R.dragon === 'ally' && ['survival', 'destruction'].includes(R.gods));
  }
  // the requirement for a skill FOR THIS PLAYER (their class signature skills keep the class levels)
  reqOf(id) {
    const pl = this.game.player, cls = pl.cls, ci = cls?.skills.indexOf(id) ?? -1;
    if (ci >= 0) return { t: 'lv', v: CLASS_SKILL_LEVELS[ci], cls: true };
    if (cls && id === cls.ultimate) return { t: 'lv', v: ULT_LEVEL, cls: true };
    const E = EVOLUTION[pl.profile.classId];
    if (E?.skills.includes(id)) return { t: 'tier', v: 1, evo: 1 };   // Task 6: evolution skills unlock with the tier itself
    if (E?.ult === id) return { t: 'tier', v: 2, evo: 2 };
    const sig = SIG[pl.profile.classId]?.indexOf(id) ?? -1; if (sig >= 0) return { t: 'tier', v: 4 + sig, evo: 4 + sig };
    return SKILL_REQ.get(id);
  }
  skillUnlocked(id) { return !this.locked || this.game.player.progress.unlocked.includes(id); }

  // ---------------------------------------------------------------------------------------------
  hookLearn() {
    const pl = this.game.player, learn = pl.learn.bind(pl), self = this;
    pl.learn = function (id, quiet = false) {
      if (self.locked && !self.bypass && !self.met(self.reqOf(id)) && !(self.exp.classes?.d.fusion && CLASSES[self.exp.classes.d.fusion]?.skills.includes(id))) return false;
      return learn(id, quiet);
    };
    // random skill drops become skill insight: unlock whichever earned skill is still sealed, else bonus XP
    const lr = pl.learnRandomSkill.bind(pl);
    pl.learnRandomSkill = (n = 1, src = null) => { if (!this.locked) return lr(n, src); this.evaluate(); pl.addXp(25 * n * Math.max(1, pl.level)); bus.emit('toast', { text: '📖 Skill insight deepens — check the Grand Quest Tome (J) for your next unlocks.' }); };
  }
  hookEvolution() {
    const C = this.exp.classes; if (!C) return;
    const stage = C.stage.bind(C);
    C.stage = () => {
      const s = stage(); if (!this.locked) return s;
      const ev = this.d.evo[C.cls] || 0; return Math.min(s, ev, 2);   // ClassSystem's own awakening stages stay 0–2
    };
    const fuse = C.fuse.bind(C);
    C.fuse = (sec) => { if (this.locked && !this.d.feat.f_fusion) { bus.emit('toast', { text: `🔒 Dual-Class Fusion: ${this.text(FEATURE_MAP.get('f_fusion').req)}` }); return; } return fuse(sec); };
  }
  hookFeatures() {
    const F = this.exp.fates, g = this.game;
    if (F) { const b = F.banquet.bind(F); F.banquet = () => { if (this.locked && !this.d.feat.f_banquet) { bus.emit('toast', { text: `🔒 Banquets: ${this.text(FEATURE_MAP.get('f_banquet').req)}` }); return; } b(); }; }
    const S = this.exp.squad; if (S) { const cb = S.combo.bind(S); S.combo = () => { if (this.locked && !this.d.feat.f_squad) return; cb(); }; }
    void g;
  }
  // ClassSystem learns awakened skills from level alone at load: seal them until the evolution trial is passed
  reseal() {
    const pl = this.game.player, cls = pl.profile.classId, E = EVOLUTION[cls]; if (!E) return;
    const tier = this.d.evo[cls] || 0, bad = new Set([...(tier < 1 ? E.skills : []), ...(tier < 2 && E.ult ? [E.ult] : [])]);
    const pr = pl.progress, keep = this.d.keep || (this.d.keep = []);
    pr.unlocked = pr.unlocked.filter((id) => !bad.has(id) || keep.includes(id));
    pr.active = pr.active.map((id) => (id && bad.has(id) && !keep.includes(id) ? null : id));
    if (bad.has(pr.ultimate) && !keep.includes(pr.ultimate)) pr.ultimate = pl.cls.ultimate;
  }
  grandfather() {
    // a world created before this update keeps every evolution tier & feature it already reached
    const C = this.exp.classes, L = this.game.player.level;
    if (C) for (const c of Object.keys(EVOLUTION)) this.d.evo[c] = L >= 70 ? 2 : L >= 30 ? 1 : 0;
    this.d.keep = [...this.game.player.progress.unlocked];
    for (const f of FEATURES) if (!this.locked || this.met(f.req.t === 'all' ? f.req.of[0] : f.req)) this.d.feat[f.id] = true;
  }

  // ---------------------------------------------------------------------------------------------
  evaluate(silent = false) {
    if (!this.locked) return;
    const g = this.game, pl = g.player, got = [];
    this.bypass = false;
    const have = new Set(pl.progress.unlocked);
    for (const s of SKILLS) {
      if (have.has(s.id)) continue;
      const r = this.reqOf(s.id); if (!r || r.cls) continue;   // class skills follow the core level flow
      if (this.met(r)) { pl.progress.unlocked.push(s.id); got.push(s.name); }
    }
    // evolutions of the current class
    const C = this.exp.classes, cls = C?.cls;
    if (cls && EVO_REQ[cls]) for (const tier of [1, 2, 3, 4, 5]) {
      if ((this.d.evo[cls] || 0) >= tier || (this.d.evo[cls] || 0) < tier - 1) continue;
      if (this.met(EVO_REQ[cls][tier])) {
        this.d.evo[cls] = tier; C.syncSkills(); pl.rebuild?.(); pl.recalc(false);
        const nm = TIER_NAMES[cls]?.[tier] || EVOLUTION[cls].names[tier];
        if (!silent) this.exp.banner(`⚔ CLASS EVOLUTION · ${nm.toUpperCase()}`, `TIER ${tier + 1} OF 6 UNLOCKED`, tier === 5 ? '#ffffff' : '#ffd36a');
        this.exp.fates?.ep(`Evolution: ${nm}`, 'Adventure Arc');
        this.onEvolve?.(cls, tier);
      }
    }
    for (const f of FEATURES) if (!this.d.feat[f.id] && this.met(f.req)) { this.d.feat[f.id] = true; if (!silent) bus.emit('toast', { text: `🔓 Feature unlocked: ${f.name} — ${f.desc}`, cls: 'levelup' }); }
    // artifact slots follow their features
    const A = this.exp.artifacts?.d;
    if (A) for (const [i, f] of [[1, 'f_art2'], [2, 'f_art3']]) if (!this.d.feat[f] && A.eq[i]) { A.eq[i] = null; pl.recalc(false); bus.emit('toast', { text: `🔒 ${FEATURE_MAP.get(f).name}: ${this.text(FEATURE_MAP.get(f).req)}` }); }
    if (got.length && !silent) {
      this.exp.banner(`🔓 ${got.length > 1 ? `${got.length} SKILLS UNLOCKED` : 'SKILL UNLOCKED'}`, got.slice(0, 3).join(' · ').toUpperCase() + (got.length > 3 ? ` +${got.length - 3}` : ''), '#7affc8');
      g.audio?.play('levelup');
    }
    return got;
  }
  update(dt) {
    if (this.game.mode !== 'play') return;
    this.t -= dt; if (this.t > 0) return; this.t = 2;
    this.evaluate();
  }
}
void CORE_CLASSES;
