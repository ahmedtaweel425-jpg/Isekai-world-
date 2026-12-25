import { xpUnit, xpNeed, TOME_KE, TOME_MAIN_KE, SRC_NAME } from './XpCurve.js';
import { bus } from '../core/EventBus.js';
import { Window } from '../ui/Window.js';
import { SKILLS, SKILL_MAP, RARITY } from '../skills/SkillDatabase.js';
import { ELEMENTS, ELEMENT_KEYS, FORMS, FORM_KEYS, MODIFIERS } from '../skills/Elements.js';
import { CLASSES } from '../character/CharacterData.js';
import { EVOLUTION, CORES } from '../character/ClassSystem.js';
import { DUNGEONS } from '../world/Regions.js';
import { MINI_BOSSES, WORLD_BOSSES } from '../world/Bosses.js';
import { HEROINES, HEROINE_KEYS, CORE8 } from '../story/HeroineData.js';
import { ARTIFACTS } from '../economy/Artifacts.js';
import { HABITATS } from '../world/WorldRules.js';
import { CLASS_SKILL_LEVELS, ULT_LEVEL } from '../core/Progression.js';
import { reqFor } from '../core/LevelCap.js';
import { archetypeOf } from '../combat/AnimeCombat.js';
import { SKILL_REQ, EVO_REQ, FEATURES, ARCH_NAME, monName, classArch } from './Unlocks.js';
import { TIER_LV, TIER_LABEL, TIER_MUL, TIER_NAMES, SIG, PASSIVE_TEXT } from './EvolutionData.js';

// ================================================================================================
// Expansion Update 7 · The Grand Quest Tome (📖 / J): 2,000+ individually tracked quests in 6 tabs,
// a pin-able HUD tracker (H to show / hide), and an encyclopedia of every class, its 3 evolution
// tiers and all 1,500+ skills — read straight from the live registries. Quests that lead to a locked
// skill, evolution or feature say exactly what they unlock and how. Lists render only when opened.
// ================================================================================================
const TABS = [['main', '📜 Main Story'], ['guide', '🧭 Player Handbook'], ['bonds', '💞 Heroine Bonds'], ['kingdom', '🏰 Kingdom & Guild'], ['power', '⚡ Power & Lv 1000'], ['side', '🗺 Side Quests & Bounties'], ['classes', '⚔ Classes & Evolutions'], ['skills', '📚 1,500+ Skill Grimoire']];
const RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];
const TIERS = [5, 10, 20, 40, 75, 120, 200, 300, 500, 1000, 2000, 5000];
const ROLE = { swordsman: 'Melee all-rounder', paladin: 'Tank / protector', mage: 'Ranged burst caster', assassin: 'Crit & mobility striker', archer: 'Ranged marksman', cleric: 'Healer / support', necromancer: 'Summoner / drain', artificer: 'Gadgets & zones', ronin: 'Duelist', dragoon: 'Aerial lancer' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export class QuestTome {
  constructor(game, exp, U) {
    this.game = game; this.exp = exp; this.U = U; this.d = U.d;
    this.quests = []; this.byId = new Map(); this.skillQuest = new Map(); this.idx = 0; this.t = 0; this.trT = 0;
    this.build();
    this.ui = new TomeUI(game, this); game.ui.windows.push(this.ui);
    this.buildTracker();
    this.hookInput();
    // first run: quietly mark what this world has already achieved (no reward flood)
    if (!this.d.init) { for (const q of this.quests) if (this.isDone(q)) this.d.done[q.id] = 1; this.d.init = true; }
  }

  // ---------------------------------------------------------------------------------------------
  // quest registry
  Q(tab, title, desc, prog, o = {}) {
    const n = this.quests.length + 1, q = { n, id: 'Q' + String(n).padStart(4, '0'), tab, title, desc, prog, lv: o.lv || 1, unlock: o.unlock || null };
    this.quests.push(q); this.byId.set(q.id, q); return q;
  }
  build() {
    const g = this.game, X = this.exp, U = this.U, st = g.state, pl = g.player;
    const F = () => X.fates, Ac = () => X.academy?.A, R = () => X.rules, c = (k) => U.c(k), b = (v) => [v ? 1 : 0, 1];
    const cleared = () => st.dungeons?.cleared || {}, slain = () => g.bosses?.d.slain || {};
    const wb = () => WORLD_BOSSES.filter((w) => slain()[w.id]).length;
    const lvQ = (v) => () => [pl.level, v];
    // ---- 1. Main Story & Cosmic Arc
    const M = (t, d, p, lv = 1) => this.Q('main', t, d, p, { lv });
    M('Awakening in Aurelia', 'You were summoned to Astraea by the goddess. Look around the Grand Plaza — your story begins.', () => [1, 1]);
    M('First Steps of a Hero', 'Defeat monsters in the meadows outside Aurelia\'s walls to reach Lv 3.', lvQ(3));
    M('Register at the Adventurer\'s Guild', 'Find the Guild HQ (📜 on the minimap) and get your Adventurer Card. It also works as your badge at every city gate.', () => b(g.guild?.registered));
    M('Papers, Please', 'Show your Guild Badge (or buy a Visitor Pass) at any city gate to earn permanent entry.', () => b(Object.keys(R()?.d.access || {}).length));
    M('The Teleport Network', 'Step on a second Teleport Circle (✦) to unlock fast travel.', () => [st.travel?.discovered?.length || 0, 2]);
    for (let r = 1; r <= 6; r++) M(`Guild ${RANKS[r]}-Rank`, `Complete Guild quests from the Quest Board to rise to ${RANKS[r]}-Rank.`, () => [g.guild?.registered ? g.guild.rank : 0, r], r * 8);
    M('The Royal Herald\'s Invitation', 'A royal herald at the edge of Aurelia\'s Royal District offers you a place at the Royal Grand Academy — or freedom.', () => b(Ac()?.choice), 3);
    M('Academy: Top 60', 'Win rank duels at the Academy until you reach rank #60.', () => [Ac()?.choice === 'enrolled' ? 121 - Ac().rank : 0, 61], 8);
    M('Academy: Champion of Five Kingdoms', 'Win all three rounds of the Inter-Kingdom Academy Tournament.', () => b(Ac()?.champion), 15);
    M('The Forbidden Sub-Vault', 'Gather 3 clues and break both seals beneath the Academy (second seal Lv 200).', () => [Ac()?.vault || 0, 2], 100);
    M('Red Gate Over the Academy', 'When the Academy is besieged: rescue it, invade it, or let it fall.', () => b(Ac()?.siege && Ac().siege !== 'active'), 20);
    M('The Summoning Goddess', 'Visit Celestia at her Interdimensional Shrine in Aurelia.', () => b(F()?.d.h.celestia.met), 2);
    M('A Companion of Fate', 'Meet and recruit your first heroine (💞 Heroines & Fates, N).', () => [HEROINE_KEYS.filter((k) => F()?.d.h[k].rec).length, 1], 5);
    M('Lv 10: A True Adventurer', 'Reach Lv 10. Your class ultimate awakens.', lvQ(10), 10);
    M('Clear Your First Dungeon', 'Enter any dungeon (⛩ archways with a glowing portal) and defeat its guardian.', () => [Object.keys(cleared()).length, 1], 4);
    M('Raise the Sovereign Banner', 'Reach Lv 15 and Guild D-Rank, then found your own kingdom on the Frontier.', () => b(g.kingdom?.founded), 15);
    M('Slayer of Calamities', 'Defeat a World Boss.', () => [wb(), 1], 30);
    M('Lv 25: Rumours Reach the Capital', 'Reach Lv 25.', lvQ(25), 25);
    M('Three Calamities', 'Defeat 3 World Bosses.', () => [wb(), 3], 45);
    M('Lv 50: Half a Hundred', 'Reach Lv 50.', lvQ(50), 50);
    M('Lv 100: Beyond Mortal Limits', 'Reach Lv 100. Bosses of Lv 100+ start opening to you (50% gate).', lvQ(100), 100);
    M('Audience with the Demon King', 'Confront the Demon King in Netheris: ally with him through Lilith, or prepare to fight.', () => b(F()?.d.route.demon), 30);
    M('The Seal of Lv 820', 'Reach Lv 410 — half the Demon King\'s level — to face him in battle.', lvQ(410), 410);
    M('Fate of the Demon King', 'Slay the Demon King as a hero, absorb his core, or marry into his bloodline.', () => b(['hero', 'usurp', 'ally'].includes(F()?.d.route.demon)), 410);
    M('The Seal of Lv 960', 'Reach Lv 480 — half the Dragon Lord\'s level.', lvQ(480), 480);
    M('Fate of the Dragon Lord', 'Optional: ally with Aethelgard through Astrea, or challenge him on the Sky Realm. Earn his trust (Astrea ❤ 90 in your party) and he gifts his Heirloom artifact — slaying him also yields it.', () => b(F()?.d.route.dragon), 480);
    M('The Four Gods Descend', 'Defeat all Four World Gods — challenge them at the Divine Pantheon (Trial of the Four Gods), or stand with the Dragon Lord and survive their wrath. Required for Tier 6 evolution.', () => b(F()?.d.route.gods || U.godsSlainAny?.()), 500);
    M('Celestia\'s Choice', 'Romance, reject or overthrow the Summoning Goddess.', () => b(F()?.d.route.goddess), 300);
    M('Write an Ending', 'Conclude the chronicle in 💞 › Epilogue.', () => [F()?.meta.endings.length || 0, 1], 30);
    M('Return by the Goddess\'s Hand', 'Use Chrono Regression after an ending.', () => [F()?.meta.loop || 0, 1], 30);
    M('The Thousand Branches', 'Discover 50 fates on the Tree of Fates.', () => [Object.keys(F()?.meta.discovered || {}).length, 50], 100);
    M('Three Timelines', 'Live through three Chrono Regressions.', () => [F()?.meta.loop || 0, 3], 200);
    for (const [v, t] of [[200, 'Lv 200: Sky-Piercer'], [300, 'Lv 300: Calamity Walker'], [600, 'Lv 600: Myth Incarnate'], [800, 'Lv 800: Beside the Demon King'], [960, 'Lv 960: Equal of the Dragon Lord'], [1000, 'Lv 1000: The Unreachable Legend']]) M(t, `Reach Lv ${v}. No one in history has stood at Lv 1000.`, lvQ(v), v);
    // ---- 2. Player Guidance & Survival Handbook
    const G = (t, d, p, lv = 1) => this.Q('guide', t, d, p, { lv });
    G('Open the Grand Quest Tome', 'Press J or the 📖 button. Every quest, class, evolution and skill lives here.', () => b(this.d.c.opened));
    G('Pin a Quest', 'Press 📌 on any quest to show it on the HUD tracker (up to 3).', () => b(this.d.pins.length));
    G('Show / Hide the Tracker', 'Press H (or the 📌 HUD button) to collapse or expand the on-screen tracker. Shift+H mounts / dismounts.', () => b(this.d.c.toggled));
    G('Your First Combo', 'Attack 4 times in a row: each weapon has its own 4-hit combo with a special finisher.', () => [c('hit:blade') + c('hit:spear') + c('hit:heavy') + c('hit:dagger') + c('hit:bow') + c('hit:staff'), 4]);
    G('Hit-Stop Finisher', 'Combo finishers (iaijutsu, cleave, slam, backstab, domain snap) freeze time for a heavy hit.', () => [c('hitstop'), 1]);
    G('Hit-Stop Artist', 'Land 25 hit-stop finishers.', () => [c('hitstop'), 25], 10);
    G('Perfect Parry', 'Press parry (RMB / Q) just before an enemy hits you.', () => [c('parry'), 1]);
    G('Unbreakable Guard', 'Land 20 perfect parries.', () => [c('parry'), 20], 8);
    G('First Spell', 'Cast a skill (1–6). Bind skills in the 🎛 Skill Loadout (G).', () => [c('cast'), 1]);
    G('Spellweaver', 'Cast 100 skills.', () => [c('cast'), 100], 10);
    G('Second Skill Slot', 'Skill slot 2 opens at Lv 3. Bind a second skill.', () => [pl.progress.active.filter(Boolean).length, 2], 3);
    for (const el of ['fire', 'ice', 'lightning', 'holy', 'shadow']) G(`Element Counter: ${ELEMENTS[el].name}`, `Finish 10 monsters with ${ELEMENTS[el].name} damage. ${ELEMENTS[el].desc || ''} Match elements to enemy weaknesses for extra status damage.`, () => [c('e:' + el), 10], 6);
    for (const p of [1, 5, 10, 25]) G(`Fog of War: ${p}% Explored`, 'In Survival the World Map stays covered until you explore. Travel to reveal it — your progress is saved.', () => [Math.round((R()?.fog.count || 0) / 196), p], p * 3);
    G('Walled Cities', 'Capitals are walled. Guards check your Guild Badge, Academy Crest or Kingdom Pass; a Visitor Pass costs 25 gold.', () => b(Object.keys(R()?.d.access || {}).length + Object.keys(R()?.d.visitor || {}).length));
    G('Safe Zones', 'No monster can spawn inside cities, villages, harbours or the Academy — rest there.', () => [1, 1]);
    G('Tame a Companion Beast', 'Weaken a beast and press F to tame it (Taming Charms help).', () => [g.party?.d.pets.length || 0, 1], 5);
    G('Saddle Up', 'Tame a mount and press Shift+H (or RIDE) to ride.', () => b(g.party?.d.mount), 8);
    G('Equip an Artifact', 'Open the Artifact Vault (L) and equip a relic.', () => b(X.artifacts?.d.eq.some(Boolean)), 5);
    G('Forge a Mana Core', 'Spend mana casting skills, then break through in Class & Core (K).', () => [X.classes?.d.core || 0, 1], 10);
    G('Join a Faction', 'Earn 30 standing with the Mage Tower, Holy Church or Shadow Syndicate (Y).', () => b(Object.values(X.factions?.d.rep || {}).some((v) => v >= 30)), 8);
    G('Host a Banquet', 'With 2+ heroines, host a banquet in 💞 › Bonds to raise their familiarity.', () => b(F()?.d.flags.banquetT), 12);
    G('Chrono Regression', 'After an ending, Celestia can send you back to a timeline anchor. Discoveries stay.', () => [F()?.meta.loop || 0, 1], 30);
    for (const n of [5, 25, 100, 300]) G(`Grimoire: ${n} Skills Learned`, 'Skills unlock by level or trial. The 📚 Skill Grimoire tab shows every requirement.', () => [pl.progress.unlocked.length, n], n);
    G('Read the Class Encyclopedia', 'Open the ⚔ Classes & Evolutions tab of this Tome.', () => b(this.d.c.classes));
    G('50% Boss Level Gate', 'Bosses of Lv 100+ need you at half their level. Lower bosses can be fought any time.', lvQ(50), 50);
    // ---- 3. Heroine & Goddess Bonds
    const B = (t, d, p, lv = 1) => this.Q('bonds', t, d, p, { lv });
    for (const k of HEROINE_KEYS) {
      const H = HEROINES[k], s = () => F()?.d.h[k];
      B(`Meet ${H.name}`, `${H.title}. Find her at ${H.place}.`, () => b(s()?.met), 2);
      if (!H.goddess) B(`Recruit ${H.name}`, `Earn ❤ 10 and invite ${H.name} to your party.`, () => b(s()?.rec), 4);
      H.stages.forEach((S, i) => B(`${H.name} · Chapter ${i + 1}: ${S.title}`, `Story chapter ${i + 1}/4. Needs ❤ ${S.need.aff}${S.need.party ? `, ${S.need.party} min together` : ''}${S.need.kills ? `, ${S.need.kills} battles together` : ''}.`, () => [Math.min(s()?.stage || 0, i + 1), i + 1], 5 + i * 8));
      B(`${H.name}'s Secret Persona`, `At maximum trust after her 4 chapters, a private moment reveals her secret side.`, () => b(s()?.persona), 40);
      B(`A Vow to ${H.name}`, H.goddess ? 'Goddess Romance needs her Secret Persona and at least one regression loop.' : 'Pledge your heart at ❤ 80 after chapter 3.', () => b(F()?.d.pledged.includes(k)), 30);
    }
    for (let i = 0; i < CORE8.length; i++) for (let j = i + 1; j < CORE8.length; j++) for (const v of [30, 60, 90]) {
      const a = CORE8[i], bb = CORE8[j];
      B(`${HEROINES[a].name} & ${HEROINES[bb].name}: Familiarity ${v}`, `Party together, fight side by side and host banquets.${v === 60 ? ' At 60 they accept each other (needed for Loyal-to-Two / Harem).' : ''}`, () => [Math.floor(F()?.fam(a, bb) || 0), v], v / 3);
    }
    // ---- 4. Kingdom & Guild
    const K = (t, d, p, lv = 1) => this.Q('kingdom', t, d, p, { lv });
    K('Guild F-Rank: Registered', 'Register at the Adventurer\'s Guild.', () => b(g.guild?.registered));
    for (let r = 1; r <= 6; r++) K(`Guild ${RANKS[r]}-Rank`, 'Climb the Guild ranks with quests from the Board.', () => [g.guild?.registered ? g.guild.rank : 0, r], r * 8);
    for (const p of [100, 500, 1000, 2500, 5000]) K(`Guild Merit ${p}`, 'Earn Guild points.', () => [g.guild?.d.points || 0, p], p / 100);
    for (const D of DUNGEONS) K(`Clear: ${D.name}`, `Lv ${D.level} · ${D.floors} floors · ${D.region}. ${D.level + 4 >= 100 ? `Needs Lv ${reqFor(D.level + 4)} (50% gate).` : 'Open at any level.'}`, () => b(cleared()[D.id]), D.level);
    for (const n of [3, 5, 10, 15, 22]) K(`Dungeon Delver ${n}`, `Clear ${n} different dungeons.`, () => [Object.keys(cleared()).length, n], n * 4);
    for (const C of R()?.cities || []) K(`Entry Rights: ${C.name}`, 'Earn permanent access at the city gate.', () => b(R()?.d.access[C.key]), 3);
    K('Found Your Kingdom', 'Lv 15 + Guild D-Rank, then raise the banner on the Frontier.', () => b(g.kingdom?.founded), 15);
    for (const p of [25, 50, 100, 200, 500]) K(`Population ${p}`, 'Grow your kingdom: houses, farms, low taxes.', () => [g.kingdom?.founded ? g.kingdom.population : 0, p], 15 + p / 10);
    for (const p of [2000, 5000, 10000, 25000, 50000]) K(`Treasury ${p.toLocaleString()}`, 'Fund your kingdom\'s prosperity.', () => [Math.floor(g.kingdom?.d.treasury || 0), p], 15 + p / 1000);
    for (const n of ['aurelia', 'sylvanor', 'valkorath', 'netheris']) for (const v of [25, 50, 80]) K(`Relations with ${n[0].toUpperCase() + n.slice(1)}: ${v}`, 'Diplomacy from your kingdom (U). Defend borders and trade.', () => [Math.round(g.kingdom?.d.relations?.[n] || 0), v], 20);
    for (const f of ['tower', 'church', 'syndicate']) for (const v of [30, 60, 90]) K(`${{ tower: 'Mage Tower', church: 'Holy Church', syndicate: 'Shadow Syndicate' }[f]} Standing ${v}`, 'Serve the faction and take its bounties (Y).', () => [Math.round(X.factions?.d.rep[f] || 0), v], v / 3);
    for (const h of ['vane', 'lumina', 'draven']) for (const v of [20, 50, 80]) K(`Noble Title: House ${h[0].toUpperCase() + h.slice(1)} ${v}`, 'Earn the trust of a noble house in Aurelia\'s wards.', () => [Math.round(X.cityLife?.d.rep[h] || 0), v], v / 2);
    // ---- 5. Power & Level 1000 Mastery
    const P = (t, d, p, o) => this.Q('power', t, d, p, o);
    const byLv = new Map();
    for (const [id, r] of SKILL_REQ) if (r.t === 'lv') { const k = Math.max(10, Math.ceil(r.v / 10) * 10); if (!byLv.has(k)) byLv.set(k, []); byLv.get(k).push(id); }
    for (let v = 10; v <= 1000; v += 10) {
      const ids = byLv.get(v) || [];
      const q = P(`Level ${v}`, `Reach Lv ${v}.${ids.length ? ` Unlocks ${ids.length} skill${ids.length > 1 ? 's' : ''}: ${ids.slice(0, 4).map((id) => SKILL_MAP.get(id).name).join(', ')}${ids.length > 4 ? '…' : ''}` : ''}`, lvQ(v), { lv: v, unlock: ids.length ? { kind: 'skills', ids } : null });
      for (const id of ids) this.skillQuest.set(id, q.id);
    }
    for (const [i, lv] of CLASS_SKILL_LEVELS.entries()) P(`Class Art ${i + 1}`, `Your class learns its signature skill #${i + 1} at Lv ${lv}.`, lvQ(lv), { lv, unlock: { kind: 'class', i } });
    P('Class Ultimate', `Your class ultimate awakens at Lv ${ULT_LEVEL}.`, lvQ(ULT_LEVEL), { lv: ULT_LEVEL });
    for (const c of Object.keys(EVOLUTION)) for (const tier of [1, 2]) {
      const r = EVO_REQ[c][tier];
      P(`Evolution Trial: ${EVOLUTION[c].names[tier]}`, `${CLASSES[c]?.name || c} tier ${tier + 1}/6 (${TIER_LABEL[tier]}, ×${TIER_MUL[tier]} stats). Trial: ${this.U.text(r)}. ${PASSIVE_TEXT[tier]} Unlocks ${EVOLUTION[c].names[tier]}${tier === 1 ? ` and skills ${EVOLUTION[c].skills.map((id) => SKILL_MAP.get(id)?.name).join(', ')}` : ` and ultimate ${SKILL_MAP.get(EVOLUTION[c].ult)?.name}`}.`,
        () => this.evoTier(c) >= tier ? [1, 1] : (this.game.player.profile.classId === c ? this.U.prog(r) : [0, 1]), { lv: TIER_LV[tier], unlock: { kind: 'evo', cls: c, tier } });
    }
    for (const f of FEATURES) P(`Feature: ${f.name}`, `${f.desc} Requirement: ${this.U.text(f.req)}.`, () => (this.U.d.feat[f.id] || !this.U.locked ? [1, 1] : this.U.prog(f.req)), { lv: f.req.v || f.req.of?.[0]?.v || 10, unlock: { kind: 'feature', id: f.id } });
    CORES.slice(1).forEach((C, i) => P(`Mana Core: ${C.name}`, `Lv ${C.lv} and ${C.res.toLocaleString()} mana resonance, then break through (K).`, () => [X.classes?.d.core || 0, i + 1], { lv: C.lv }));
    for (const [name, lv] of [['Demon King Vaelthrax', 820], ['Dragon Lord Aethelgard', 960], ...DUNGEONS.filter((D) => D.level + 4 >= 100).map((D) => [`${D.name} guardian`, D.level + 4])]) P(`50% Gate: ${name}`, `${name} is Lv ${lv}. Reach Lv ${reqFor(lv)} to challenge it.`, lvQ(reqFor(lv)), { lv: reqFor(lv) });
    for (const a of Object.keys(ARCH_NAME)) for (const n of [100, 500, 2000, 10000, 50000]) P(`${ARCH_NAME[a]} Mastery ${n.toLocaleString()}`, `Land ${n.toLocaleString()} combo hits with ${ARCH_NAME[a]}. Many skill trials need weapon mastery.`, () => [c('hit:' + a), n], { lv: Math.round(n / 60) + 1 });
    for (const n of [1, 5, 10, 25, 50]) P(`Artifact Collector ${n}`, 'Collect artifacts from bosses, Red Gates, dungeons, vaults and ruins.', () => [X.artifacts?.d.owned.length || 0, n], { lv: n * 4 });
    for (const A of ARTIFACTS) P(`Artifact: ${A.name}`, `[${A.rank}] ${A.desc}`, () => b(X.artifacts?.d.owned.includes(A.id)), { lv: { F: 1, E: 5, D: 10, C: 20, B: 30, A: 50, S: 80, SS: 120, SSS: 200 }[A.rank] || 20 });
    for (const [id, r] of SKILL_REQ) {
      if (r.t === 'lv') continue;
      const s = SKILL_MAP.get(id);
      const q = P(`Skill Trial: ${s.name}`, `${this.U.text(r)} to unlock the ${s.rarity}${s.unique ? ' unique' : ''} skill ${s.name}.`, () => (pl.progress.unlocked.includes(id) ? [1, 1] : this.U.prog(r)), { lv: r.vlv, unlock: { kind: 'skill', id, req: r } });
      this.skillQuest.set(id, q.id);
    }
    // ---- 6. World Side Quests & Bounties
    const S = (t, d, p, lv = 1) => this.Q('side', t, d, p, { lv });
    const habs = HABITATS.map((H) => [H[0], [...new Set([...H[4], ...H[5]])]]).concat([['Wilds of Astraea', ['slime', 'goblin', 'wolf', 'griffin', 'orc']], ['Dragon Archipelago', ['wyvern', 'griffin', 'golem']], ['Calamity Continent', ['orc', 'golem', 'wyvern', 'griffin', 'darkmage', 'demon_soldier', 'wolf']]]);
    for (const [hab, types] of habs) for (const t of types) for (const n of TIERS) S(`${hab}: Hunt ${n} ${monName(t)}`, `Monster hunt in the ${hab}.`, () => [c(`h:${hab}|${t}`), n], Math.min(1000, n / 2));
    const allTypes = [...new Set(habs.flatMap(([, t]) => t))];
    for (const t of allTypes) for (const n of [10, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000]) S(`Bounty: ${n.toLocaleString()} ${monName(t)}`, `Anywhere in Astraea.`, () => [c('k:' + t), n], Math.min(1000, n / 10));
    for (const m of MINI_BOSSES) for (const n of [1, 3, 10]) S(`Mini-Boss Bounty: ${m.name}${n > 1 ? ` ×${n}` : ''}`, `${m.title}. Found at the ⭐ on your map.`, () => [slain()[m.id] || 0, n], 10 * n);
    for (const w of WORLD_BOSSES) for (const n of [1, 3, 10]) S(`World Boss: ${w.name.split(',')[0]}${n > 1 ? ` ×${n}` : ''}`, `${w.title}${w.id === 'wb_demonlord' ? ' · Lv 820 · needs Lv 410' : ''}.`, () => [slain()[w.id] || 0, n], w.id === 'wb_demonlord' ? 410 : 30 * n);
    for (const el of ELEMENT_KEYS) for (const n of [10, 50, 200, 500, 2000, 5000]) S(`Elemental Slayer: ${ELEMENTS[el].name} ×${n}`, `Finish monsters with ${ELEMENTS[el].name} damage.`, () => [c('e:' + el), n], n / 10);
    for (const [hab] of habs) for (const n of [10, 50, 200, 500, 1000]) S(`Night Hunt: ${hab} ×${n}`, 'Hunt after dark, when the undead rise.', () => [c('n:' + hab), n], n / 10);
    for (const [hab] of habs) for (const n of [1, 5, 20, 50, 100]) S(`Elite Hunt: ${hab} ×${n}`, 'Defeat elites and bosses in this region.', () => [c('el:' + hab), n], n * 3);
    for (const [hab] of habs) for (const v of [10, 25, 50, 100, 200, 300, 500, 700, 850, 1000]) S(`${hab}: Lv ${v}+ Prey`, `Defeat 25 monsters of Lv ${v} or higher here.`, () => [c(`lvk:${hab}|${v}`), 25], v);
    for (const D of DUNGEONS) for (const n of [25, 100, 250, 500, 1000]) S(`Dungeon Purge: ${D.name} ×${n}`, `Defeat monsters inside ${D.name} (Lv ${D.level}).`, () => [c('dk:' + D.id), n], D.level);
    for (const it of ['slime_core', 'wolf_pelt', 'goblin_ear', 'bone', 'orc_tusk', 'golem_heart', 'spirit_essence', 'abyss_shard', 'demon_horn', 'griffin_feather', 'wyvern_fang', 'magma_core', 'dragon_scale', 'mithril_ore', 'adamantite', 'moonleaf', 'fireblossom', 'frostcap', 'spirit_moss', 'bloodroot'])
      for (const n of [5, 15, 30, 60]) S(`Rare Materials: ${n} × ${it.replace(/_/g, ' ')}`, 'Hold this many in your bag (gather nodes or loot monsters).', () => [g.inventory?.count(it) || 0, n], n);
    for (const [hab] of habs) for (const n of [25, 100, 500, 2500]) S(`Regional Warden: ${hab} ×${n}`, `Defeat ${n} monsters of any kind in the ${hab}.`, () => [c('h:' + hab), n], n / 5);
    for (let pc = 30; pc <= 100; pc += 5) S(`Cartographer: ${pc}% of Astraea`, 'Reveal the fog of war across every continent and sea.', () => [Math.round((R()?.fog.count || 0) / 196), pc], pc * 5);
    for (const n of [1e3, 5e3, 2e4, 1e5, 5e5, 1e6, 5e6]) S(`Fortune: ${n.toLocaleString()} Gold Earned`, 'Earn gold from loot, quests and bounties.', () => [c('gold'), n], n / 5000);
    // Expansion 8: evolution tiers 4–6 (appended last so earlier quest IDs never shift)
    for (const cc of Object.keys(EVOLUTION)) for (const tier of [3, 4, 5]) {
      const r = EVO_REQ[cc][tier], nm = TIER_NAMES[cc]?.[tier] || TIER_LABEL[tier], sig = tier >= 4 ? SKILL_MAP.get(SIG[cc]?.[tier - 4]) : null;
      const q = P(`Evolution Trial: ${nm}`, `${CLASSES[cc]?.name || cc} tier ${tier + 1}/6 (${TIER_LABEL[tier]}, ×${TIER_MUL[tier]} stats). Trial: ${this.U.text(r)}. ${PASSIVE_TEXT[tier]}${sig ? ` Signature ultimate: ${sig.name}.` : ''}`,
        () => this.evoTier(cc) >= tier ? [1, 1] : (this.game.player.profile.classId === cc ? this.U.prog(r) : [0, 1]), { lv: TIER_LV[tier], unlock: { kind: 'evo', cls: cc, tier } });
      if (sig) this.skillQuest.set(sig.id, q.id);
    }
  }
  isDone(q) { const [a, m] = q.prog(); return a >= m; }
  // the tier the game actually uses (Evolution6.tier: trials in locked Story worlds, level elsewhere) for the
  // player's own class; other classes keep their stored trial tier
  evoTier(c) { const own = this.game.player.profile.classId === c, t = own ? this.exp.evo6?.tier(c) : undefined; return Math.max(t ?? 0, this.U.d.evo[c] || 0); }
  done(q) { return !!this.d.done[q.id]; }
  tabStats(tab) { let n = 0, d = 0; for (const q of this.quests) if (q.tab === tab) { n++; if (this.d.done[q.id]) d++; } return [d, n]; }

  // ---------------------------------------------------------------------------------------------
  // evaluation (chunked) & rewards
  update(dt) {
    const g = this.game; if (g.mode !== 'play') return;
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.5;
      const N = this.quests.length, done = [];
      for (let k = 0; k < 320; k++) { const q = this.quests[this.idx]; this.idx = (this.idx + 1) % N; if (this.d.done[q.id]) continue; try { if (this.isDone(q)) { this.d.done[q.id] = 1; done.push(q); } } catch { /* data not ready yet */ } }
      if (done.length) this.reward(done);
    }
    this.trT -= dt; if (this.trT <= 0) { this.trT = 1; this.renderTracker(); }
  }
  // Skill Trials pay only when the trial itself was passed. Skills handed out by the class (signature skills, the
  // Lv 10 ultimate, evolution skills) or by the Zero-to-Hero start complete the entry without a reward.
  earned(q) { const u = q.unlock; return u?.kind !== 'skill' || (this.U.locked && this.U.met(u.req)); }
  reward(list) {
    const pl = this.game.player; let xp = 0, gold = 0;
    this.d.pins = this.d.pins.filter((id) => !this.d.done[id]);
    list = list.filter((q) => this.earned(q));
    if (!list.length) return;   // only auto-learned skills: ticked off in the Tome, nothing paid
    for (const q of list) {
      // a quest can never pay like one far above the hero (a Lv 900 entry finished at Lv 6 used to give 10+ levels)
      const lv = Math.min(q.lv, pl.level + 5);
      // …nor more than one full level at once (levels are short at the start)
      xp += Math.round(Math.min(xpNeed(pl.level), xpUnit(Math.max(lv, pl.level * 0.5)) * (q.tab === 'main' ? TOME_MAIN_KE : TOME_KE))); gold += Math.round(5 + lv);
    }
    xp = Math.min(xp, xpNeed(pl.level));   // several entries ticked off in the same moment still give one level at most
    pl.addXp(xp, 'quest'); pl.addGold(gold, true);
    bus.emit('toast', { text: `✔ Quest complete: ${list[0].title}${list.length > 1 ? ` (+${list.length - 1} more)` : ''} · +${xp} XP · +${gold} gold`, cls: 'levelup' });
    this.game.audio?.play('levelup');
  }
  pin(id) {
    const P = this.d.pins, i = P.indexOf(id);
    if (i >= 0) P.splice(i, 1); else { if (P.length >= 3) P.shift(); P.push(id); }
    this.trT = 0;
  }
  unlockLine(q) {
    const u = q.unlock; if (!u) return '';
    if (u.kind === 'skill') { const s = SKILL_MAP.get(u.id); return `🔓 Unlocks skill <b>${esc(s.name)}</b> (${s.rarity}, ${ELEMENTS[s.element].name} ${FORMS[s.form]?.name || s.form}) · Prerequisite: ${esc(this.U.text(u.req))}`; }
    if (u.kind === 'skills') return `🔓 Unlocks ${u.ids.length} skill(s) at this level`;
    if (u.kind === 'evo') return `🔓 Unlocks class evolution <b>${TIER_NAMES[u.cls]?.[u.tier] || EVOLUTION[u.cls].names[u.tier]}</b> (tier ${u.tier + 1}/6 · ${TIER_LABEL[u.tier]} · ×${TIER_MUL[u.tier]} stats)`;
    if (u.kind === 'feature') { const f = FEATURES.find((x) => x.id === u.id); return `🔓 Unlocks feature <b>${f.name}</b>`; }
    if (u.kind === 'class') { const id = this.game.player.cls?.skills[u.i]; return id ? `🔓 Unlocks your class skill <b>${esc(SKILL_MAP.get(id)?.name)}</b>` : ''; }
    return '';
  }

  // ---------------------------------------------------------------------------------------------
  // HUD tracker
  buildTracker() {
    const hud = document.querySelector('#ui-root .quest-tracker'); if (!hud) return;
    const col = document.createElement('div'); col.className = 'trk-col';
    hud.before(col); col.appendChild(hud);
    this.trk = document.createElement('div'); this.trk.className = 'tome-tracker'; col.appendChild(this.trk);
    this.col = col;
    const menu = document.querySelector('#ui-root [data-a="menu"]');
    // 📖 Tome button + 📌 tracker toggle; the old 📖 Grimoire button becomes 🎛 Skill Loadout
    const old = document.querySelector('#ui-root [data-a="grimoire"]'); if (old) { old.textContent = '🎛'; old.title = 'Skill Loadout (G)'; }
    const mk = (txt, title, fn) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = txt; b.title = title; b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); menu?.before(b); return b; };
    mk('📖', 'Grand Quest Tome (J)', () => this.open());
    this.togBtn = mk('📌', 'Show / hide quest tracker (H)', () => this.toggle());
    this.applyToggle();
    this.trk.addEventListener('click', (e) => { const u = e.target.closest('[data-unpin]'); if (u) { e.stopPropagation(); this.pin(u.dataset.unpin); this.renderTracker(); } });
  }
  toggle() { this.d.tracker = !this.d.tracker; this.d.c.toggled = 1; this.applyToggle(); bus.emit('toast', { text: this.d.tracker ? '📌 Quest tracker shown (H)' : '📌 Quest tracker hidden (H)' }); }
  applyToggle() { if (this.col) this.col.classList.toggle('hidden', !this.d.tracker); if (this.togBtn) this.togBtn.style.opacity = this.d.tracker ? '1' : '0.55'; }
  renderTracker() {
    if (!this.trk || !this.d.tracker) return;
    let list = this.d.pins.map((id) => this.byId.get(id)).filter(Boolean);
    if (!list.length && this.nextQuest) { const nx = this.nextQuest(); if (nx) list = [nx]; }
    if (!list.length) { const next = this.quests.find((q) => q.tab === 'main' && !this.d.done[q.id] && !(() => { try { return this.isDone(q); } catch { return false; } })()); if (next) list = [next]; }
    const html = list.map((q) => {
      let [a, m] = [0, 1]; try { [a, m] = q.prog(); } catch { /* ignore */ }
      const pct = Math.max(0, Math.min(100, a / m * 100)), pinned = this.d.pins.includes(q.id);
      return `<div class="q tq"><div class="tq-h"><b>${q.id} · ${esc(q.title)}</b>${pinned ? `<span class="tq-x" data-unpin="${q.id}">✕</span>` : '<span class="muted"> (next)</span>'}</div><div class="tq-d">${esc(q.desc)}</div>${q.unlock ? `<div class="tq-u">${this.unlockLine(q)}</div>` : ''}<div class="bar tq-bar"><i style="width:${pct}%"></i><span>${Math.min(a, m).toLocaleString()} / ${m.toLocaleString()}</span></div></div>`;
    }).join('');
    if (html !== this._trk) { this._trk = html; this.trk.innerHTML = html; }
  }
  open(tab) { this.d.c.opened = 1; this.game.ui.openWin(this.ui, tab || this.ui.tab || 'main'); }
  hookInput() {
    const g = this.game;
    g.ui.openJournal = () => this.open();
    window.addEventListener('keydown', (e) => {
      if (g.mode !== 'play' || e.target.tagName === 'INPUT') return;
      if (e.code === 'KeyH') { if (e.shiftKey) g.player.toggleMount(); else this.toggle(); }
    });
    const M = g.ui.menu, mo = M.open.bind(M);
    M.open = (...a) => { mo(...a); const at = M.pause?.querySelector('[data-m="resume"]'); if (!at || M.pause.querySelector('[data-tome]')) return; const b = document.createElement('button'); b.className = 'btn gold'; b.dataset.tome = '1'; b.textContent = '📖 Grand Quest Tome (J)'; b.addEventListener('click', () => { g.audio.play('ui'); this.open(); }); at.after(b); };
    const help = document.querySelector('#ui-root .controls-help'); if (help) help.innerHTML = help.innerHTML.replace('H mount', 'H quest tracker · Shift+H mount').replace('J quests', 'J quest tome');
  }
}

// ================================================================================================
class TomeUI extends Window {
  constructor(game, T) { super(game, '📖 Grand Quest Tome', TABS); this.T = T; this.q = ''; this.f = 'all'; this.page = {}; this.sf = { cls: '', el: '', form: '', st: '' }; }
  renderBody(B) {
    const T = this.T, tab = this.tab;
    const total = T.quests.length, done = Object.keys(T.d.done).length;
    this.extra.innerHTML = `<span class="muted">${done.toLocaleString()} / ${total.toLocaleString()} quests · ${this.game.player.progress.unlocked.length} skills unlocked</span>`;
    if (tab === 'classes') { T.d.c.classes = 1; return this.classes(B); }
    if (tab === 'skills') return this.skills(B);
    const [d, n] = T.tabStats(tab);
    B.innerHTML = `<div class="row tome-head"><input type="search" placeholder="Search ${n.toLocaleString()} quests…" value="${esc(this.q)}" data-q style="flex:1;min-width:120px">
      <div class="seg">${[['all', 'All'], ['active', 'Active'], ['done', 'Done'], ['pinned', '📌'], ['unlock', '🔓 Unlocks']].map(([k, l]) => `<button class="${this.f === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
      <span class="muted">${d}/${n} complete${tab === 'main' || tab === 'guide' ? ' · <button class="btn small" data-guild>📜 Guild Board</button>' : ''}</span></div><div class="tome-list"></div>`;
    B.querySelector('[data-q]').addEventListener('input', (e) => { this.q = e.target.value; this.page[tab] = 0; this.list(); });
    this.on('[data-f]', 'click', (n2) => { this.f = n2.dataset.f; this.page[tab] = 0; this.render(); });
    this.on('[data-guild]', 'click', () => this.game.ui.openGuild('board'));
    this.list();
  }
  list() {
    const T = this.T, tab = this.tab, L = this.body.querySelector('.tome-list'); if (!L) return;
    const q = this.q.trim().toLowerCase(), f = this.f;
    const all = T.quests.filter((x) => x.tab === tab && (!q || x.title.toLowerCase().includes(q) || x.desc.toLowerCase().includes(q) || x.id.toLowerCase() === q)
      && (f === 'all' || (f === 'done' ? T.d.done[x.id] : f === 'active' ? !T.d.done[x.id] : f === 'pinned' ? T.d.pins.includes(x.id) : !!x.unlock)));
    const per = 20, pages = Math.max(1, Math.ceil(all.length / per)), p = Math.min(this.page[tab] || 0, pages - 1);
    const items = all.slice(p * per, p * per + per).map((x) => {
      let [a, m] = [0, 1]; try { [a, m] = x.prog(); } catch { /* ignore */ }
      const dn = T.d.done[x.id], pinned = T.d.pins.includes(x.id), pct = Math.max(0, Math.min(100, a / m * 100));
      return `<div class="card tq-card ${dn ? 'dim' : ''}"><div class="t">${dn ? '✔' : '◇'} <span class="muted">${x.id}</span> ${esc(x.title)} <span class="muted" style="font-size:11px">· Lv ${Math.round(x.lv)}</span></div><div class="s">${esc(x.desc)}</div>${x.unlock ? `<div class="s tq-u">${T.unlockLine(x)}</div>` : ''}
        <div class="row" style="flex-wrap:nowrap"><div class="bar tq-bar" style="flex:1"><i style="width:${dn ? 100 : pct}%"></i><span>${dn ? 'Complete' : `${Math.min(a, m).toLocaleString()} / ${m.toLocaleString()}`}</span></div>${dn ? '' : `<button class="btn small ${pinned ? 'gold' : ''}" data-pin="${x.id}">📌${pinned ? ' Pinned' : ' Pin'}</button>`}</div></div>`;
    }).join('');
    L.innerHTML = `${items || '<div class="muted">No quests match.</div>'}<div class="row" style="justify-content:center;margin-top:6px"><button class="btn small" data-pg="-1" ${p ? '' : 'disabled'}>◀</button><span class="muted">Page ${p + 1} / ${pages} · ${all.length.toLocaleString()} quests</span><button class="btn small" data-pg="1" ${p < pages - 1 ? '' : 'disabled'}>▶</button></div>`;
    this.on('[data-pin]', 'click', (n2) => { T.pin(n2.dataset.pin); this.list(); }, L);
    this.on('[data-pg]', 'click', (n2) => { this.page[tab] = p + +n2.dataset.pg; this.list(); L.scrollTop = 0; this.body.scrollTop = 0; }, L);
  }
  // Task 4: say plainly when the weapon in hand does not feed the next evolution trial's hit counter
  // Task 6: the class weapon hit trial — say plainly whether the weapon in hand counts
  weaponHint(k, curT) {
    const pl = this.game.player, r = EVO_REQ[k]?.[curT + 1], c = r?.of?.find((x) => x.t === 'chits'); if (!c) return '';
    const need = classArch(k), held = archetypeOf(pl.weaponType), nm = (w) => w.charAt(0).toUpperCase() + w.slice(1);
    return held === need ? `<div class="s muted">✔ Your equipped ${nm(pl.weaponType)} counts toward this class's hit trial (${ARCH_NAME[need]}).</div>`
      : `<div class="s" style="color:#ffb060">⚠ Your equipped ${nm(pl.weaponType)} does NOT count toward the ${esc(CLASSES[k].name)} hit trial — hold a ${ARCH_NAME[need]}.</div>`;
  }
  // every condition of the next tier with its progress, so the player sees exactly what is missing
  trialBreakdown(k, tier) {
    const U = this.T.U, r = EVO_REQ[k]?.[tier]; if (!r) return '';
    const rows = (r.of || [r]).map((x) => { const [a, b] = U.prog(x), ok = U.met(x); return `<li style="color:${ok ? '#9be36a' : '#ffd0a0'}">${ok ? '✔' : '✖'} ${esc(U.text(x))} <span class="muted">(${Math.min(a, b).toLocaleString()}/${b.toLocaleString()})</span></li>`; }).join('');
    return `<div class="s"><b>Next: Tier ${tier + 1} — what is still missing</b><ul style="margin:4px 0 0 16px;padding:0">${rows}</ul></div>`;
  }
  // Task 6.1: level progress + where the XP came from (kept compact for Mobile Lite)
  levelBox() {
    const g = this.game, pl = g.player, pr = pl.progress, need = g.state.xpToNext(), S = this.T.exp.d.xpx?.src || {};
    const tot = Object.values(S).reduce((a, b) => a + b, 0) || 1;
    const src = Object.entries(SRC_NAME).filter(([k]) => S[k]).map(([k, n]) => `<span style="white-space:nowrap">${n} ${Math.round(S[k] / tot * 100)}%</span>`).join(' · ');
    const top = pr.level >= 1000;
    return `<div class="evo-tier" style="margin-bottom:6px"><b>📈 Lv ${pr.level}${top ? ' — MAX' : ` → ${pr.level + 1}`}</b> <span class="muted">${top ? 'Level 1000 reached.' : `${Math.floor(pr.xp).toLocaleString()} / ${need.toLocaleString()} XP · ${Math.max(0, need - Math.floor(pr.xp)).toLocaleString()} to go`}</span><br><span class="muted" style="font-size:12px">XP earned by source: ${src || 'none yet'}. Bosses, dungeons, quests and exploration pay far more per minute than weak monsters; monsters well below your level pay little.</span></div>`;
  }
  classes(B) {
    const T = this.T, U = T.U, pl = this.game.player, mine = pl.profile.classId;
    B.innerHTML = this.levelBox() + `<div class="muted" style="font-size:12px;margin-bottom:6px">Every class evolves on its own: hits with the class weapon, bosses and dungeons count only for the class you were playing. Artifacts are a shared collection. Your current class's next trial is broken down below.</div><div class="cards">${Object.keys(CLASSES).map((k) => {
      const C = CLASSES[k], E = EVOLUTION[k], S = C.stats || {}, ev = U.d.evo[k] || 0;
      const curT = this.T.exp.evo6?.tier(k) ?? ev;
      const extra = (i) => (i === 1 ? ` · adds ${E.skills.map((id) => SKILL_MAP.get(id)?.name).join(', ')}` : i === 2 ? ` · ultimate ${SKILL_MAP.get(E.ult)?.name || '—'}` : i >= 4 ? ` · signature ${SKILL_MAP.get(SIG[k]?.[i - 4])?.name || '—'}` : '');
      const tiers = E ? (TIER_NAMES[k] || E.names).map((n, i) => `<div class="evo-tier">${i === 0 ? '🟢' : curT >= i ? '✅' : '🔒'} <b>Tier ${i + 1} · ${TIER_LABEL[i]}: ${n}</b> <span class="muted">(Lv ${TIER_LV[i]} · ×${TIER_MUL[i]} stats)</span><br><span class="muted">${i ? `Trial: ${esc(U.text(EVO_REQ[k][i]))}${extra(i)}` : 'Available from the start'} — ${PASSIVE_TEXT[i]}</span></div>`).join('') : '';
      return `<div class="card" style="${k === mine ? 'border-color:#ffd36a' : ''}"><div class="t">${esc(C.name)}${k === mine ? ' ✦ (you)' : ''} <span class="muted" style="font-size:12px">· Tier ${curT + 1}/6 ${esc(TIER_NAMES[k]?.[curT] || '')}</span></div>
        <div class="s"><b>Role:</b> ${ROLE[k] || '—'} · <b>Weapon:</b> ${C.weapon} · <b>Element:</b> ${ELEMENTS[C.element]?.name || C.element}<br><b>Stats:</b> HP ${S.hp} · MP ${S.mp} · ATK ${S.atk} · SPD ×${S.spd}<br>${esc(C.desc || '')}</div>
        <div class="s"><b>Signature skills:</b> ${(C.skills || []).map((id, i) => `${SKILL_MAP.get(id)?.name || id} (Lv ${CLASS_SKILL_LEVELS[i]})`).join(' · ')} · <b>Ultimate:</b> ${SKILL_MAP.get(C.ultimate)?.name || '—'} (Lv ${ULT_LEVEL})</div>
        ${k === mine && curT < 5 ? this.trialBreakdown(k, curT + 1) + this.weaponHint(k, curT) : ''}<div class="s">${tiers}</div></div>`;
    }).join('')}</div>`;
  }
  skills(B) {
    const sf = this.sf;
    const opt = (k, list, label) => `<select data-sf="${k}"><option value="">${label}</option>${list.map(([v, n]) => `<option value="${v}" ${sf[k] === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    B.innerHTML = `<div class="row tome-head"><input type="search" placeholder="Search ${SKILLS.length.toLocaleString()} skills…" value="${esc(this.q2 || '')}" data-q2 style="flex:1;min-width:120px">
      ${opt('cls', Object.keys(CLASSES).map((k) => [k, CLASSES[k].name]), 'All classes')}${opt('el', ELEMENT_KEYS.map((e) => [e, ELEMENTS[e].name]), 'All elements')}${opt('form', FORM_KEYS.map((f) => [f, FORMS[f].name]), 'All shapes')}${opt('st', [['un', '🔓 Unlocked'], ['lk', '🔒 Locked']], 'Any status')}
      <button class="btn small" data-loadout>🎛 Skill Loadout (G)</button></div><div class="tome-list"></div>`;
    B.querySelector('[data-q2]').addEventListener('input', (e) => { this.q2 = e.target.value; this.page.skills = 0; this.skillList(); });
    B.querySelectorAll('[data-sf]').forEach((s) => s.addEventListener('change', () => { sf[s.dataset.sf] = s.value; this.page.skills = 0; this.skillList(); }));
    this.on('[data-loadout]', 'click', () => this.game.ui.openGrimoire());
    this.skillList();
  }
  skillList() {
    const T = this.T, U = T.U, L = this.body.querySelector('.tome-list'), sf = this.sf, pl = this.game.player, q = (this.q2 || '').trim().toLowerCase(); if (!L) return;
    const clsSet = sf.cls ? new Set([...(CLASSES[sf.cls].skills || []), CLASSES[sf.cls].ultimate, ...(EVOLUTION[sf.cls]?.skills || []), EVOLUTION[sf.cls]?.ult]) : null;
    const have = new Set(pl.progress.unlocked), unl = (s) => !U.locked || have.has(s.id);
    const all = SKILLS.filter((s) => (!clsSet || clsSet.has(s.id)) && (!sf.el || s.element === sf.el) && (!sf.form || s.stages.some((st) => st.form === sf.form)) && (!sf.st || (sf.st === 'un') === unl(s)) && (!q || s.name.toLowerCase().includes(q) || s.id.includes(q)));
    const per = 24, pages = Math.max(1, Math.ceil(all.length / per)), p = Math.min(this.page.skills || 0, pages - 1);
    const items = all.slice(p * per, p * per + per).map((s) => {
      const r = U.reqOf(s.id), open = unl(s), qid = T.skillQuest.get(s.id), F2 = FORMS[s.form], heal = s.mods.includes('lifesteal');
      return `<div class="card ${open ? '' : 'dim'}" style="border-color:${RARITY[s.rarity]?.color || ''}"><div class="t">${open ? '🔓' : '🔒'} ${esc(s.name)} <span style="color:${RARITY[s.rarity]?.color};font-size:11px">${s.unique ? 'UNIQUE' : s.rarity.toUpperCase()}</span></div>
        <div class="s">${ELEMENTS[s.element].name} · ${F2?.name || s.form}${s.mods.length ? ' · ' + s.mods.map((m) => MODIFIERS[m]?.name || m).join(', ') : ''}${s.title ? ` · “${esc(s.title)}”` : ''}</div>
        <div class="s">${esc(s.desc)}</div>
        <div class="s">⚔ Base ${s.dmg} × (ATK ÷ 14)${heal ? ' · ♥ heals from damage dealt' : ''} · 💧 ${s.mana} MP · ⏱ ${s.cd}s${s.range ? ` · 📏 ${s.range} m` : ''}</div>
        ${open ? '' : `<div class="s tq-u">Requires: ${esc(r ? U.text(r) : '—')}${qid ? ` · Quest <b>${qid}</b>` : ''}</div>`}</div>`;
    }).join('');
    L.innerHTML = `<div class="cards">${items || '<div class="muted">No skills match.</div>'}</div><div class="row" style="justify-content:center;margin-top:6px"><button class="btn small" data-pg="-1" ${p ? '' : 'disabled'}>◀</button><span class="muted">Page ${p + 1} / ${pages} · ${all.length.toLocaleString()} skills</span><button class="btn small" data-pg="1" ${p < pages - 1 ? '' : 'disabled'}>▶</button></div>`;
    this.on('[data-pg]', 'click', (n2) => { this.page.skills = p + +n2.dataset.pg; this.skillList(); this.body.scrollTop = 0; }, L);
  }
}
