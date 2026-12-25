import { Guide } from '../ui/Guide.js';
import { MeshKit } from '../character/CharacterBuilder.js';
import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { pick, rand } from '../core/utils.js';
import { NPC } from '../world/Allies.js';
import { ENEMY_TYPES } from '../world/Enemy.js';
import { Realms } from './Realms.js';
import { RaceSystem } from '../character/RaceSystem.js';
import { ClassSystem } from '../character/ClassSystem.js';
import { Planet } from '../world/Planet.js';
import { Voyage } from '../world/Voyage.js';
import { Residents } from '../world/Residents.js';
import { Cities } from '../world/Cities.js';
import { CityLife } from '../world/CityLife.js';
import { Legion } from '../kingdom/Legion.js';
import { Royal } from '../kingdom/Royal.js';
import { Factions } from '../world/Factions.js';
import { ArtifactSystem } from '../economy/Artifacts.js';
import { CombatFeel } from '../world/CombatFeel.js';
import { Squad } from '../character/Squad.js';
import { Fates } from '../story/Fates.js';
import { LevelSystem } from '../core/LevelCap.js';
import { BossRanks } from '../world/BossRanks.js';
import { XpSystem, xpUnit } from '../progression/XpCurve.js';
import { Academy } from '../story/Academy.js';
import { WorldRules } from '../world/WorldRules.js';
import { AnimeCombat } from '../combat/AnimeCombat.js';
import { AdaptiveAudio } from '../audio/AdaptiveAudio.js';
import { Unlocks } from '../progression/Unlocks.js';
import { QuestTome } from '../progression/QuestTome.js';
import { Origins } from '../story/Origins.js';
import { Sheathe } from '../combat/Sheathe.js';
import { StoryChapters } from '../progression/StoryChapters.js';
import { DeepCreator } from '../character/DeepCreator.js';
import { Evolution6 } from '../progression/Evolution6.js';
import { HudToolbar } from '../ui/HudToolbar.js';
import { ModelLook } from '../engine/ModelLook.js';
import { mergeStatic } from '../engine/StaticMerge.js';

// ================================================================================================
// Expansion Update 1 hub. Everything here hooks into the existing engine from the outside
// (wrapping a few engine methods) so the core files stay untouched apart from 3 one-line hooks.
// ================================================================================================
export const ORIGINS = {
  royal: { icon: '👑', name: 'Royal Capital Summoning', desc: 'Summoned by King Aldric in Aurelia\'s Grand Plaza as the prophesied hero. +15% XP, 300 gold.', x: 0, z: 26, gold: 300 },
  noble: { icon: '🏰', name: 'Noble Reincarnation', desc: 'Reborn as the heir of a minor noble house beside Aurelia Castle, with a 2,500 gold inheritance.', x: 42, z: 44, gold: 2500 },
  wilderness: { icon: '🌲', name: 'Wilderness Drop', desc: 'Dropped alone in the wilds between kingdoms. Only 30 gold, but +25% stamina and extra supplies.', x: -290, z: -250, gold: 30 },
  demon: { icon: '😈', name: 'Demon Continent Exile', desc: 'Exiled to the borders of Netheris. Deadly start; +20% damage at night, foes drop more gold.', x: 400, z: 380, gold: 120 },
};
export const DEATH_LAWS = {
  standard: { icon: '💾', name: 'Standard Save', desc: 'Fall in battle and wake at the nearest village (lose 10% gold).' },
  chrono: { icon: '⏳', name: 'Chrono Regression', desc: 'Death rewinds time to the last safe moment before the fatal battle. You keep your memories: each death to the same foe gives +12% damage against it (max +36%).' },
};
export const THREATS = [
  { name: 'Peaceful', mul: 0.7, rew: 0.8, desc: 'Monsters are weaker (×0.7). Relaxed exploration.' },
  { name: 'Standard', mul: 1, rew: 1, desc: 'The intended balance.' },
  { name: 'Perilous', mul: 1.4, rew: 1.25, desc: 'Monsters ×1.4 HP & damage, +25% XP and gold.' },
  { name: 'Calamity', mul: 2, rew: 1.6, desc: 'Monsters ×2. +60% XP and gold. For veterans.' },
  { name: 'Apocalypse', mul: 3, rew: 2.2, desc: 'Monsters ×3. +120% XP and gold. The world wants you dead.' },
];
export const WEATHER = {
  clear: { name: 'Clear Skies', fog: 1, tint: null },
  manastorm: { name: 'Mana Storm', fog: 0.75, tint: [0.75, 0.55, 1.2], desc: 'Mana regenerates fast; spells hit 15% harder.' },
  aethermist: { name: 'Aether Mist', fog: 0.4, tint: [0.85, 0.95, 1.05], desc: 'Thick mist — monsters notice you later.' },
  solarflare: { name: 'Solar Flare', fog: 1.1, tint: [1.2, 1.0, 0.8], desc: 'All damage +15%. Vampires suffer.' },
  starfall: { name: 'Starfall', fog: 0.95, tint: [0.8, 0.85, 1.15], desc: 'Falling stars leave craters full of gold.' },
};

const _v = new THREE.Vector3();
export class Expansion {
  constructor(game) {
    this.game = game;
    const s = game.state;
    s.expansion = s.expansion || { intel: {}, craters: [], weather: 'clear', weatherT: 180, originDone: false };
    this.d = s.expansion;
    this.setup = s.setup || { mode: s.worldMode, origin: null, death: 'standard', threat: 1 };
    this.threat = THREATS[this.setup.threat ?? 1] || THREATS[1];
    this.snap = null; this.snapT = 0;
    this.eventT = 30; this.events = [];
    this.weatherFog = 1;
    this.buff = 0;
    this.craterGroup = new THREE.Group(); game.renderer.scene.add(this.craterGroup);
    this.races = new RaceSystem(game);
    this.classes = new ClassSystem(game, this);      // Expansion 2: classes, awakening, fusion, mana core
    this.realms = new Realms(game, this);
    this.planet = game.planet = new Planet(game);      // streamed outer continents & oceans
    this.voyage = new Voyage(game, this);              // ships, airships, warp network
    this.cities = new Cities(game);                    // dense class-stratified kingdom cities
    this.residents = new Residents(game, this);        // named buildings, residents, bespoke quests
    this.cityLife = new CityLife(game, this);          // wards, noble rivalry, street life
    this.legion = new Legion(game, this);              // Expansion 2: legion siege battles
    this.royal = new Royal(game, this);                // royal governance
    this.factions = new Factions(game, this);          // world factions, bounties, rumours
    this.artifacts = new ArtifactSystem(game, this);   // Expansion 3: 50 named artifacts
    this.combat = new CombatFeel(game, this);          // skill clashes, boss shields, siege safety
    this.squad = new Squad(game, this);                // 3-member squad, combo ultimates
    this.fates = new Fates(game, this);                // Expansion 4: heroines, Tree of Fates, episode log
    this.levels = new LevelSystem(game, this);         // Expansion 4.5: Lv 1000 cap, stat curve, 50% boss gate
    this.academy = new Academy(game, this);            // Expansion 4.5: optional Royal Grand Academy arc
    this.rules = new WorldRules(game, this);           // Expansion 5A: walls, gates, safe zones, habitats, fog, dungeons
    this.combat5 = new AnimeCombat(game, this);        // Expansion 5B: weapon combos, trails, stances, skill poses, hit reactions
    this.sound = new AdaptiveAudio(game, this);        // Expansion 6: procedural SFX + crossfading adaptive BGM
    this.unlocks = new Unlocks(game, this);            // Expansion 7: progressive skill / evolution / feature locks
    this.tome = new QuestTome(game, this, this.unlocks); // Expansion 7: 2,000+ quest Grand Quest Tome, tracker, encyclopedia
    this.guide = new Guide(game, this);                // first steps for new Story heroes
    this.origins = new Origins(game, this);            // Patch 7.5: 5 Isekai origins with opening scenes
    this.sheathe = new Sheathe(game, this);            // Patch 7.5: draw / sheathe weapon (R)
    this.chapters = new StoryChapters(game, this);     // Patch 7.5: 28-chapter branching main story
    this.deepLook = new DeepCreator(game, this);       // Expansion 8: deep 3D character creator + Randomize
    this.xp = new XpSystem(game, this);                // Task 6.1: XP curve, sources & breakdown
    this.ranks = new BossRanks(game, this);            // Task 6: boss ranks (Ferocious → Eternal), rank combat & rewards
    this.evo6 = new Evolution6(game, this);            // Expansion 8: 6-tier class evolutions to Lv 1000
    this.models = new ModelLook(game, this);           // Expansion 8.1: Smooth Procedural / 3D Models look switch
    this.toolbar = new HudToolbar(game);               // Expansion 8: collapsible top-right toolbar (built last)
    this.mergedPieces = mergeStatic(game.renderer.scene);   // Expansion 8.1: many-piece buildings → one mesh per material
    { const R = this.residents, t = R.targets.bind(R); R.targets = () => { const a = t(), b = this.factions.target(); if (b) a.push(b); a.push(...this.artifacts.targets()); return a; }; }
    this.game.player.recalc(false);
    window.addEventListener('keydown', (e) => {
      if (this.game.mode !== 'play' || e.target.tagName === 'INPUT') return;
      if (e.code === 'KeyK') this.game.ui.openWin(this.classes.ui, 'class');
      else if (e.code === 'KeyO') this.game.ui.openWin(this.royal.ui, 'rule');
      else if (e.code === 'KeyY') this.game.ui.openWin(this.factions.ui, 'tower');
      else if (e.code === 'KeyL') this.game.ui.openWin(this.artifacts.ui, 'equip');
    });
    this.install();
    this.guardVitals();
    this.xp.wrap();                                    // Task 6.1: outermost addXp(v, source) wrapper                                // Task 4: keep HP/MP % through the whole recalc chain (installed last)
  }

  // ---------------------------------------------------------------------------------------------
  // Every system that adds Max HP wraps player.recalc(); the inner layers re-apply the HP % before the
  // outer layers grow Max HP, so each recalc used to shave current HP. This outermost wrapper records the
  // HP / MP fraction BEFORE the whole chain and restores it after (fill = true still heals fully).
  guardVitals() {
    const pl = this.game.player, chain = pl.recalc;
    const frac = (v, m) => (m > 0 && Number.isFinite(v) ? Math.min(1, Math.max(0, v / m)) : 1);
    pl.recalc = (fill = false) => {
      const hf = frac(pl.hp, pl.maxHp), mf = frac(pl.mp, pl.maxMp);
      chain(fill);
      if (!Number.isFinite(pl.maxHp) || pl.maxHp < 1) pl.maxHp = 1;
      if (!Number.isFinite(pl.maxMp) || pl.maxMp < 0) pl.maxMp = 0;
      if (!fill) { pl.hp = hf > 0 ? Math.max(1, Math.round(pl.maxHp * hf)) : 0; pl.mp = pl.maxMp * mf; }
      pl.hp = Number.isFinite(pl.hp) ? Math.min(pl.maxHp, Math.max(0, pl.hp)) : pl.maxHp;
      pl.mp = Number.isFinite(pl.mp) ? Math.min(pl.maxMp, Math.max(0, pl.mp)) : pl.maxMp;
    };
  }
  install() {
    const g = this.game, s = g.state;
    document.body.classList.toggle('story-world', s.worldMode !== 'creative');
    // Story worlds hide every Creative cheat.
    if (s.worldMode !== 'creative' && s.setup) {
      s.creative = false;
      const deny = () => bus.emit('toast', { text: '🔒 Creative powers are disabled in Story & Survival Mode.' });
      g.setCreative = deny;
      const cp = g.ui.creative; cp.toggle = deny; cp.open = deny;
    }
    // Threat tier: scale every monster as it spawns.
    const sp = g.spawner, spawn = sp.spawnEnemy.bind(sp), T = this.threat;
    sp.spawnEnemy = (type, pos, level, opts) => {
      const e = spawn(type, pos, level, opts);
      if (e && T.mul !== 1) { e.maxHp = Math.round(e.maxHp * T.mul); e.hp = e.maxHp; e.atk *= T.mul; e.xpValue = Math.round(e.xpValue * T.rew); e.goldValue = Math.round(e.goldValue * T.rew * (this.setup.origin === 'demon' ? 1.3 : 1)); }
      return e;
    };
    // Damage: Chrono intel, origin, weather and racial modifiers.
    const W = g.world, dmgFn = W.damage.bind(W);
    W.damage = (target, amount, o = {}) => {
      const pl = g.player;
      if (o.source === pl && target !== pl) { amount *= this.outgoingMul(target, o); if (target.team === 'enemy') this.artifacts?.onPlayerHit(target, amount); }
      else if (target === pl) amount *= this.races.incomingMul(o) * (this.factions?.incomingMul(o.source) || 1);
      return dmgFn(target, amount, o);
    };
    // Origin XP bonus (royal summoning) and racial stat changes.
    const pl = g.player, addXp = pl.addXp.bind(pl);
    pl.addXp = (v) => addXp(v * (this.setup.origin === 'royal' ? 1.15 : 1));
    const recalc = pl.recalc.bind(pl);
    pl.recalc = (fill) => { recalc(fill); if (this.setup.origin === 'wilderness') pl.maxSt = Math.round(pl.maxSt * 1.25); this.races.applyStats(pl); this.classes?.applyStats(pl); this.factions?.applyStats(pl); this.artifacts?.applyStats(pl); if (fill) { pl.st = pl.maxSt; pl.hp = pl.maxHp; pl.mp = pl.maxMp; } };
    pl.recalc(false);
    bus.on('skill:cast', ({ ult }) => { if (ult) { const t = pl.lockTarget || pl.aimTarget; this.crater(t?.alive ? t.pos : pl.pos.clone().addScaledVector(new THREE.Vector3(Math.sin(pl.facing), 0, Math.cos(pl.facing)), 6), 5); } });
    for (const c of this.d.craters) this.buildCrater(c);
    const cr = g.ui.creator, confirm = cr.confirm.bind(cr);
    cr.confirm = () => { const isNew = cr.isNew; confirm(); if (isNew) this.originRewards(); };
  }
  outgoingMul(target, o) {
    const g = this.game;
    let m = 1;
    const key = target.type || target.name;
    m *= 1 + Math.min(3, this.d.intel[key] || 0) * 0.12;
    if (this.setup.origin === 'demon' && g.sky.isNight()) m *= 1.2;
    const w = this.d.weather;
    if (w === 'solarflare') m *= 1.15;
    if (w === 'manastorm' && !o.melee) m *= 1.15;
    if (this.buff > 0) m *= 1.2;
    return m * this.races.outgoingMul(target, o) * (o.melee ? 1 : (this.factions?.spellMul() || 1));
  }

  // New world: place the hero according to the chosen Isekai Origin.
  applyOrigin() {
    const g = this.game, O = ORIGINS[this.setup.origin];
    if (!O || this.d.originDone || g.state.hasSave) return;
    this.d.originDone = true;
    let x = O.x, z = O.z;
    for (let i = 0; i < 30 && g.terrain.getHeight(x, z) < 0.6; i++) { x += 12; z += 9; }   // never start in a lake
    g.player.pos.set(x, g.world.getHeight(x, z), z);
    g.rig.snapBehind(g.player.facing);
  }
  // after the Character Creator resets progress for the new hero
  originRewards() {
    const g = this.game, O = ORIGINS[this.setup.origin]; if (!O) return;
    g.player.progress.gold = O.gold;
    if (this.setup.origin === 'wilderness') g.inventory.add('potion_hp', 6, true);
    g.player.recalc(true);
    g.state.save();
    this.originIntro();
  }
  originIntro() {
    const O = ORIGINS[this.setup.origin]; if (!O) return;
    this.banner(`${O.icon} ${O.name}`, this.setup.death === 'chrono' ? 'CHRONO REGRESSION IS ACTIVE' : 'YOUR STORY BEGINS', '#ffd36a');
  }
  banner(title, sub, color = '#fff') {
    if (!this.bannerEl) { this.bannerEl = document.createElement('div'); this.bannerEl.className = 'realm-banner'; document.getElementById('ui-root').appendChild(this.bannerEl); }
    const b = this.bannerEl; b.style.color = color; b.innerHTML = `${title}<small>${sub || ''}</small>`;
    b.classList.add('show'); clearTimeout(this._bt); this._bt = setTimeout(() => b.classList.remove('show'), 3200);
  }

  // ---------------------------------------------------------------------------------------------
  // Chrono Regression ("return by death")
  inDanger() {
    const pl = this.game.player;
    for (const e of this.game.world.hostilesOf('player')) {
      const d2 = e.pos.distanceToSquared(pl.pos);
      if (d2 < 26 * 26 || ((e.isBoss || e.elite) && d2 < 90 * 90)) return true;
    }
    return false;
  }
  takeSnapshot() {
    const g = this.game, pl = g.player, pr = pl.progress;
    this.snap = { pos: pl.pos.clone(), hp: pl.hp, mp: pl.mp, gold: pr.gold, xp: pr.xp, level: pr.level, time: g.sky.time, dungeon: g.dungeon.active?.id || null };
  }
  onPlayerDeath(pl) {
    if (this.artifacts?.tryRevive(pl)) return true;
    if (this.setup.death !== 'chrono' || !this.snap) return false;
    const g = this.game, S = this.snap;
    if (S.dungeon && g.dungeon.active?.id !== S.dungeon) return false;   // the moment we'd rewind to no longer exists
    const killer = pl.lastHitBy, key = killer?.type || killer?.name;
    if (key) this.d.intel[key] = Math.min(3, (this.d.intel[key] || 0) + 1);
    if (!this.flash) { this.flash = document.createElement('div'); this.flash.className = 'chrono-flash'; document.body.appendChild(this.flash); }
    this.flash.classList.add('on');
    g.audio?.play('domain', { element: 'time', dur: 2 });
    g.fx.slowMo(0.2, 1.2);
    setTimeout(() => {
      if (g.dungeon.active && !S.dungeon) g.dungeon.exit(true);
      pl.alive = true; pl.deadTimer = 0; pl.action = null; pl.status.clear();
      pl.pos.copy(S.pos); pl.vel.set(0, 0, 0);
      pl.hp = Math.max(S.hp, pl.maxHp * 0.5); pl.mp = S.mp; pl.invuln = 3;
      g.sky.time = S.time;
      if (killer?.alive) { killer.hp = killer.maxHp; killer.target = null; }
      for (const e of g.world.hostilesOf('player')) if (e.target === pl) e.target = null;
      g.rig.snapBehind(pl.facing);
      this.flash.classList.remove('on');
      this.banner('⏳ CHRONO REGRESSION', key ? `YOU REMEMBER ${String(killer.name || key).toUpperCase()} · +${(this.d.intel[key] * 12)}% DAMAGE` : 'TIME FLOWS BACKWARD', '#9adfff');
    }, 1400);
    return true;
  }

  // ---------------------------------------------------------------------------------------------
  // Random world events every 30 s, mana weather, persistent battle craters
  update(dt) {
    const g = this.game;
    document.body.classList.toggle('ui-open', g.mode !== 'play' || !!g.ui.anyOpen?.());
    if (g.mode !== 'play') return;
    const pl = g.player;
    this.races.update(dt);
    this.realms.update(dt);
    this.planet.update(dt);
    this.voyage.update(dt);
    this.residents.update(dt);
    this.cityLife.update(dt);
    this.legion.update(dt); this.royal.update(dt); this.factions.update(dt); this.classes.update();
    this.guide.update(dt); this.artifacts.update(dt); this.combat.update(dt); this.squad.update(); this.fates.update(dt); this.levels.update(dt); this.academy.update(dt); this.rules.update(dt); this.combat5.update(dt); this.sound.update(dt); this.unlocks.update(dt); this.tome.update(dt); this.origins.update(); this.sheathe.update(); this.chapters.update(dt); this.evo6.update(dt); this.models.update(dt); this.ranks.update(dt); this.xp.update(dt);
    this.cities.update(dt, g.elapsed);
    if (this.buff > 0) this.buff -= dt;
    // chrono snapshots: only in calm moments, never while a boss is near
    this.snapT -= dt;
    if (this.setup.death === 'chrono' && pl.alive && this.snapT <= 0 && !this.inDanger()) { this.snapT = 10; this.takeSnapshot(); }
    // weather
    this.d.weatherT -= dt;
    if (this.d.weatherT <= 0) this.setWeather(Math.random() < 0.45 ? 'clear' : pick(['manastorm', 'aethermist', 'solarflare', 'starfall']));
    const W = WEATHER[this.d.weather] || WEATHER.clear;
    this.weatherFog += ((W.fog || 1) - this.weatherFog) * Math.min(1, dt * 0.5);
    if (W.tint) g.renderer.scene.fog.color.multiply(_c.setRGB(...W.tint));
    if (this.d.weather === 'manastorm' && pl.alive) { pl.gainMana(pl.maxMp * 0.02 * dt); if (Math.random() < dt * 2) g.particles.burst({ pos: _v.copy(pl.pos).add(new THREE.Vector3(rand(-25, 25), rand(6, 16), rand(-25, 25))), count: 6, color: 0xb070ff, color2: 0x60e0ff, speed: 3, life: 1.2, size: 0.5 }); }
    if (this.d.weather === 'starfall' && Math.random() < dt / 25 && !g.dungeon.active) this.meteor();
    // events
    for (const ev of this.events) { ev.t -= dt; if (ev.update) ev.update(dt); if (ev.t <= 0) ev.end?.(); }
    this.events = this.events.filter((e) => e.t > 0);
    this.eventT -= dt;
    if (this.eventT <= 0) { this.eventT = 30; if (!g.dungeon.active && !g.tournament?.active && !g.arena?.active && pl.alive && !this.realms.inRealm() && !this.voyage.active() && g.planet.biomeAt(pl.pos.x, pl.pos.z) !== 'ocean') this.randomEvent(); }
  }
  setWeather(k) {
    this.d.weather = k; this.d.weatherT = rand(150, 300);
    const W = WEATHER[k];
    if (k !== 'clear') bus.emit('toast', { text: `🌦 Mana Weather: ${W.name} — ${W.desc}`, color: '#c8a0ff' });
  }
  randomEvent() {
    const g = this.game, pl = g.player;
    const ang = rand(0, Math.PI * 2), at = pl.pos.clone().add(new THREE.Vector3(Math.cos(ang) * 30, 0, Math.sin(ang) * 30));
    at.y = g.world.getHeight(at.x, at.z);
    const kind = pick(['ambush', 'ambush', 'merchant', 'meteor', 'shrine', 'redgate', 'treasure']);
    if (kind === 'ambush') {
      const pool = Object.keys(ENEMY_TYPES).filter((k) => ENEMY_TYPES[k].hp <= 60 + pl.level * 14 && ENEMY_TYPES[k].hp < 600 && !/boss|lord|king|general|titan|dragon|behemoth|hero/i.test(k));
      const t = pick(pool.length ? pool : ['goblin', 'wolf']);
      for (let i = 0; i < 3 + Math.floor(Math.random() * 3); i++) g.spawner.spawnEnemy(t, at.clone().add(new THREE.Vector3(rand(-5, 5), 0, rand(-5, 5))), Math.max(1, pl.level + 1));
      bus.emit('toast', { text: `⚠ Event: A pack of ${ENEMY_TYPES[t]?.name || t}s ambushes you!` });
    } else if (kind === 'merchant') {
      const n = new NPC(g.world, at, 'merchant', { shop: 'village' }); g.world.add(n);
      this.events.push({ t: 90, end: () => { n.removeMe = true; } });
      bus.emit('toast', { text: '🛒 Event: A wandering merchant has set up camp nearby (90 s).' });
    } else if (kind === 'meteor') this.meteor(at);
    else if (kind === 'shrine') {
      // a grounded stone wayside shrine with a small crystal resting in its niche (no floating gems)
      const m = MeshKit.root(), { part, UNIT, bake } = MeshKit;
      part(m, UNIT.box, 0xa8a098, 0, 0.3, 0, 2.2, 0.6, 1.6); part(m, UNIT.box, 0xb8b0a4, 0, 1.4, -0.3, 1.6, 1.8, 0.7);
      for (const sx of [-0.75, 0.75]) part(m, UNIT.box, 0x9a9288, sx, 1.4, 0.15, 0.25, 1.8, 0.25);
      part(m, UNIT.box, 0x8a3a3a, 0, 2.45, -0.1, 2.2, 0.25, 1.4); part(m, UNIT.box, 0x8a3a3a, 0, 2.7, -0.1, 1.6, 0.25, 1.0);
      part(m, UNIT.oct, 0x80ffd0, 0, 1.45, 0.05, 0.22, 0.34, 0.22, { glow: true });
      for (const sx of [-0.4, 0.4]) part(m, UNIT.cyl, 0xf0e8d0, sx, 0.75, 0.55, 0.06, 0.3, 0.06);
      bake(m, false); MeshKit.texturize(m);
      m.position.copy(at); m.rotation.y = Math.atan2(pl.pos.x - at.x, pl.pos.z - at.z); g.renderer.scene.add(m);
      const it = { pos: at, r: 4, label: 'Pray at the Wayside Shrine', kind: 'event', cond: () => m.parent, action: () => { pl.hp = pl.maxHp; pl.mp = pl.maxMp; this.buff = 60; g.fx.pillar(pl.pos, 0x80ffd0, 2, 30, 1); bus.emit('toast', { text: '✨ Blessing of the Wayside Shrine: fully restored, +20% damage for 60 s!', cls: 'levelup' }); m.removeFromParent(); } };
      g.world.interactables.push(it);
      this.events.push({ t: 120, end: () => m.removeFromParent() });
      bus.emit('toast', { text: '⛩ Event: A Wayside Shrine has appeared nearby.' });
    } else if (kind === 'redgate') this.realms.spawnRedGate(at);
    else {
      const gold = Math.round((40 + pl.level * 25) * this.threat.rew);
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 1), new THREE.MeshToonMaterial({ color: 0xc89030 }));
      m.position.copy(at).setY(at.y + 0.5); g.renderer.scene.add(m);
      g.world.interactables.push({ pos: at, r: 3.5, label: 'Open the Lost Treasure Chest', kind: 'event', cond: () => m.parent, action: () => { pl.addGold(gold); bus.emit('toast', { text: `💰 Lost treasure: +${gold} gold!` }); m.removeFromParent(); } });
      this.events.push({ t: 120, end: () => m.removeFromParent() });
      bus.emit('toast', { text: '💎 Event: Someone dropped a treasure chest nearby…' });
    }
  }
  meteor(at) {
    const g = this.game, pl = g.player;
    if (!at) { const a = rand(0, 6.28); at = pl.pos.clone().add(new THREE.Vector3(Math.cos(a) * rand(18, 45), 0, Math.sin(a) * rand(18, 45))); at.y = g.world.getHeight(at.x, at.z); }
    g.fx.pillar(at, 0xffb060, 2.5, 60, 0.9); g.fx.ring(at, 0xff8030, 9, 0.7); g.rig.addShake(0.25);
    g.particles.burst({ pos: at.clone().setY(at.y + 1), count: 50, color: 0xffd080, color2: 0xff5020, speed: 14, up: 8, life: 1.2, size: 0.7 });
    g.audio?.play('explosion');
    this.crater(at, 4);
    const gold = Math.round((25 + pl.level * 12) * this.threat.rew);
    g.world.interactables.push({ pos: at.clone(), r: 4, label: 'Collect Star Fragment', kind: 'event', cond: () => !this._took?.has(at), action: () => { (this._took ||= new Set()).add(at); pl.addGold(gold); pl.addXp(xpUnit(pl.level) * 2, 'explore'); bus.emit('toast', { text: `🌠 Star Fragment: +${gold} gold!` }); } });
    bus.emit('toast', { text: '☄ Event: A falling star crashed nearby!' });
  }
  crater(pos, r) {
    if (this.game.dungeon.active || this.realms.inRealm()) return;
    const c = { x: +pos.x.toFixed(1), z: +pos.z.toFixed(1), r };
    this.d.craters.push(c);
    while (this.d.craters.length > 40) { this.d.craters.shift(); this.craterGroup.children[0]?.removeFromParent(); }
    this.buildCrater(c);
  }
  buildCrater(c) {
    if (!Expansion.craterMat) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 4, 64, 64, 63);
      gr.addColorStop(0, 'rgba(20,10,6,.85)'); gr.addColorStop(0.55, 'rgba(50,30,20,.7)'); gr.addColorStop(0.8, 'rgba(90,60,40,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, d = 30 + Math.random() * 30; x.strokeStyle = 'rgba(20,10,5,.5)'; x.lineWidth = 2; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); x.stroke(); }
      Expansion.craterMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(c.r * 2.4, c.r * 2.4).rotateX(-Math.PI / 2), Expansion.craterMat);
    m.position.set(c.x, this.game.terrain.getHeight(c.x, c.z) + 0.08, c.z); m.renderOrder = 1;
    this.craterGroup.add(m);
  }
}
const _c = new THREE.Color();
