import * as THREE from 'three';
import { CLASSES } from './CharacterData.js';
import { SKILL_MAP } from '../skills/SkillDatabase.js';
import { ELEMENTS } from '../skills/Elements.js';
import { Window } from '../ui/Window.js';
import { bus } from '../core/EventBus.js';

// ================================================================================================
// Expansion 2 · Adventurer classes: 8 core classes (+2 legacy), 3-stage Job Awakening,
// Dual-Class Fusion, Mana Core ranks and Magic Circle tiers (1–10 + Forbidden).
// ================================================================================================
Object.assign(CLASSES.swordsman, { name: 'Swordsman', desc: 'Balanced blade-and-spell fighter. Fire & Wind sword arts.' });
Object.assign(CLASSES.paladin, { name: 'Guardian Tank', desc: 'Armoured bulwark. Holy & Earth barriers, taunting smites, huge HP.' });
Object.assign(CLASSES.necromancer, { name: 'Summoner / Necromancer', desc: 'Commands souls and spirits. Soul, Void & Nature summons and drains.' });
Object.assign(CLASSES, {
  archer: {
    name: 'Archer / Magic Gunner', weapon: 'bow', desc: 'Ranged marksman: every attack looses a mana arrow. Wind, Lightning & Plasma volleys.',
    stats: { hp: 95, mp: 100, atk: 14, spd: 1.06 }, element: 'wind',
    skills: ['wind:barrage:piercing', 'lightning:beam:piercing', 'wind:arc:homing', 'plasma:barrage:multicast', 'fire:chain:split', 'spatial:meteor:homing'],
    ultimate: 'u_starlight_cascade',
  },
  cleric: {
    name: 'Healer / Cleric', weapon: 'staff', desc: 'Holy support. Life-stealing barriers, healing domains and radiant judgement.',
    stats: { hp: 110, mp: 145, atk: 10, spd: 0.98 }, element: 'holy',
    skills: ['holy:barrier:lifesteal', 'nature:domain:lifesteal', 'holy:nova:timeslow', 'holy:beam:homing', 'time:orbit:lifesteal', 'holy:summon:multicast'],
    ultimate: 'u_seraph_wings',
  },
  artificer: {
    name: 'Artificer / Alchemist', weapon: 'hammer', desc: 'Magitech inventor. Plasma turrets, alchemical bombs and gravity engines.',
    stats: { hp: 125, mp: 110, atk: 13, spd: 0.97 }, element: 'plasma',
    skills: ['plasma:summon:multicast', 'earth:barrier:shatter', 'fire:barrage:split', 'plasma:beam:colossal', 'chaos:nova:shatter', 'gravity:orbit:homing'],
    ultimate: 'u_omega_cannon',
  },
});
export const CORE_CLASSES = ['swordsman', 'paladin', 'mage', 'assassin', 'archer', 'cleric', 'necromancer', 'artificer'];
// 3-stage Job Awakening: [base, Lv 30, Lv 70] + extra skills + awakened ultimate
export const EVOLUTION = {
  swordsman: { names: ['Swordsman', 'Sword Saint', 'Asura Sovereign'], skills: ['wind:arc:colossal', 'fire:blink:shatter'], ult: 'u_ascended_slash' },
  paladin: { names: ['Guardian', 'Aegis Paladin', 'Bastion Titan'], skills: ['earth:barrier:colossal', 'holy:domain:shatter'], ult: 'u_aegis' },
  mage: { names: ['Mage', 'Archmage', 'Arcane Sovereign'], skills: ['void:singularity:colossal', 'fire:meteor:multicast'], ult: 'u_meteor_swarm' },
  assassin: { names: ['Assassin', 'Shadow Blade', 'Phantom Lord'], skills: ['shadow:blink:shatter', 'blood:chain:lifesteal'], ult: 'u_phantom_parade' },
  archer: { names: ['Archer', 'Magic Gunner', 'Starfall Marksman'], skills: ['lightning:barrage:colossal', 'plasma:beam:homing'], ult: 'u_omega_cannon' },
  cleric: { names: ['Cleric', 'High Priest', 'Saint of Dawn'], skills: ['holy:domain:colossal', 'nature:barrier:lifesteal'], ult: 'u_phoenix_rebirth' },
  necromancer: { names: ['Summoner', 'Necromancer', 'Lich Emperor'], skills: ['soul:summon:colossal', 'void:domain:lifesteal'], ult: 'u_soul_harvest' },
  artificer: { names: ['Artificer', 'Magitech Engineer', 'Grand Alchemist'], skills: ['plasma:summon:colossal', 'gravity:meteor:shatter'], ult: 'u_spirit_bomb' },
  ronin: { names: ['Ronin', 'Blade Master', 'Kensei of Storms'], skills: ['lightning:arc:colossal', 'time:blink:shatter'], ult: 'u_chrono_blades' },
  dragoon: { names: ['Dragoon', 'Dragon Knight', 'Sky Tyrant'], skills: ['plasma:meteor:colossal', 'fire:blink:colossal'], ult: 'u_chaos_dragon' },
};
const AWAKEN_LV = [0, 30, 70];
const FUSIONS = {
  'mage+swordsman': 'Spellsword', 'necromancer+paladin': 'Death Knight', 'archer+mage': 'Arcane Sniper', 'assassin+necromancer': 'Soul Stalker',
  'cleric+paladin': 'Holy Templar', 'artificer+archer': 'Gunsmith', 'artificer+mage': 'Runesmith', 'assassin+swordsman': 'Blade Dancer',
  'cleric+necromancer': 'Twilight Oracle', 'archer+assassin': 'Night Hunter', 'paladin+swordsman': 'Royal Knight', 'artificer+paladin': 'Iron Juggernaut',
  'cleric+mage': 'Astral Sage', 'archer+cleric': 'Lightbringer', 'necromancer+swordsman': 'Grave Knight', 'artificer+necromancer': 'Golem Lord',
  'assassin+mage': 'Hex Blade', 'archer+swordsman': 'Ranger Lord', 'artificer+cleric': 'Alchemist Saint', 'assassin+paladin': 'Inquisitor',
  'mage+necromancer': 'Void Warlock', 'archer+paladin': 'Siege Warden', 'artificer+assassin': 'Trap Master', 'assassin+cleric': 'Shrine Shadow',
  'archer+necromancer': 'Spirit Archer', 'artificer+swordsman': 'Magitech Knight', 'mage+paladin': 'Battle Magus', 'cleric+swordsman': 'Crusader',
};
export const fusionName = (a, b) => FUSIONS[[a, b].sort().join('+')] || `${CLASSES[a]?.name.split(' ')[0]}-${CLASSES[b]?.name.split(' ')[0]}`;
const FUSION_LV = 50;
// Mana Core ranks: level gate + resonance (mana spent casting)
export const CORES = [
  { name: 'Copper Core', lv: 1, res: 0, color: 0xc87840 }, { name: 'Iron Core', lv: 10, res: 1500, color: 0x9aa0a8 },
  { name: 'Silver Core', lv: 25, res: 6000, color: 0xe8ecf4 }, { name: 'Gold Core', lv: 45, res: 20000, color: 0xffd040 },
  { name: 'Mythril Core', lv: 70, res: 55000, color: 0x60e8ff }, { name: 'Astral Dragon Core', lv: 100, res: 140000, color: 0xd8b0ff },
];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export class ClassSystem {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    const s = game.state; s.progress.cls = s.progress.cls || { core: 0, res: 0, fusion: null, stage: 0 };
    this.d = s.progress.cls;
    const pl = game.player;
    // racial + class visuals on the player rig
    const R = exp.races, dec = R.decorate.bind(R);
    R.decorate = (a) => { dec(a); this.decorate(a); };
    // resonance from mana spent, circle VFX and spell power
    const castSkill = pl.castSkill.bind(pl);
    pl.castSkill = (skill, isUlt) => { const mp = pl.mp, ok = castSkill(skill, isUlt); if (ok) { this.d.res += Math.max(0, mp - pl.mp) + (isUlt ? 200 : 0); this.circle(isUlt); } return ok; };
    const C = game.caster, cast = C.cast.bind(C);
    C.cast = (skill, caster, o = {}) => cast(skill, caster, caster === pl ? { ...o, power: (o.power ?? 1) * this.spellPower() } : o);
    // archers loose a mana arrow with every attack
    const resolve = pl.resolveAttack.bind(pl);
    pl.resolveAttack = (...a) => { const r = resolve(...a); if (this.isArcher()) this.arrow(); return r; };
    this.ui = new ClassUI(game, this);
    game.ui.windows.push(this.ui);
    this.lastStage = this.stage();
    this.syncSkills();
  }
  get cls() { return this.game.player.profile.classId; }
  stage() { const L = this.game.player.level; return this.game.state.creative ? 2 : AWAKEN_LV.filter((l) => L >= l).length - 1; }
  title() { const E = EVOLUTION[this.cls]; const base = E ? E.names[this.stage()] : CLASSES[this.cls]?.name; return this.d.fusion ? `${base} · ${fusionName(this.cls, this.d.fusion)}` : base; }
  core() { return CORES[this.d.core]; }
  circleTier() { const L = this.game.player.level; return Math.min(10, 1 + Math.floor(L / 10) + this.d.core); }
  forbidden() { return this.d.core >= 5 && (this.game.player.level >= 100 || this.game.state.creative); }
  spellPower() { return 1 + this.circleTier() * 0.03 + this.d.core * 0.04 + (this.forbidden() ? 0.35 : 0) + this.stage() * 0.05; }
  isArcher() { return this.cls === 'archer' || this.d.fusion === 'archer'; }
  canBreak() { const n = CORES[this.d.core + 1]; return n && (this.game.player.level >= n.lv || this.game.state.creative) && (this.d.res >= n.res || this.game.state.creative); }
  breakthrough() {
    if (!this.canBreak()) return;
    const g = this.game, pl = g.player;
    this.d.core++;
    const C = this.core();
    g.fx.pillar(pl.pos, C.color, 3, 60, 1.6); g.fx.ring(pl.pos, C.color, 12, 1); g.rig.addShake(0.3); g.audio?.play('levelup');
    g.expansion?.banner(`💠 ${C.name.toUpperCase()} FORGED`, `MAGIC CIRCLE TIER ${ROMAN[this.circleTier() - 1]}${this.forbidden() ? ' · FORBIDDEN ARTS AWAKENED' : ''}`, '#' + C.color.toString(16).padStart(6, '0'));
    pl.rebuild(); pl.recalc(false); g.state.save();
  }
  fuse(sec) {
    if (this.d.fusion || sec === this.cls || !CLASSES[sec]) return;
    const g = this.game, pl = g.player;
    if (pl.level < FUSION_LV && !g.state.creative) { bus.emit('toast', { text: `🔒 Dual-Class Fusion unlocks at Lv ${FUSION_LV}.` }); return; }
    this.d.fusion = sec;
    for (const id of CLASSES[sec].skills) pl.learn(id, true);
    g.fx.pillar(pl.pos, 0xff70ff, 3, 60, 1.6); g.audio?.play('levelup');
    g.expansion?.banner(`⚔ DUAL-CLASS FUSION: ${fusionName(this.cls, sec).toUpperCase()}`, `${CLASSES[this.cls].name} + ${CLASSES[sec].name}`, '#ff90ff');
    pl.rebuild(); pl.recalc(false); g.state.save();
  }
  // awakened skills/ultimate become available as you evolve
  syncSkills() {
    const pl = this.game.player, E = EVOLUTION[this.cls]; if (!E) return;
    const st = this.stage();
    if (st >= 1) for (const id of E.skills) pl.learn(id, true);
    if (st >= 2 && E.ult && SKILL_MAP.get(E.ult)) { pl.learn(E.ult, true); }
  }
  applyStats(pl) {
    const st = this.stage();
    pl.maxHp = Math.round(pl.maxHp * (1 + st * 0.12)); pl.atk *= 1 + st * 0.12 + (this.d.fusion ? 0.08 : 0);
    pl.maxMp = Math.round(pl.maxMp * (1 + this.d.core * 0.15 + (this.d.fusion ? 0.08 : 0)));
    pl.passive.cdr = Math.min(0.6, (pl.passive.cdr || 0) + this.d.core * 0.03 + this.circleTier() * 0.01);   // cast speed
    if (this.cls === 'paladin') { pl.maxHp = Math.round(pl.maxHp * 1.15); pl.def += 8; }
  }
  decorate(a) {
    const st = this.stage();
    a.weaponScale = (a.weaponScale || 1) * (1 + st * 0.15);
    if (st >= 2) a.trimColor = '#ffd36a';
    if (this.d.core >= 3 && !a.aura) a.aura = ELEMENTS[CLASSES[this.cls]?.element] ? CLASSES[this.cls].element : 'holy';
  }
  update() {
    const st = this.stage();
    if (st !== this.lastStage) {
      this.lastStage = st; this.syncSkills();
      const pl = this.game.player; pl.rebuild(); pl.recalc(false);
      const E = EVOLUTION[this.cls];
      if (E) this.game.expansion?.banner(`✦ JOB AWAKENING: ${E.names[st].toUpperCase()}`, st === 2 ? `AWAKENED ULTIMATE: ${SKILL_MAP.get(E.ult)?.name || ''}` : 'NEW CLASS ARTS LEARNED (GRIMOIRE)', '#ffd36a');
      this.game.fx.pillar(pl.pos, 0xffd36a, 3, 60, 1.6);
    }
  }
  // ---------------------------------------------------------------------------------------------
  // Magic circle that blooms under the caster: ring count = circle tier, colour = mana core
  static circleTex(tier, forbidden) {
    ClassSystem._ct = ClassSystem._ct || {};
    const k = tier + (forbidden ? 'f' : '');
    if (ClassSystem._ct[k]) return ClassSystem._ct[k];
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.translate(128, 128);
    x.strokeStyle = '#fff'; x.fillStyle = '#fff';
    const rings = Math.min(10, tier);
    for (let i = 0; i < rings; i++) { x.globalAlpha = 0.9 - i * 0.05; x.lineWidth = i === 0 ? 4 : 1.5; x.beginPath(); x.arc(0, 0, 122 - i * 10, 0, 7); x.stroke(); }
    const n = 3 + Math.min(5, Math.floor(tier / 2));
    x.globalAlpha = 0.9; x.lineWidth = 2; x.beginPath();
    for (let i = 0; i <= n * 2; i++) { const a = i * Math.PI * 2 / n * Math.floor(n / 2 + 0.5); x.lineTo(Math.cos(a) * 100, Math.sin(a) * 100); } x.stroke();
    x.font = 'bold 13px serif'; x.textAlign = 'center';
    for (let i = 0; i < 24; i++) { x.save(); x.rotate(i / 24 * Math.PI * 2); x.fillText('ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ'[i % 12], 0, -108); x.restore(); }
    if (forbidden) { x.strokeStyle = '#ff2050'; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 124, 0, 7); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return (ClassSystem._ct[k] = t);
  }
  circle(isUlt) {
    const g = this.game, pl = g.player, tier = this.circleTier(), fb = this.forbidden() && isUlt;
    const mat = new THREE.MeshBasicMaterial({ map: ClassSystem.circleTex(tier, fb), color: fb ? 0xff4060 : this.core().color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 });
    const s = (isUlt ? 3.4 : 2) + tier * 0.22;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s * 2, s * 2).rotateX(-Math.PI / 2), mat);
    m.position.copy(pl.pos).setY(pl.pos.y + 0.12);
    g.fx.spawn(m, isUlt ? 1.4 : 0.8, (k) => { m.rotation.y += 0.05; mat.opacity = Math.min(1, (1 - k) * 2); m.scale.setScalar(0.6 + Math.min(1, k * 4) * 0.4); }, { keepGeo: false });
  }
  arrow() {
    const g = this.game, pl = g.player, W = g.world;
    const dir = new THREE.Vector3(Math.sin(pl.facing), 0, Math.cos(pl.facing));
    const t = pl.lockTarget?.alive ? pl.lockTarget : W.nearestHostile(pl.pos, 'player', 32, dir, 0.55);
    const from = pl.pos.clone().setY(pl.pos.y + 1.3), to = t ? t.pos.clone().setY(t.pos.y + t.height * 0.5) : from.clone().addScaledVector(dir, 30);
    const col = this.d.fusion ? 0xff90ff : 0x9ae8ff;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 5).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    m.position.copy(from); m.lookAt(to);
    const len = from.distanceTo(to);
    g.fx.spawn(m, Math.max(0.12, len / 70), (k) => { m.position.lerpVectors(from, to, k); }, { keepGeo: false });
    if (t) setTimeout(() => { if (t.alive) { W.damage(t, pl.atk * 0.9, { source: pl, element: CLASSES.archer.element, arrow: this.cls === 'archer' }); g.particles.burst({ pos: to, count: 6, color: col, color2: 0xffffff, speed: 4, life: 0.3, size: 0.4 }); } }, Math.max(60, len / 70 * 1000));
  }
}

// ------------------------------------------------------------------------------------------------
// Class & Mana Core panel
export class ClassUI extends Window {
  constructor(game, sys) { super(game, '⚔ Class & Mana Core', [['class', '⚔ Class'], ['awaken', '✦ Job Awakening'], ['fusion', '🜂 Dual-Class Fusion'], ['core', '💠 Mana Core']]); this.sys = sys; }
  renderBody(B) {
    const g = this.game, S = this.sys, pl = g.player, cls = S.cls, C = CLASSES[cls], E = EVOLUTION[cls], st = S.stage(), core = S.core();
    this.extra.innerHTML = `<b style="color:#ffd36a">${S.title()}</b> <span class="muted">· ${core.name} · Circle ${S.forbidden() ? 'FORBIDDEN' : ROMAN[S.circleTier() - 1]}</span>`;
    const skillChips = (ids) => ids.map((id) => `<span class="chip">${SKILL_MAP.get(id)?.name || id}</span>`).join(' ');
    if (this.tab === 'class') {
      B.innerHTML = `<div class="cards">${CORE_CLASSES.map((k) => { const K = CLASSES[k]; return `<div class="card ${k === cls ? '' : 'dim'}"><div class="t">${k === cls ? '★ ' : ''}${K.name}</div><div class="s">${K.desc}</div><div class="s">Weapon: ${K.weapon} · Element: ${ELEMENTS[K.element].name}</div><div class="s">Path: ${EVOLUTION[k].names.join(' → ')}</div></div>`; }).join('')}</div>
        <div class="muted" style="font-size:12px;margin-top:6px">Change your class at any time from 🎭 Character (C). Ronin and Dragoon remain available as legacy classes.</div>`;
    } else if (this.tab === 'awaken') {
      B.innerHTML = `<div class="cards">${E.names.map((n, i) => `<div class="card ${i <= st ? '' : 'dim'}"><div class="t">${i <= st ? '✔' : '🔒'} Stage ${i + 1}: ${n}</div><div class="s">${i === 0 ? 'Starting job.' : `Unlocks at Lv ${AWAKEN_LV[i]} · +${i * 12}% HP & ATK`}</div>
        <div class="s">${i === 0 ? skillChips(C.skills.slice(0, 3)) : i === 1 ? 'New arts: ' + skillChips(E.skills) : 'Awakened Ultimate: ' + skillChips([E.ult])}</div></div>`).join('')}</div>`;
    } else if (this.tab === 'fusion') {
      const opts = CORE_CLASSES.filter((k) => k !== cls);
      B.innerHTML = S.d.fusion ? `<div class="card"><div class="t">🜂 ${fusionName(cls, S.d.fusion)}</div><div class="s">${C.name} + ${CLASSES[S.d.fusion].name}. Secondary arts learned: ${skillChips(CLASSES[S.d.fusion].skills)}</div><div class="s">+8% ATK and MP${S.d.fusion === 'archer' ? ', mana arrows on every attack' : ''}.</div></div>`
        : `<div class="muted" style="margin-bottom:6px">Fuse a second class at Lv ${FUSION_LV} (you are Lv ${pl.level}). The fusion is permanent for this hero.</div><div class="cards">${opts.map((k) => `<div class="card"><div class="t">${fusionName(cls, k)}</div><div class="s">${C.name} + ${CLASSES[k].name}</div><button class="btn small primary" data-fuse="${k}" ${pl.level >= FUSION_LV || g.state.creative ? '' : 'disabled'}>Fuse</button></div>`).join('')}</div>`;
      this.on('[data-fuse]', 'click', (n) => { S.fuse(n.dataset.fuse); this.render(); });
    } else {
      const next = CORES[S.d.core + 1];
      B.innerHTML = `<div class="two"><div class="card" style="text-align:center"><div style="font-size:46px;color:#${core.color.toString(16).padStart(6, '0')};text-shadow:0 0 22px currentColor">◆</div><div class="t">${core.name}</div>
        <div class="s">Magic Circle: <b>${S.forbidden() ? 'FORBIDDEN TIER' : 'Tier ' + ROMAN[S.circleTier() - 1]}</b> · Spell power ×${S.spellPower().toFixed(2)} · Cast speed +${Math.round((S.d.core * 0.03 + S.circleTier() * 0.01) * 100)}%</div>
        <div class="s">Resonance: ${Math.floor(S.d.res)}${next ? ` / ${next.res}` : ''} (gained by spending mana)</div>
        ${next ? `<button class="btn gold" data-break ${S.canBreak() ? '' : 'disabled'}>💠 Breakthrough → ${next.name} (Lv ${next.lv})</button>` : '<div class="s">The pinnacle: an Astral Dragon Core.</div>'}</div>
        <div class="card"><div class="t">Core ranks</div>${CORES.map((c, i) => `<div class="row" style="justify-content:space-between;${i === S.d.core ? 'color:#ffd36a;font-weight:800' : i < S.d.core ? '' : 'opacity:.55'}"><span><span style="color:#${c.color.toString(16).padStart(6, '0')}">◆</span> ${c.name}</span><span>Lv ${c.lv} · ${c.res} res</span></div>`).join('')}
        <div class="s" style="margin-top:6px">Each core: +15% max MP, +3% cast speed, stronger ultimates and a brighter magic circle. Astral Dragon Core at Lv 100 unlocks the Forbidden Tier.</div></div></div>`;
      this.on('[data-break]', 'click', () => { S.breakthrough(); this.render(); });
    }
  }
}
