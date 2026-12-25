import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { NPC } from '../world/Allies.js';
import { Window } from '../ui/Window.js';
import { MeshKit } from '../character/CharacterBuilder.js';
import { findSpot } from '../world/Townscape.js';
import { HEROINES } from './HeroineData.js';

// ================================================================================================
// Expansion Update 4.5 — the optional Royal Grand Academy arc.
//   A royal herald in Aurelia's Royal District offers a choice: ENROLL (honestly, or hiding your true
//   power as the Shadow Eminence) or REJECT and roam free. Enrolled heroes get rank duels, the
//   Inter-Kingdom Academy Tournament, noble intrigue scenes and the Forbidden Sub-Vault mystery, with
//   heroines in academy roles (familiarity grows twice as fast on campus). Rejected heroes see the
//   academy's story move on without them, until a Red Gate / Demon siege lets them rescue or invade it.
// Four endings join the Tree of Fates and composite epilogue: Grand Headmaster, Shadow Eminence,
// Unbound Rogue Wanderer and Fallen Academy Tragedy.
// State lives in fate.flags.acad so Chrono Regression anchors rewind it with everything else.
// ================================================================================================
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ROLES = {
  seraphina: 'Student Council President', iris: 'Commoner Scholarship Student', elara: 'Exchange Royal from Sylvanor', freya: 'Exchange Royal from Valkorath',
  lilith: 'Mysterious Transfer Student (a demon in disguise)', morgana: 'Visiting Supervisor — Arcane Faculty', valeria: 'Visiting Supervisor — Church Discipline Board',
};
const ACAD_H = Object.keys(ROLES);
export const ACAD_ENDINGS = {
  headmaster: { name: 'Grand Headmaster of the Academy', icon: '🎓', hint: 'Save the world, refuse every throne, lead the Academy' },
  shadow: { name: 'Shadow Eminence', icon: '🌑', hint: 'Enroll hiding your power · 3 Shadow Guild ops · never exposed' },
  unbound: { name: 'Unbound Rogue Wanderer', icon: '🧭', hint: 'Reject the Academy and every throne · Lv 30+' },
  tragedy: { name: 'Fallen Academy Tragedy', icon: '🥀', hint: 'Let the Academy fall, or invade it with the Demon army' },
};
const fresh = () => ({ choice: null, fake: false, rank: 120, duels: 0, tourney: 0, champion: false, ev: 0, evT: -999, clues: 0, vault: 0, ops: 0, sus: 0, exposed: false, bg: 0, news: 0, siege: null, siegeT: 0, declared: null, wave: null });
const EVENTS = [
  { title: 'Orientation Day', who: ['seraphina', 'iris'], text: 'Student Council President Seraphina delivers a flawless speech. Afterwards, Iris trips over her scholarship papers in front of three sneering nobles.',
    choices: [{ label: 'Help Iris gather her papers', eff: { iris: 6, seraphina: 2 }, sus: 0 }, { label: 'Applaud the President\'s speech loudly', eff: { seraphina: 6 }, sus: 0 }] },
  { title: 'The Scholarship Girl', who: ['iris', 'seraphina'], text: 'Heirs of House Vane corner Iris behind the library: "Commoners don\'t belong at the Royal Academy."', house: 'vane',
    choices: [{ label: 'Defend her publicly — draw your blade', eff: { iris: 9, seraphina: 3 }, sus: 15, rep: -10 }, { label: 'Smile, walk away… and ruin the bullies at night', eff: { iris: 5 }, sus: 0, rep: -5, op: true }] },
  { title: 'Exchange Royals', who: ['elara', 'freya'], text: 'Princess Elara of Sylvanor and Princess Freya of Valkorath arrive on exchange — and immediately challenge each other to a sparring match in the courtyard.',
    choices: [{ label: 'Referee the match fairly', eff: { elara: 5, freya: 5 }, sus: 0 }, { label: 'Join in — two against one', eff: { freya: 8, elara: 4 }, sus: 10 }] },
  { title: 'The Mysterious Transfer Student', who: ['lilith', 'valeria'], text: 'A transfer student with suspiciously tall "hair ornaments" sits beside you. Supervisor Valeria narrows her eyes at the girl calling herself "Lily".',
    choices: [{ label: 'Keep Lilith\'s secret', eff: { lilith: 9, valeria: -2 }, sus: 0 }, { label: 'Tell Valeria the truth', eff: { valeria: 7, lilith: -6 }, sus: 0 }] },
  { title: 'The Supervisors\' Inspection', who: ['morgana', 'valeria'], text: 'Supervisors Morgana and Valeria inspect the sealed east wing. Morgana pockets a page of runes no student should have seen. A clue to the Forbidden Sub-Vault?', clue: true,
    choices: [{ label: 'Help Morgana decode the runes', eff: { morgana: 8 }, sus: 5 }, { label: 'Stand guard with Valeria', eff: { valeria: 7 }, sus: 0 }] },
  { title: 'The Midnight Ball', who: ['seraphina', 'iris', 'elara', 'freya', 'lilith', 'morgana', 'valeria'], text: 'Lanterns, violins and seven heroines in ball gowns. Every one of them is pretending not to look at you.', fam: 12, house: 'lumina',
    choices: [{ label: 'Dance with everyone in turn', eff: { seraphina: 3, iris: 3, elara: 3, freya: 3, lilith: 3, morgana: 3, valeria: 3 }, sus: 5, rep: 6 }, { label: 'Slip out to the balcony alone', eff: { iris: 2, lilith: 2 }, sus: -10 }] },
];
const DUELISTS = [['royal_knight', 'Knight-Heir Aldous'], ['elf_ranger', 'Archer Prodigy Sylvie'], ['darkmage', 'Hexer Cassius'], ['royal_knight', 'Lady Rowena of House Draven'], ['orc', 'Brawler Gunnar']];
const CHAMPS = [
  { type: 'elf_ranger', name: 'Faelith Dawnbough', title: 'Sylvanor Spirit Academy Champion', el: 'nature', skills: ['nature:barrage:homing', 'wind:arc:piercing'] },
  { type: 'orc', name: 'Brakkus Ironjaw', title: 'Valkorath War College Champion', el: 'fire', skills: ['fire:arc:colossal', 'earth:nova:colossal'] },
  { type: 'demon_soldier', name: 'Zerath Nightbrand', title: 'Netheris Dark Academy Champion', el: 'shadow', skills: ['shadow:blink:multicast', 'chaos:meteor:multicast'] },
];

export class Academy {
  constructor(game, exp) {
    this.game = game; this.exp = exp; this.F = exp.fates;
    this.ents = new Set(); this.t = 0; this.herald = null; this.npcs = new Map();
    this.placeCampus();
    this.ui = new AcademyUI(game, this); game.ui.windows.push(this.ui);
    this.hook();
    this.applyRoles();
  }
  get A() { const f = this.F.d.flags; if (!f.acad || !f.acad.v) f.acad = Object.assign(fresh(), f.acad || {}, { v: 1 }); return f.acad; }   // one live object (fills defaults once)
  get enrolled() { return this.A.choice === 'enrolled'; }
  get creative() { return !!this.game.state.creative; }
  near(r = 110) { const p = this.game.player.pos; return Math.hypot(p.x - this.campus.x, p.z - this.campus.z) < r; }

  // ---------------------------------------------------------------------------------------------
  placeCampus() {
    const g = this.game;
    let s = null; try { s = findSpot(g, -60, -175, 0, 90, 34, 30, 9001); } catch { s = null; }
    const x = s?.x ?? -60, z = s?.z ?? -190, y = g.world.getHeight(x, z);
    this.campus = V3(x, y, z);
    const yaw = Math.atan2(-x, -z);                     // the gate faces Aurelia's centre
    const { part, UNIT, bake } = MeshKit, m = MeshKit.root();
    part(m, UNIT.box, 0xb8b0a4, 0, 0.15, 0, 34, 0.3, 30);                         // courtyard
    part(m, UNIT.box, 0xeae4d8, 0, 5, -9, 26, 10, 9); part(m, UNIT.tri, 0x2a4ab0, 0, 11.6, -9, 27, 3.4, 10);     // grand hall + roof
    for (let i = -2; i <= 2; i++) part(m, UNIT.box, 0x9ae8ff, i * 5, 5.5, -4.45, 2, 4.2, 0.2, { glow: true });   // tall windows
    part(m, UNIT.box, 0x6a4a2a, 0, 2.2, -4.4, 3, 4.4, 0.3);
    for (const sx of [-15, 15]) { part(m, UNIT.cyl, 0xe0dace, sx, 8, -9, 3, 16, 3); part(m, UNIT.cone || UNIT.tri, 0x2a4ab0, sx, 18, -9, 3.6, 5, 3.6); }
    part(m, UNIT.cyl, 0xd8d0c0, 0, 0.45, 6, 7, 0.3, 7); part(m, UNIT.cyl, 0xffd36a, 0, 0.62, 6, 6.2, 0.06, 6.2, { glow: true });   // duel ring
    for (const sx of [-4, 4]) part(m, UNIT.box, 0xe0dace, sx, 3, 14.5, 1.4, 6, 1.4); part(m, UNIT.box, 0x2a4ab0, 0, 6.4, 14.5, 9.4, 1.2, 1.4);    // gate arch
    part(m, UNIT.box, 0x3a3048, -12, 0.6, 8, 3, 1.2, 3); part(m, UNIT.box, 0x8a20ff, -12, 1.25, 8, 1.4, 0.1, 1.4, { glow: true });               // vault hatch
    bake(m, false); MeshKit.texturize(m);
    m.position.copy(this.campus); m.rotation.y = yaw; g.renderer.scene.add(m);
    this.mesh = m;
    const at = (lx, lz) => { const c = Math.cos(yaw), s2 = Math.sin(yaw), wx = x + lx * c + lz * s2, wz = z - lx * s2 + lz * c; return V3(wx, g.world.getHeight(wx, wz), wz); };
    this.pts = { gate: at(0, 16), ring: at(0, 6), vault: at(-12, 8), hall: at(0, -3) };
    const I = g.world.interactables;
    I.push({ pos: this.pts.gate, r: 4, label: '🏫 Royal Grand Academy — Gate', kind: 'academy', action: () => this.gateDialog() });
    I.push({ pos: this.pts.ring, r: 4, label: '⚔ Academy Duel Ring', kind: 'academy', cond: () => this.enrolled, action: () => this.game.ui.openWin(this.ui, 'duels') });
    I.push({ pos: this.pts.vault, r: 3, label: '🗝 Sealed hatch — Forbidden Sub-Vault', kind: 'academy', cond: () => this.enrolled, action: () => this.game.ui.openWin(this.ui, 'vault') });
    // Royal herald with the invitation, at the edge of Aurelia's Royal District
    let h = null; try { h = findSpot(g, -22, -46, 0, 14, 2, 2, 9002); } catch { h = null; }
    this.heraldPos = V3(h?.x ?? -22, 0, h?.z ?? -46); this.heraldPos.y = g.world.getHeight(this.heraldPos.x, this.heraldPos.z);
  }
  roleSpot(k) {
    const i = ACAD_H.indexOf(k), a = i / ACAD_H.length * Math.PI * 2;
    const x = this.campus.x + Math.cos(a) * 11, z = this.campus.z + Math.sin(a) * 11;
    return V3(x, this.game.world.getHeight(x, z), z);
  }
  applyRoles() {
    const F = this.F;
    for (const k of ACAD_H) {
      const H = HEROINES[k]; H._place = H._place || H.place;
      if (this.enrolled) { H.place = `Royal Grand Academy · ${ROLES[k]}`; F.spots.set(k, this.roleSpot(k)); }
      else { H.place = H._place; F.spots.delete(k); }
      const n = F.npcs.get(k); if (n) { n.removeMe = true; F.npcs.delete(k); }
    }
  }

  // ---------------------------------------------------------------------------------------------
  hook() {
    const g = this.game, F = this.F;
    bus.on('kill', (e) => this.onKill(e));
    // campus events and lessons double how fast heroines get to know each other
    const af = F.addFam.bind(F);
    F.addFam = (a, b, v) => af(a, b, v * (this.enrolled && ACAD_H.includes(a) && ACAD_H.includes(b) && this.near(150) ? 2 : 1));
    // academy branches in the Tree of Fates, the epilogue and the endings list
    const nodes = F.nodes.bind(F);
    F.nodes = () => {
      const out = nodes(), A = this.A, end = this.ending(), add = (id, label, on, hint) => out.push({ id, g: 'academy', label, on, hint });
      add('acad:enroll', A.fake ? 'Enrolled (hiding power)' : 'Enrolled', A.choice === 'enrolled', 'Royal herald, Royal District');
      add('acad:reject', 'Rejected — Roam Free', A.choice === 'rejected', 'Royal herald, Royal District');
      add('acad:champion', 'Tournament Champion', A.champion, 'Win the Inter-Kingdom Tournament');
      add('acad:vault', 'Forbidden Sub-Vault', A.vault >= 2, '3 clues · 2 seals');
      add('acad:rescue', 'Academy Rescued', A.siege === 'rescued', 'Break the siege');
      add('acad:invade', 'Academy Invaded', A.siege === 'invaded', 'March with the Demon army');
      for (const [k, E] of Object.entries(ACAD_ENDINGS)) add('acad:end:' + k, E.name, end === k, E.hint);
      return out;
    };
    const epi = F.epilogue.bind(F);
    F.epilogue = () => {
      const E = epi(), A = this.A, end = this.ending();
      const line = A.siege === 'ruined' || A.siege === 'invaded' ? 'lies in ruins; its bells will never ring again.' : end === 'headmaster' ? `is led by Grand Headmaster ${E.name}, who refused every throne.` : end === 'shadow' ? 'thrives, never knowing an average student secretly saved it from the shadows.'
        : A.siege === 'rescued' ? `still sings ${E.name}'s name after the siege was broken.` : A.choice === 'enrolled' ? `remembers ${E.name} as a student of rank #${A.rank}.` : 'carried on without you.';
      E.kingdoms.push(['The Royal Grand Academy', line]);
      if (end) { E.title = ACAD_ENDINGS[end].name; E.id = `${E.title.replace(/\W+/g, '_').toLowerCase()}__${E.id.split('__')[1] || 0}`; }
      return E;
    };
    const cc = F.canConclude.bind(F);
    F.canConclude = () => cc() || !!this.ending();
    // pause-menu button
    const M = g.ui.menu, mo = M.open.bind(M);
    M.open = (...a) => {
      mo(...a);
      const at = M.pause?.querySelector('[data-fate]'); if (!at || M.pause.querySelector('[data-acad]')) return;
      const b = document.createElement('button'); b.className = 'btn'; b.dataset.acad = '1'; b.textContent = '🏫 Royal Academy';
      b.addEventListener('click', () => { g.audio.play('ui'); g.ui.openWin(this.ui, 'campus'); }); at.after(b);
    };
  }
  ending() {
    const A = this.A;
    if (A.siege === 'ruined' || A.siege === 'invaded') return 'tragedy';
    if (A.declared) return A.declared;
    if (A.choice === 'enrolled' && A.fake && A.ops >= 3 && !A.exposed) return 'shadow';
    return null;
  }
  worldSaved() { const R = this.F.d.route; return R.gods === 'survival' || R.demon === 'hero' || R.dragon === 'hero'; }
  thrones() { const R = this.F.d.route, g = this.game; return !!(g.kingdom?.founded || R.demon === 'usurp' || R.dragon === 'usurp' || R.goddess === 'usurp' || this.F.d.pledged.includes('seraphina') && R.demon); }
  canDeclare(k) {
    const A = this.A;
    if (k === 'headmaster') return (A.choice === 'enrolled' || A.siege === 'rescued') && this.worldSaved() && A.siege !== 'ruined' && A.siege !== 'invaded' && !['usurp'].includes(this.F.d.route.demon);
    if (k === 'unbound') return A.choice === 'rejected' && !this.thrones() && this.game.player.level >= 30 && A.siege !== 'invaded';
    return false;
  }
  declare(k) {
    if (!this.canDeclare(k) && !this.creative) return;
    this.A.declared = k;
    const E = ACAD_ENDINGS[k];
    this.F.ep(k === 'headmaster' ? '{hero} Refuses the Throne: The Grand Headmaster' : 'No Crown, No Master: {hero} the Unbound', 'Academy Arc', E.hint);
    this.exp.banner(`${E.icon} ${E.name.toUpperCase()}`, 'A NEW ENDING ON THE TREE OF FATES — WRITE IT IN 💞 › EPILOGUE', '#7ab8ff');
    this.game.state.save(); this.ui.refreshIfOpen();
  }

  // ---------------------------------------------------------------------------------------------
  // The invitation
  inviteDialog() {
    const g = this.game, D = g.ui.dialog, A = this.A, who = { name: 'Royal Herald Cedric', sub: 'Aurelia Royal District · By order of the Crown', icon: '📜' };
    this.F.d.flags.heraldSeen = 1;   // Story chapter 7: "Find Royal Herald Cedric" counts once you actually talk to him
    if (A.choice) return D.show(who, A.choice === 'enrolled' ? `Welcome back, student ${this.F.heroName()}. The campus lies north-west, past the Royal Ward.` : `The Academy's doors remain closed to you, ${this.F.heroName()} — by your own choice. Its story goes on without you.`, [{ label: '🏫 Academy status', fn: () => g.ui.openWin(this.ui, 'campus') }, { label: '📍 Track the campus', fn: () => this.track() }]);
    D.show(who, this.F.fmt(`By royal decree of King Aldric IV: the summoned hero <b>{hero}</b> is formally invited to enroll at the <b>Royal Grand Academy</b> of Aurelia — rank duels, the Inter-Kingdom Academy Tournament, and the finest heirs of five kingdoms.<br><br>Or you may refuse, and remain a free adventurer beyond the Academy's walls.`), [
      { label: '🎓 Enroll in the Royal Grand Academy', cls: 'gold', fn: () => this.choose('enrolled', false) },
      { label: '🌑 Enroll — but hide your true power (fake average stats)', cls: 'primary', fn: () => this.choose('enrolled', true) },
      { label: '🧭 Reject Enrollment & Roam Free', fn: () => this.choose('rejected', false) },
    ]);
  }
  choose(c, fake) {
    const A = this.A, F = this.F;
    F.anchor('before_academy', 'Before the Academy Invitation');
    A.choice = c; A.fake = fake;
    if (c === 'enrolled') {
      for (const k of ACAD_H) F.d.h[k].met = F.d.h[k].met || k === 'seraphina';
      F.ep(fake ? 'I Enrolled as an Average Student… (Officially)' : 'Enrollment Day at the Royal Grand Academy', 'Academy Arc', fake ? '{hero} registers with sealed, mediocre stats. Nobody suspects a thing.' : '{hero} becomes a first-year student of the Royal Grand Academy.');
      this.exp.banner('🏫 ROYAL GRAND ACADEMY', fake ? 'ENROLLED · TRUE POWER HIDDEN (SHADOW EMINENCE)' : 'ENROLLED · RANK #120 OF 120', '#7ab8ff');
      this.track();
    } else {
      F.ep('The Hero Who Refused the Academy', 'Academy Arc', '{hero} tears up the royal invitation and walks the open road.');
      this.exp.banner('🧭 ROAM FREE', 'THE ACADEMY\'S STORY WILL CONTINUE WITHOUT YOU', '#7affc8');
    }
    this.applyRoles();
    this.game.ui.closeAll(); this.game.state.save();
  }
  gateDialog() {
    const g = this.game, A = this.A, who = { name: 'Royal Grand Academy', sub: 'Gatekeeper', icon: '🏫' };
    if (!A.choice) return g.ui.dialog.show(who, 'Only enrolled students may pass. The royal herald in the Royal District carries the invitations.', []);
    if (A.siege === 'active') return g.ui.openWin(this.ui, 'siege');
    if (A.choice === 'rejected') return g.ui.dialog.show(who, A.siege === 'ruined' || A.siege === 'invaded' ? 'Charred stone and broken bells. Nothing remains to guard.' : '"You refused the Crown\'s invitation. Move along, wanderer."', [{ label: '🏫 Academy news', fn: () => g.ui.openWin(this.ui, 'campus') }]);
    g.ui.openWin(this.ui, 'campus');
  }
  track() { this.F.track = { x: this.campus.x, z: this.campus.z }; bus.emit('toast', { text: '📍 The Royal Grand Academy is marked on your minimap.' }); }

  // ---------------------------------------------------------------------------------------------
  // Duels, tournament, intrigue, vault, Shadow Guild
  spawnFoe(type, name, title, tag, lvlAdd = 0, elite = null) {
    const g = this.game, pl = g.player, a = pl.facing, p = V3(pl.pos.x + Math.sin(a) * 9, pl.pos.y, pl.pos.z + Math.cos(a) * 9);
    const e = g.spawner.spawnEnemy(type, p, Math.max(1, pl.level + lvlAdd), elite ? { elite } : {});
    if (!e) return null;
    e.name = name; if (title) e.title = title; e.acadTag = tag; e.target = pl;
    this.ents.add(e); g.fx.ring(p, 0x7ab8ff, 8, 0.8);
    return e;
  }
  duel(throwIt = false) {
    const A = this.A, g = this.game;
    if (throwIt) { A.sus = clamp(A.sus - 12, 0, 100); A.rank = clamp(A.rank + 2, 40, 120); bus.emit('toast', { text: '🌑 You "lose" convincingly. Your classmates pity you. Suspicion down.' }); g.ui.closeAll(); this.ui.refreshIfOpen(); return; }
    if ([...this.ents].some((e) => e.alive)) { bus.emit('toast', { text: 'Finish the current match first.' }); return; }
    const [t, n] = DUELISTS[A.duels % DUELISTS.length];
    g.ui.closeAll();
    this.spawnFoe(t, `${n} 〔Rank #${Math.max(1, A.rank - 10)}〕`, 'ACADEMY RANK DUEL', { kind: 'duel' });
    bus.emit('toast', { text: `⚔ Rank Duel vs ${n}! Defeat them to climb the ladder.` });
  }
  tourney() {
    const A = this.A, g = this.game;
    if (A.champion || [...this.ents].some((e) => e.alive)) return;
    if (A.rank > 60 && !this.creative) { bus.emit('toast', { text: 'Only students ranked #60 or better may represent Aurelia.' }); return; }
    const C = CHAMPS[A.tourney];
    g.ui.closeAll();
    const e = this.spawnFoe(C.type, C.name, C.title, { kind: 'tourney' }, 3, { id: 'acad_champ_' + A.tourney, name: C.name, title: C.title, type: C.type, scale: 1.2, hp: 4, element: C.el, skills: C.skills, kind: 'acad' });
    if (e) bus.emit('bossIntro', { name: C.name, title: `INTER-KINGDOM ACADEMY TOURNAMENT · ROUND ${A.tourney + 1}/3`, color: '#7ab8ff' });
  }
  event() {
    const A = this.A, g = this.game, F = this.F;
    if (A.ev >= EVENTS.length) return;
    if (this.F.d.clock - A.evT < 60 && !this.creative) { bus.emit('toast', { text: `📚 Next academy event in ${Math.ceil(60 - (F.d.clock - A.evT))} s.` }); return; }
    const E = EVENTS[A.ev];
    g.ui.dialog.show({ name: E.title, sub: `Academy Event ${A.ev + 1}/${EVENTS.length} · ${E.who.map((k) => HEROINES[k].name).join(', ')}`, icon: '📚' }, F.fmt(E.text), E.choices.map((c) => ({ label: c.label, fn: () => {
      A.ev++; A.evT = F.d.clock; A.bg = clamp(A.bg + 14, 0, 100);
      for (const [k, v] of Object.entries(c.eff)) { F.d.h[k].met = true; F.mod(k, { aff: v }); }
      for (let i = 0; i < E.who.length; i++) for (let j = i + 1; j < E.who.length; j++) F.addFam(E.who[i], E.who[j], E.fam || 8);
      if (E.house && this.exp.cityLife?.d.rep) this.exp.cityLife.d.rep[E.house] = clamp((this.exp.cityLife.d.rep[E.house] || 0) + (c.rep || 0), -100, 100);
      if (E.clue) this.clue();
      if (A.fake) this.suspicion(c.sus || 0);
      if (c.op && A.fake) this.op('Night work: the bullies of House Vane mysteriously lose everything');
      F.ep(`Academy: ${E.title}`, 'Academy Arc', c.label);
      g.ui.closeAll(); this.ui.refreshIfOpen();
    } })));
  }
  clue() { const A = this.A; if (A.clues >= 3) return; A.clues++; bus.emit('toast', { text: `🗝 Forbidden Sub-Vault clue ${A.clues}/3 found.`, color: '#c080ff' }); if (A.clues === 3) this.F.ep('Whispers Beneath the Academy', 'Academy Arc', 'Three clues point to a vault sealed since the founding of Aurelia.'); }
  vault() {
    const A = this.A;
    if (A.clues < 3 && !this.creative) { bus.emit('toast', { text: `🗝 The hatch won't budge. Clues ${A.clues}/3 (academy events, rank #50, tournament).` }); return; }
    if (A.vault >= 2 || [...this.ents].some((e) => e.alive)) return;
    this.game.ui.closeAll();
    const seal2 = A.vault === 1;
    const def = { id: 'acad_vault_' + A.vault, name: seal2 ? 'The Forbidden Archive Sentinel' : 'Sub-Vault Warden', title: seal2 ? 'SECOND SEAL · LV 200' : 'FIRST SEAL', type: 'golem', scale: seal2 ? 1.8 : 1.4, hp: seal2 ? 6 : 3, element: seal2 ? 'void' : 'earth', skills: seal2 ? ['void:singularity:colossal', 'gravity:nova:shatter'] : ['earth:nova:colossal', 'earth:meteor:multicast'], kind: 'acad' };
    const g = this.game, pl = g.player, p = V3(pl.pos.x + Math.sin(pl.facing) * 12, pl.pos.y, pl.pos.z + Math.cos(pl.facing) * 12);
    const e = g.spawner.spawnEnemy('golem', p, seal2 ? 200 : 40, { elite: def });   // Lv 200 → 50% gate: Lv 100
    if (!e) return;
    e.acadTag = { kind: 'vault' }; e.target = pl; this.ents.add(e);
    bus.emit('bossIntro', { name: def.name, title: `FORBIDDEN SUB-VAULT · ${def.title}`, color: '#c080ff' });
  }
  suspicion(v) {
    const A = this.A; if (!A.fake || A.exposed) return;
    A.sus = clamp(A.sus + v, 0, 100);
    if (A.sus >= 100) { A.exposed = true; this.F.ep('The Mask Slips: {hero}\'s True Power Revealed', 'Academy Arc', 'The whole Academy saw it. The Shadow Eminence is no more.'); this.exp.banner('🌑 EXPOSED', 'YOUR TRUE POWER IS NO LONGER A SECRET', '#ff6080'); }
    else if (v > 0) bus.emit('toast', { text: `👀 Suspicion ${Math.round(A.sus)}/100 — classmates are starting to wonder about you.`, color: '#ffb060' });
  }
  op(what) {
    const A = this.A; if (!A.fake || A.exposed) return;
    A.ops++;
    bus.emit('toast', { text: `🌑 Shadow Guild op complete (${A.ops}/3): ${what}.`, color: '#c080ff' });
    this.F.ep(A.ops >= 3 ? 'I Am Atomic… I Mean, the Shadow Eminence' : `The Shadow Guild Strikes (${A.ops})`, 'Academy Arc', what);
  }
  onKill(e) {
    const A = this.A, T = e.acadTag, F = this.F;
    if (T) {
      this.ents.delete(e);
      if (T.kind === 'duel') {
        A.duels++; const before = A.rank; A.rank = clamp(A.rank - 8 - Math.floor(Math.random() * 8), 1, 120);
        bus.emit('toast', { text: `🏅 Duel won! Rank #${before} → #${A.rank}.`, cls: 'levelup' });
        if (A.fake) this.suspicion(10);
        if (before > 50 && A.rank <= 50) this.clue();
        if (A.rank === 1) F.ep('Rank #1 of the Royal Grand Academy', 'Academy Arc');
      } else if (T.kind === 'tourney') {
        A.tourney++; if (A.fake) this.suspicion(25);
        for (const k of ['seraphina', 'iris', 'elara', 'freya']) if (F.d.h[k].met) F.mod(k, { aff: 2 });
        if (A.tourney >= 3) { A.champion = true; this.clue(); F.ep('Champions of Five Kingdoms: The Inter-Kingdom Academy Tournament', 'Academy Arc', '{hero} lifts the trophy for Aurelia.'); this.exp.banner('🏆 TOURNAMENT CHAMPION', 'THE ROYAL GRAND ACADEMY OF AURELIA', '#ffd36a'); }
        else bus.emit('toast', { text: `🏆 Round ${A.tourney} won! Open the Academy window for round ${A.tourney + 1}.`, cls: 'levelup' });
      } else if (T.kind === 'vault') {
        A.vault++;
        if (A.vault >= 2) { this.exp.artifacts?.drop('ruin'); F.mod('morgana', { aff: 6 }); F.ep('The Forbidden Sub-Vault Opens', 'Academy Arc', 'Beneath the Academy, a relic of the First Hero — and a name that matches yours.'); }
        else bus.emit('toast', { text: '🗝 The first seal breaks. Something far stronger sleeps below (Lv 200).' });
      } else if (T.kind === 'siege') this.siegeKill(e);
      this.ui.refreshIfOpen();
      return;
    }
    if (A.fake && !A.exposed && (e.elite || e.worldBoss) && e.lastHitBy?.team === 'player' && !e.fateTag) this.op(`${e.name} erased without witnesses`);
  }

  // ---------------------------------------------------------------------------------------------
  // Background story & the siege (Red Gate + Demon army)
  update(dt) {
    const g = this.game, A = this.A, F = this.F;
    if (g.mode !== 'play') return;
    this.t -= dt; if (this.t > 0) return; this.t = 1;
    // herald NPC (lazy)
    const p = g.player.pos, hd = Math.hypot(p.x - this.heraldPos.x, p.z - this.heraldPos.z);
    if (hd < 120 && !this.herald) {
      const n = new NPC(g.world, this.heraldPos.clone(), 'villager', { static: true, app: { race: 'human', armor: 'holy', armorColor: '#2a4ab0', trimColor: '#ffd36a', cape: 'long', capeColor: '#a01830', hairStyle: 'short', hairColor: '#e8e8f0', weapon: 'none' } });
      n.name = 'Royal Herald Cedric'; n.custom = () => this.inviteDialog();
      const it = g.world.interactables.find((x) => x.npc === n); if (it) it.label = A.choice ? '📜 Royal Herald' : '📜 Royal Herald — Academy Invitation!';
      g.world.add(n); this.herald = n;
      if (!A.choice && !this.toldInvite) { this.toldInvite = true; bus.emit('toast', { text: '📜 A royal herald in the Royal District holds an invitation with your name on it.', color: '#ffd36a' }); }
    } else if (this.herald && hd > 170) { this.herald.removeMe = true; this.herald = null; }
    if (!A.choice) return;
    // the Academy's story moves on (slower while you are part of it)
    if (!A.siege) {
      A.bg = clamp(A.bg + (A.choice === 'rejected' ? 1 / 24 : 1 / 60), 0, 100);
      const news = ['Seraphina wins the first-year debate without breaking a sweat.', 'A scholarship student named Iris is said to be top of her class — and bullied for it.', 'Exchange royals from Sylvanor and Valkorath arrive. The training yard is on fire. Again.'];
      if (A.choice === 'rejected' && A.bg >= (A.news + 1) * 25 && A.news < 3) { bus.emit('toast', { text: `📰 Academy news: ${news[A.news]}`, color: '#7ab8ff' }); A.news++; }
      if (A.bg >= 100) this.startSiege();
    } else if (A.siege === 'active') {
      A.siegeT -= 1;
      if (A.siegeT <= 0 && !A.wave) this.fall('neglect');
    }
    // heroines on campus while enrolled spend time together
    if (this.enrolled && this.near(60) && Math.random() < 0.1) { const met = ACAD_H.filter((k) => F.d.h[k].met); for (let i = 0; i < met.length; i++) for (let j = i + 1; j < met.length; j++) F.addFam(met[i], met[j], 0.3); }
  }
  startSiege() {
    const A = this.A, F = this.F;
    F.anchor('before_siege', 'Before the Academy Siege');
    A.siege = 'active'; A.siegeT = 480;
    this.exp.banner('🔥 THE ACADEMY IS UNDER SIEGE', 'A RED GATE OPENS · THE DEMON ARMY MARCHES ON THE ROYAL GRAND ACADEMY', '#ff4060');
    F.ep('Red Gate Over the Academy', 'Academy Arc', 'A Red Gate tears open above the campus and a Demon legion pours out.');
    bus.emit('toast', { text: '🏫 Rescue the Academy, invade it with the Demon army, or ignore it (8 minutes). Open 🏫 Royal Academy.', color: '#ff8090' });
    this.track();
  }
  siegeAction(kind) {
    const A = this.A, g = this.game;
    if (A.siege !== 'active' || A.wave) return;
    if (!this.near(140) && !this.creative) { bus.emit('toast', { text: '🏫 Get to the campus first (📍 marked on your minimap).' }); this.track(); return; }
    g.ui.closeAll();
    A.wave = { kind, left: 0 };
    const foes = kind === 'rescue' ? ['demon_soldier', 'imp', 'demon_soldier', 'imp'] : ['royal_knight', 'royal_knight', 'elf_ranger', 'royal_knight'];
    const lv = Math.max(8, g.player.level);
    foes.forEach((t, i) => { const e = this.spawnFoe(t, kind === 'rescue' ? undefined : `Academy Defender ${i + 1}`, null, { kind: 'siege' }, 0); if (e) { if (kind === 'rescue') e.name = e.T.name; A.wave.left++; e.pos.x += (i - 1.5) * 3; } });
    const cmd = kind === 'rescue'
      ? { id: 'acad_siege_cmd', name: 'Siege Marshal Gorvath', title: 'DEMON LEGION COMMANDER', type: 'demon_soldier', scale: 1.5, hp: 4, element: 'chaos', skills: ['chaos:meteor:multicast', 'fire:arc:multicast'], kind: 'acad' }
      : { id: 'acad_headmaster', name: 'Headmaster Aldwin Greaves', title: 'LAST DEFENDER OF THE ACADEMY', type: 'royal_knight', scale: 1.3, hp: 4, element: 'holy', skills: ['holy:arc:multicast', 'holy:barrier:shatter'], kind: 'acad' };
    const c = this.spawnFoe(cmd.type, cmd.name, cmd.title, { kind: 'siege' }, 2, cmd);
    if (c) { A.wave.left++; bus.emit('bossIntro', { name: cmd.name, title: cmd.title, color: kind === 'rescue' ? '#ff4060' : '#ffd36a' }); }
    void lv;
    this.F.ep(kind === 'rescue' ? '{hero} Charges Into the Burning Academy' : 'Traitor at the Gates: {hero} Leads the Demon Army', 'Academy Arc');
  }
  siegeKill() {
    const A = this.A; if (!A.wave) return;
    A.wave.left--;
    if (A.wave.left > 0) return;
    const kind = A.wave.kind; A.wave = null;
    if (kind === 'rescue') {
      A.siege = 'rescued';
      for (const k of ['seraphina', 'iris']) this.F.mod(k, { aff: 10, pur: 8 });
      if (A.fake && !A.exposed) this.op('the siege broken by a masked stranger');
      this.F.ep('The Academy Stands: {hero} Breaks the Siege', 'Academy Arc', 'The Red Gate collapses. Students cheer a name they will never forget.');
      this.exp.banner('🛡 ACADEMY RESCUED', 'THE RED GATE IS SEALED', '#7affc8');
    } else this.fall('invaded');
  }
  fall(how) {
    const A = this.A, F = this.F;
    A.siege = how === 'invaded' ? 'invaded' : 'ruined';
    F.ep(how === 'invaded' ? 'Fallen Academy: The Hero Who Burned It Down' : 'Fallen Academy: No One Came', 'Academy Arc', 'The Royal Grand Academy falls. Seraphina and Iris survive the ashes — and swear vengeance.');
    this.exp.banner('🥀 FALLEN ACADEMY TRAGEDY', 'SERAPHINA AND IRIS SWEAR VENGEANCE', '#ff3060');
    const list = ['seraphina', 'iris'].filter((k) => !['active', 'lost', 'usurped'].includes(F.d.h[k].boss));
    for (const k of list) { const s = F.d.h[k]; s.met = true; s.aff = Math.max(s.aff, 55); s.pur = -85; s.boss = null; }
    if (list.length) setTimeout(() => { if (this.game.player.alive) F.corrupt(list); }, 2500);
    this.game.state.save();
  }
}

// ================================================================================================
export class AcademyUI extends Window {
  constructor(game, S) { super(game, '🏫 Royal Grand Academy', [['campus', '🏫 Campus'], ['duels', '⚔ Duels & Tournament'], ['intrigue', '📚 Intrigue'], ['vault', '🗝 Sub-Vault'], ['shadow', '🌑 Shadow Guild'], ['siege', '🔥 Siege'], ['paths', '🌳 Paths & Endings']]); this.S = S; }
  renderBody(B) {
    const S = this.S, A = S.A, F = S.F, g = this.game;
    this.extra.innerHTML = `<span class="muted">${A.choice ? (A.choice === 'enrolled' ? `Student · Rank #${A.rank}${A.fake ? ' · 🌑 hiding power' : ''}` : 'Not enrolled — roaming free') : 'Invitation pending'} · Academy story ${Math.round(A.bg)}%${A.siege ? ` · Siege: ${A.siege}` : ''}</span>`;
    const need = (t) => `<div class="muted">${t}</div>`;
    if (this.tab === 'campus') {
      B.innerHTML = `${!A.choice ? `<div class="card"><div class="t">📜 Invitation pending</div><div class="s">Find <b>Royal Herald Cedric</b> at the edge of Aurelia's Royal District to Enroll or Reject.</div><button class="btn small" data-herald>📍 Track the herald</button></div>` : ''}
        <div class="card" style="margin-top:6px"><div class="t">${A.choice === 'enrolled' ? '🎓 Enrolled Student' : A.choice === 'rejected' ? '🧭 Free Wanderer' : '—'}</div><div class="s">${A.choice === 'enrolled' ? `Rank <b>#${A.rank}</b> of 120 · Duels won ${A.duels} · Tournament ${A.champion ? '🏆 Champion' : `${A.tourney}/3`} · Vault clues ${A.clues}/3 · Events ${A.ev}/6${A.fake ? `<br>🌑 Registered stats: <b>Lv ${Math.max(1, Math.round(g.player.level * 0.25))}, average aptitude</b> (true Lv ${g.player.level}) · Suspicion ${Math.round(A.sus)}/100${A.exposed ? ' · EXPOSED' : ''}` : ''}` : A.choice === 'rejected' ? 'The Academy\'s story goes on in the background. Watch for news… and for smoke on the horizon.' : ''}</div></div>
        ${A.choice === 'enrolled' ? `<div class="h2" style="margin-top:8px">Heroines on campus</div><div class="cards">${Object.entries(ROLES).map(([k, r]) => `<div class="card"><div class="t" style="color:${HEROINES[k].color}">${HEROINES[k].icon} ${HEROINES[k].name}</div><div class="s">${r}</div></div>`).join('')}</div><div class="muted" style="font-size:12px;margin-top:4px">On campus, heroines' familiarity with each other grows twice as fast.</div>` : ''}
        <button class="btn" data-track style="margin-top:8px">📍 Mark the campus on the minimap</button>`;
      this.on('[data-track]', 'click', () => S.track());
      this.on('[data-herald]', 'click', () => { F.track = { x: S.heraldPos.x, z: S.heraldPos.z }; bus.emit('toast', { text: '📍 Royal Herald marked.' }); });
    } else if (!S.enrolled && ['duels', 'intrigue', 'vault', 'shadow'].includes(this.tab)) {
      B.innerHTML = need('Only enrolled students can take part. ' + (A.choice === 'rejected' ? 'You chose freedom.' : 'Accept the royal invitation first.'));
    } else if (this.tab === 'duels') {
      B.innerHTML = `<div class="card"><div class="t">⚔ Rank Duel</div><div class="s">Challenge the student above you. Rank #${A.rank} → climb toward #1. ${A.rank > 50 ? 'Reaching the top 50 reveals a vault clue.' : ''}</div><div class="row"><button class="btn small primary" data-duel>⚔ Duel</button>${A.fake ? '<button class="btn small" data-throw>🌑 Throw the match (keep your cover)</button>' : ''}</div></div>
        <div class="card" style="margin-top:6px"><div class="t">🏆 Inter-Kingdom Academy Tournament</div><div class="s">${A.champion ? 'Champion! 🏆' : `Round ${A.tourney + 1}/3 vs ${CHAMPS[A.tourney].name} — ${CHAMPS[A.tourney].title}. Requires rank #60 or better (you are #${A.rank}).`}</div>${A.champion ? '' : `<button class="btn small gold" data-tour ${A.rank <= 60 || g.state.creative ? '' : 'disabled'}>🏆 Fight round ${A.tourney + 1}</button>`}</div>`;
      this.on('[data-duel]', 'click', () => S.duel()); this.on('[data-throw]', 'click', () => S.duel(true)); this.on('[data-tour]', 'click', () => S.tourney());
    } else if (this.tab === 'intrigue') {
      B.innerHTML = `<div class="muted" style="font-size:12px">Noble houses, scandals and secrets. Each event raises affection and familiarity among the heroines involved (and moves the Academy's story on).</div>
        <div class="cards" style="margin-top:6px">${EVENTS.map((E, i) => `<div class="card ${i > A.ev ? 'dim' : ''}"><div class="t">${i < A.ev ? '✔' : i === A.ev ? '📚' : '🔒'} ${E.title}</div><div class="s">${E.who.map((k) => HEROINES[k].icon).join(' ')}</div>${i === A.ev ? '<button class="btn small primary" data-ev>Attend</button>' : ''}</div>`).join('')}</div>`;
      this.on('[data-ev]', 'click', () => S.event());
    } else if (this.tab === 'vault') {
      B.innerHTML = `<div class="card"><div class="t">🗝 The Forbidden Sub-Vault</div><div class="s">Clues ${A.clues}/3 (Supervisors' Inspection event · reaching rank #50 · winning the tournament). Seals broken ${A.vault}/2.<br>First seal: Sub-Vault Warden Lv 40. Second seal: Forbidden Archive Sentinel <b>Lv 200</b> — the 50% Boss Gate means you need <b>Lv 100</b>.</div>
        ${A.vault >= 2 ? '<div class="s">✔ Opened. The relic is yours.</div>' : `<button class="btn small gold" data-vault ${A.clues >= 3 || g.state.creative ? '' : 'disabled'}>Break seal ${A.vault + 1}</button>`}</div>`;
      this.on('[data-vault]', 'click', () => S.vault());
    } else if (this.tab === 'shadow') {
      B.innerHTML = A.fake ? `<div class="card"><div class="t">🌑 The Shadow Guild</div><div class="s">By day an average student; by night, the Shadow Eminence. Defeat mini-bosses or world bosses, or break the siege, without being seen: each one is an op. <b>Ops ${A.ops}/3</b> · Suspicion ${Math.round(A.sus)}/100${A.exposed ? ' · <b style="color:#ff6080">EXPOSED</b>' : ''}<br>Winning duels and tournament rounds openly raises suspicion; throwing matches lowers it.</div></div>`
        : need('Only students who enrolled while hiding their true power can lead the Shadow Guild.');
    } else if (this.tab === 'siege') {
      B.innerHTML = A.siege === 'active' ? `<div class="card" style="border-color:#ff4060"><div class="t">🔥 The Academy is under siege! (${Math.max(0, Math.ceil(A.siegeT / 60))} min left)</div><div class="s">A Red Gate has opened above the campus and the Demon army is attacking.</div>
          <div class="row"><button class="btn small primary" data-sg="rescue">🛡 Rescue the Academy</button><button class="btn small danger" data-sg="invade">😈 Invade it with the Demon army</button></div><div class="muted" style="font-size:12px">Ignore it and it will fall on its own.</div></div>`
        : need(A.siege ? `Siege outcome: <b>${A.siege}</b>.` : `No siege yet. The Academy's story is ${Math.round(A.bg)}% along; when it reaches 100%, a Red Gate opens over the campus.`);
      this.on('[data-sg]', 'click', (n) => S.siegeAction(n.dataset.sg));
    } else {
      const end = S.ending();
      B.innerHTML = `<div class="muted" style="font-size:12px">Four Academy endings are now part of the 🌳 Tree of Fates. When one is set, write it in 💞 › Epilogue.</div>
        <div class="cards" style="margin-top:6px">${Object.entries(ACAD_ENDINGS).map(([k, E]) => `<div class="card" style="${end === k ? 'border-color:#ffd36a' : ''}"><div class="t">${E.icon} ${E.name}${end === k ? ' ✦' : ''}</div><div class="s">${E.hint}</div>${['headmaster', 'unbound'].includes(k) ? `<button class="btn small gold" data-dec="${k}" ${S.canDeclare(k) || g.state.creative ? '' : 'disabled'}>${k === 'headmaster' ? '🎓 Refuse the throne & lead the Academy' : '🧭 Declare yourself Unbound'}</button>` : ''}</div>`).join('')}</div>`;
      this.on('[data-dec]', 'click', (n) => S.declare(n.dataset.dec));
    }
  }
}
