import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { NPC } from '../world/Allies.js';
import { Window } from '../ui/Window.js';
import { COMPANIONS } from '../character/Companions.js';
import { ENEMY_TYPES } from '../world/Enemy.js';
import { SKILL_MAP } from '../skills/SkillDatabase.js';
import { MeshKit } from '../character/CharacterBuilder.js';
import { findSpot } from '../world/Townscape.js';
import { reqFor, LORE_LEVELS } from '../core/LevelCap.js';
import { HEROINES, HEROINE_KEYS, CORE8, FOUR_GODS, REACTIONS, ARCS } from './HeroineData.js';
// Task 6.1: the Dragon Lord's trust is measured through his daughter Astrea (the existing heroine bond)
export const DRAGON_TRUST = 90;
const HEIRLOOM = 'art42';

// ================================================================================================
// Expansion Update 4 — Heroines & Fates.
//   • 8 core heroines + Celestia: 3 hidden meters (Affection, Purity↔Corruption, Ambition) plus
//     jealousy, 4-stage backstory questlines, Secret Opposite Personas, corrupted boss forms.
//   • Inter-heroine familiarity matrix (party time, shared battles, banquets) → Loyal-1 / Loyal-2 /
//     Harem endings, or multi-boss yandere betrayals when an unfamiliar rival is forced on them.
//   • Demon King / Dragon Lord / Four Gods / Celestia endgame routes with heroine reactions.
//   • Tree of Fates, Chrono Regression to timeline anchors, and an auto-written Anime Episode Log.
// All state lives in state.expansion.fate (JSON-safe). Discoveries/endings/episodes sit in .meta and
// survive regression. Heroine NPCs spawn lazily near the player only (Mobile Lite draw-call budget).
// ================================================================================================
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pk = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const keyOf = (k) => 'hr_' + k;
const skills = (a) => a.filter((id) => SKILL_MAP.has(id));
const freshCore = () => ({ h: {}, fam: {}, pledged: [], route: { demon: null, dragon: null, gods: null, goddess: null }, flags: {}, clock: 0 });
const freshHeroine = () => ({ met: false, rec: false, stage: 0, aff: 0, pur: 40, amb: 20, jeal: 0, persona: false, boss: null, partyT: 0, kills: 0, lastSeen: 0, talkT: -999, warned: 0 });
const CORE_FIELDS = ['h', 'fam', 'pledged', 'route', 'flags', 'clock'];

export class Fates {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    exp.d.fate = exp.d.fate || freshCore();
    this.d = exp.d.fate;
    for (const f of CORE_FIELDS) if (this.d[f] === undefined) this.d[f] = freshCore()[f];
    this.d.meta = this.d.meta || { discovered: {}, endings: [], episodes: [], epN: 0, loop: 0, anchors: {} };
    for (const k of HEROINE_KEYS) this.d.h[k] = Object.assign(freshHeroine(), this.d.h[k] || {});
    this.npcs = new Map(); this.spots = new Map(); this.bossEnts = new Map(); this.godEnts = [];
    this.track = null; this.t = 0; this.tick = 0;
    this.registerTypes();
    this.ui = new FateUI(game, this); game.ui.windows.push(this.ui);
    this.buildShrine();
    this.hooks();
  }
  get meta() { return this.d.meta; }
  get creative() { return !!this.game.state.creative; }

  // ---------------------------------------------------------------------------------------------
  // 0. Custom protagonist name
  heroName() { const n = String(this.game.state.profile?.name || '').trim(); return !n || n === 'Hero' ? 'Summoned Hero' : n; }
  fmt(s) { return String(s ?? '').split('{hero}').join(this.heroName()); }
  setName(n) {
    const g = this.game, v = String(n || '').replace(/[<>"]/g, '').trim().slice(0, 18) || 'Summoned Hero';
    g.state.profile.name = v; g.player.name = v; g.state.save();
    bus.emit('toast', { text: `✒ Your name is now written in every fate: ${v}` });
  }

  // ---------------------------------------------------------------------------------------------
  hooks() {
    const g = this.game, pl = g.player;
    bus.on('kill', (e) => this.onKill(e));
    bus.on('skill:cast', ({ skill }) => this.onCast(skill));
    bus.on('kingdom:changed', () => { if (g.kingdom?.founded && !this.d.flags.kingdomEp) { this.d.flags.kingdomEp = true; this.ep('A Throne of My Own: The Kingdom of {hero}', 'Kingdom Arc', `The banner of ${g.kingdom.d?.name || 'a new kingdom'} rises over the Frontier.`); } });
    // stats from absorbed cores
    const rc = pl.recalc.bind(pl);
    pl.recalc = (fill) => { rc(fill); this.applyStats(pl); if (fill) { pl.hp = pl.maxHp; pl.mp = pl.maxMp; } };
    // dialogs: Demon King (Netheris ruler projection) and the Eternal Dragon Lord
    const D = g.ui.dialog, prev = D.npc.bind(D);
    D.npc = (n) => (n.role === 'ruler' && n.opts?.region === 'netheris' && !n.custom ? this.demonDialog(n, prev) : prev(n));
    const R = this.exp.realms; if (R?.dragonLordDialog) { const orig = R.dragonLordDialog.bind(R); R.dragonLordDialog = () => this.dragonDialog(orig); }
    // minimap targets
    const Rs = this.exp.residents, tg = Rs.targets.bind(Rs);
    Rs.targets = () => { const a = tg(); if (this.track) a.push(this.track); return a; };
    // hotkey + HUD + pause-menu buttons
    window.addEventListener('keydown', (e) => { if (g.mode === 'play' && e.code === 'KeyN' && e.target.tagName !== 'INPUT') g.ui.openWin(this.ui, 'heroines'); });
    const menuBtn = document.querySelector('#ui-root [data-a="menu"]');
    if (menuBtn) { const b = document.createElement('button'); b.className = 'btn'; b.title = 'Heroines & Fates (N)'; b.textContent = '💞'; b.addEventListener('click', (e) => { e.stopPropagation(); g.ui.openWin(this.ui, 'heroines'); }); menuBtn.before(b); }
    const M = g.ui.menu, mo = M.open.bind(M);
    M.open = (...a) => {
      mo(...a);
      const at = M.pause?.querySelector('[data-m="artifacts"]'); if (!at || M.pause.querySelector('[data-fate]')) return;
      const b = document.createElement('button'); b.className = 'btn gold'; b.dataset.fate = '1'; b.textContent = '💞 Heroines & Fates (N)';
      b.addEventListener('click', () => { g.audio.play('ui'); g.ui.openWin(this.ui, 'heroines'); }); at.after(b);
    };
  }
  applyStats(pl) {
    const F = this.d.flags;
    if (F.demonCore) { pl.maxHp = Math.round(pl.maxHp * 1.2); pl.atk *= 1.2; }
    if (F.dragonCore) { pl.maxHp = Math.round(pl.maxHp * 1.3); pl.maxMp = Math.round(pl.maxMp * 1.2); pl.atk *= 1.15; }
    if (F.godThrone) { pl.atk *= 1.25; pl.maxMp = Math.round(pl.maxMp * 1.3); }
  }

  // ---------------------------------------------------------------------------------------------
  // Boss enemy types (corrupted heroines, Four Gods). Registered once; looks are code-built.
  registerTypes() {
    for (const k of HEROINE_KEYS) {
      const H = HEROINES[k], sc = k === 'celestia' ? 1.9 : 1.45;
      ENEMY_TYPES['hb_' + k] = { name: H.boss.name, title: 'CORRUPTED HEROINE', model: 'humanoid', boss: true, hp: 2400, atk: 26, speed: 5.8, radius: 0.9, xp: 900, gold: 700, aggro: 70, mass: 4,
        app: { ...H.app, ...H.dark, scale: (H.dark.scale || 1) * sc, aura: H.dark.aura || H.boss.el }, skills: skills(H.boss.skills[0].concat(H.boss.skills[1])), skillCd: 4,
        attack: { anim: 'slash2', dur: 0.9, hit: 0.45, range: 3.8, arc: 0.2, dmg: 1 } };
    }
    for (const G of FOUR_GODS) {
      ENEMY_TYPES[G.key] = { name: G.name, title: G.title, model: 'humanoid', boss: true, hp: 3200, atk: 32, speed: 5.2, radius: 1.2, xp: 2000, gold: 1500, aggro: 80, mass: 8,
        app: { ...G.app, scale: 2.5 }, skills: skills(G.skills[0]), skillCd: 3.8, attack: { anim: 'slash1', dur: 1.1, hit: 0.5, range: 5.5, arc: 0.2, dmg: 1.1 } };
    }
  }
  bossDef(id, name, title, phases, transform, hp = 1.2, scale = 1) {
    const ps = phases.map((p) => skills(p)).filter((p) => p.length);
    return { id, name, title, x: 0, z: 0, scale, hp, phaseNames: ['Cracked Smile', 'Heart of Despair', 'True Dark Form'].slice(0, ps.length), patterns: ['scatter', 'nova', 'barrage', 'rings', 'line'], phaseSkills: ps, transform };
  }
  spawnNear(type, def, tag, dist = 18, ang = 0) {
    const g = this.game, pl = g.player, a = pl.facing + ang;
    const p = V3(pl.pos.x + Math.sin(a) * dist, pl.pos.y, pl.pos.z + Math.cos(a) * dist);
    const e = g.spawner.spawnEnemy(type, p, Math.max(5, pl.level + 2), { worldBoss: def });
    if (e) { e.fateTag = tag; e.target = pl; }
    return e;
  }

  // ---------------------------------------------------------------------------------------------
  // Heroine NPCs (lazy) and Celestia's Interdimensional Shrine
  spot(k) {
    if (this.spots.has(k)) return this.spots.get(k);
    const H = HEROINES[k], g = this.game;
    let s = null;
    try { s = Math.hypot(H.x, H.z) < 880 ? findSpot(g, H.x, H.z, 0, 16, 2, 2, 4100 + k.length * 7) : null; } catch { s = null; }
    const x = s?.x ?? H.x, z = s?.z ?? H.z, p = V3(x, g.world.getHeight(x, z), z);
    this.spots.set(k, p); return p;
  }
  buildShrine() {
    const H = HEROINES.celestia, { part, UNIT, bake } = MeshKit, m = MeshKit.root();
    part(m, UNIT.cyl, 0xf4f0ff, 0, 0.2, 0, 4.2, 0.4, 4.2); part(m, UNIT.cyl, 0xffd36a, 0, 0.45, 0, 3.2, 0.1, 3.2, { glow: true });
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; part(m, UNIT.cyl, 0xe8e4f0, Math.cos(a) * 3.6, 2, Math.sin(a) * 3.6, 0.25, 3.6, 0.25); part(m, UNIT.oct, 0x9ae8ff, Math.cos(a) * 3.6, 4.1, Math.sin(a) * 3.6, 0.25, 0.4, 0.25, { glow: true }); }
    part(m, UNIT.box, 0xffd36a, 0, 4.4, 0, 7.6, 0.18, 0.4, { glow: true }); part(m, UNIT.box, 0xffd36a, 0, 4.4, 0, 0.4, 0.18, 7.6, { glow: true });
    bake(m, false); MeshKit.texturize(m);
    const p = this.spot('celestia'); m.position.set(p.x, p.y, p.z + 3); this.game.renderer.scene.add(m);
    void H;
  }
  heroineHere(k) { const s = this.d.h[k]; return !s.rec && !['active', 'lost', 'usurped'].includes(s.boss); }
  updateNpcs() {
    const g = this.game, pl = g.player;
    for (const k of HEROINE_KEYS) {
      const p = this.spot(k), d = Math.hypot(p.x - pl.pos.x, p.z - pl.pos.z), n = this.npcs.get(k);
      const want = this.heroineHere(k) && d < 150;
      if (want && !n) {
        const H = HEROINES[k], e = new NPC(g.world, p.clone(), 'villager', { static: true, app: H.app });
        e.name = H.full; e.custom = () => this.talk(k);
        const it = g.world.interactables.find((x) => x.npc === e); if (it) it.label = `${H.icon} Speak with ${H.name}`;
        g.world.add(e); this.npcs.set(k, e);
      } else if (n && (!want || d > 220)) { n.removeMe = true; this.npcs.delete(k); }
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Party / matrix helpers
  active(k) { const e = this.game.party.ents.get(keyOf(k)); return !!(e && !e.removeMe && this.game.party.d.active.includes(keyOf(k))); }
  fam(a, b) { return this.d.fam[pk(a, b)] || 0; }
  addFam(a, b, v) { if (a === b) return; const K = pk(a, b); this.d.fam[K] = clamp((this.d.fam[K] || 0) + v, 0, 100); }
  mod(k, eff = {}) {
    const s = this.d.h[k];
    if (eff.aff) s.aff = clamp(s.aff + eff.aff, 0, 100);
    if (eff.pur) s.pur = clamp(s.pur + eff.pur, -100, 100);
    if (eff.amb) s.amb = clamp(s.amb + eff.amb, 0, 100);
    if (eff.jeal) s.jeal = clamp(s.jeal + eff.jeal, 0, 100);
  }
  recruit(k) {
    const g = this.game, P = g.party, H = HEROINES[k], s = this.d.h[k], key = keyOf(k);
    if (H.goddess || s.rec) return;
    if (!Object.values(this.d.h).some((x) => x.rec)) this.anchor('first_recruit', 'Before the First Companion');
    const data = { key, name: H.full, title: H.title, cls: H.cls, role: H.role, element: H.element, x: H.x, z: H.z, hero: true, heroine: k, app: H.app, req: {}, skills: skills(H.skills), ult: SKILL_MAP.has(H.ult) ? H.ult : 'u_world_tree', story: this.fmt(`${H.full} — ${H.surface}.`) };
    COMPANIONS[key] = data; P.d.heroes = P.d.heroes || [];
    if (!P.d.heroes.some((h) => h.key === key)) P.d.heroes.push(data);
    P.d.recruited[key] = P.d.recruited[key] || { bond: 0, bondXp: 0 };
    s.rec = true; s.lastSeen = this.d.clock;
    const n = this.npcs.get(k); if (n) { n.removeMe = true; this.npcs.delete(k); }
    if (P.d.active.length < 3) P.setActive(key, true); else bus.emit('toast', { text: `${H.name} joined your roster — swap her into the party in 👥 Party (P).` });
    this.exp.banner(`${H.icon} ${H.name.toUpperCase()} JOINS YOU`, H.title.toUpperCase(), H.color);
    this.ep(`${H.name} Joins the Party!? ${H.title}`, ARCS.heroine, `${H.full} sets out beside {hero}.`);
    g.audio?.play('levelup'); g.state.save();
  }
  unrecruit(k) {
    const P = this.game.party, key = keyOf(k);
    delete P.d.recruited[key]; P.d.active = P.d.active.filter((x) => x !== key);
    P.d.heroes = (P.d.heroes || []).filter((h) => h.key !== key); P.sync();
  }
  bench(k) { const P = this.game.party; if (P.d.active.includes(keyOf(k))) P.setActive(keyOf(k), false); }

  // ---------------------------------------------------------------------------------------------
  // Dialogue: talk, gifts, questline stages, secret persona, pledge
  stageReady(k) {
    const s = this.d.h[k], St = HEROINES[k].stages[s.stage]; if (!St) return false;
    if (this.creative) return true;
    const n = St.need; return s.aff >= n.aff && (!n.party || s.partyT >= n.party) && (!n.kills || s.kills >= n.kills);
  }
  needText(k) {
    const s = this.d.h[k], St = HEROINES[k].stages[s.stage]; if (!St) return 'Questline complete';
    const n = St.need, isG = k === 'celestia', bits = [`❤ ${Math.floor(s.aff)}/${n.aff}`];
    if (n.party) bits.push(isG ? `🙏 visits ${Math.floor(s.partyT)}/${n.party}` : `⏱ party ${Math.floor(s.partyT)}/${n.party} min`);
    if (n.kills) bits.push(isG ? `⚔ foes slain ${Math.min(s.kills, n.kills)}/${n.kills}` : `⚔ battles together ${s.kills}/${n.kills}`);
    return bits.join(' · ');
  }
  personaReady(k) { const s = this.d.h[k]; return s.stage >= 4 && (s.aff >= 90 || this.creative) && s.pur >= 0; }
  talk(k) {
    const g = this.game, D = g.ui.dialog, H = HEROINES[k], s = this.d.h[k], who = { name: H.full, sub: `${H.title} · ${s.persona ? 'Secret Persona revealed' : H.surface}`, icon: H.icon };
    let text;
    if (!s.met) {
      s.met = true; this.mod(k, { aff: 4 }); text = this.fmt(H.intro);
      this.ep(k === 'celestia' ? 'The Goddess Who Summoned {hero}' : `Encounter! ${H.name}, ${H.title}`, k === 'celestia' ? ARCS.goddess : ARCS.heroine, `{hero} meets ${H.full} at ${H.place}.`);
    } else text = this.fmt(H.talk[Math.floor(Math.random() * H.talk.length)]);
    if (s.boss === 'redeemed') text += `<br><br><i class="muted">${this.fmt(H.redeemLine)}</i>`;
    text += `<br><br><span class="muted" style="font-size:12px">❤ Affection ${Math.floor(s.aff)} · ✦ ${s.pur >= 0 ? 'Purity' : 'Corruption'} ${Math.abs(Math.floor(s.pur))} · ⚑ Ambition ${Math.floor(s.amb)}${s.jeal > 25 ? ` · <b style="color:#ff6080">💢 Jealousy ${Math.floor(s.jeal)}</b>` : ''}</span>`;
    const opts = [], back = () => this.talk(k), cG = g.state.creative;
    if (this.d.clock - s.talkT > 45) opts.push({ label: '💬 Spend time together', cls: 'primary', fn: () => { s.talkT = this.d.clock; this.mod(k, { aff: 3, jeal: -8 }); if (k === 'celestia') s.partyT += 1; s.lastSeen = this.d.clock; bus.emit('toast', { text: `💞 ${H.name}: affection up.` }); back(); } });
    opts.push({ label: '🎁 Give a gift (150 gold)', fn: () => { if (!cG && g.state.progress.gold < 150) { bus.emit('toast', { text: 'A gift costs 150 gold.' }); return; } if (!cG) g.state.progress.gold -= 150; this.mod(k, { aff: 5, pur: 1, jeal: -5 }); g.audio.play('coin'); back(); } });
    if (s.stage < 4) opts.push(this.stageReady(k) ? { label: `📖 Story ${s.stage + 1}/4: ${H.stages[s.stage].title}`, cls: 'gold', fn: () => this.stageScene(k) } : { label: `📖 Story ${s.stage + 1}/4 — ${this.needText(k)}`, disabled: true, fn: () => {} });
    if (!H.goddess && !s.rec && s.boss !== 'lost') opts.push({ label: s.aff >= 10 || cG ? `🤝 Invite ${H.name} to your party` : '🤝 Invite (needs ❤ 10)', disabled: !(s.aff >= 10 || cG), fn: () => { this.recruit(k); g.ui.closeAll(); } });
    if (this.personaReady(k)) opts.push({ label: s.persona ? '🌙 Private moment (Secret Persona)' : '🌙 A private moment… (max trust)', cls: 'gold', fn: () => this.personaScene(k) });
    if (!this.d.pledged.includes(k) && (s.aff >= 80 && s.stage >= 3 || cG) && (!H.goddess || (s.persona && this.meta.loop >= 1) || cG)) opts.push({ label: H.goddess ? '💍 Goddess Romance — pledge your heart' : '💍 Pledge your heart', cls: 'gold', fn: () => this.pledge(k) });
    if (H.goddess) {
      opts.push({ label: this.meta.endings.length || cG ? '⏳ Chrono Regression — return to an earlier moment' : '⏳ Chrono Regression — reach an ending first', disabled: !(this.meta.endings.length || cG), fn: () => this.regressMenu() });
      if (!this.d.route.goddess && (this.d.route.demon === 'usurp' || this.d.route.dragon === 'usurp' || cG)) opts.push({ label: '👑 Divine Usurpation — seize heaven', cls: 'danger', fn: () => { g.ui.closeAll(); this.goddessFight('usurp'); } });
      if (!this.d.route.goddess && s.persona) opts.push({ label: '💔 Reject the goddess\'s loneliness', cls: 'danger', fn: () => { g.ui.closeAll(); this.goddessFight('betrayal'); } });
    }
    if (s.rec) opts.push(this.active(k) ? { label: '⏸ Ask her to wait at camp', fn: () => { this.bench(k); back(); } } : { label: '⚔ Bring her into the active party', fn: () => { g.party.setActive(keyOf(k), true); back(); } });
    D.show(who, text, opts);
  }
  stageScene(k) {
    const g = this.game, H = HEROINES[k], s = this.d.h[k], St = H.stages[s.stage];
    g.ui.dialog.show({ name: H.full, sub: `Story ${s.stage + 1}/4 · ${St.title}`, icon: H.icon }, this.fmt(St.text), St.choices.map((c) => ({ label: c.label, fn: () => {
      this.mod(k, c.eff); s.stage++;
      this.ep(`${H.name}: ${St.title}`, ARCS.heroine, c.label);
      if (s.stage >= 4) bus.emit('toast', { text: `📖 ${H.name}'s questline is complete. At maximum trust, a private moment awaits…`, cls: 'levelup' });
      this.talk(k);
    } })));
  }
  personaScene(k) {
    const H = HEROINES[k], s = this.d.h[k];
    if (!s.persona) { s.persona = true; this.mod(k, { aff: 5, pur: 10, jeal: -30 }); this.ep(`The Other ${H.name}: Secret Persona Revealed`, ARCS.heroine, H.secret); this.exp.banner(`🌙 SECRET PERSONA · ${H.name.toUpperCase()}`, this.fmt(H.secret).toUpperCase(), H.color); }
    this.game.ui.dialog.show({ name: H.name, sub: `Secret Opposite Persona · ${this.fmt(H.secret)}`, icon: '🌙' }, this.fmt(H.secretScene), [{ label: '↩ Back', fn: () => this.talk(k) }]);
  }
  pledge(k, force = false) {
    const g = this.game, H = HEROINES[k];
    const strangers = this.d.pledged.filter((o) => o !== 'celestia' && k !== 'celestia' && this.fam(k, o) < 60);
    if (strangers.length && !force) {
      return g.ui.dialog.show({ name: 'Tree of Fates', sub: 'A dangerous branch', icon: '🌳' }, `${H.name} and ${strangers.map((o) => HEROINES[o].name).join(', ')} barely know each other (familiarity under 60). Pledging now will feel like betrayal — jealousy and corruption will follow.<br><br>Build their familiarity first: party together, fight side by side, and host banquets.`, [
        { label: '💍 Pledge anyway', cls: 'danger', fn: () => this.pledge(k, true) }, { label: '↩ Wait', fn: () => this.talk(k) }]);
    }
    this.d.pledged.push(k); this.mod(k, { aff: 10, pur: 5, jeal: -40 });
    const n = this.d.pledged.length;
    this.ep(n === 1 ? `A Vow to ${H.name}` : `${n} Hearts, One Hero: ${H.name}'s Vow`, ARCS.heroine, `{hero} pledges their heart to ${H.full}.`);
    for (const o of strangers) {
      this.mod(o, { jeal: 60, pur: -35 });
      bus.emit('toast', { text: `💢 ${HEROINES[o].name} heard about your vow to ${H.name}…`, color: '#ff6080' });
      if (o === 'freya') { this.d.h.freya.pur = -80; this.d.flags.freyaBetrayed = true; this.ep('Valkyrie\'s Vow Broken', ARCS.yandere, 'Freya demands a duel to the death.'); }
    }
    g.ui.closeAll();
    this.exp.banner(`💍 VOW TO ${H.name.toUpperCase()}`, n === 1 ? 'LOYAL TO ONE' : n === 2 ? 'LOYAL TO TWO' : 'HAREM ROUTE', H.color);
    this.checkCorruption(true);
  }

  // ---------------------------------------------------------------------------------------------
  // Banquets: raise familiarity between every pair of present heroines
  banquet() {
    const g = this.game, cG = this.creative, F = this.d.flags;
    const guests = CORE8.filter((k) => this.d.h[k].rec && this.d.h[k].boss !== 'active');
    if (guests.length < 2) { bus.emit('toast', { text: 'A banquet needs at least 2 heroines in your roster.' }); return; }
    if ((F.banquetT || -999) > this.d.clock - 90 && !cG) { bus.emit('toast', { text: `🍷 The kitchens need ${Math.ceil(90 - (this.d.clock - F.banquetT))} s to prepare another feast.` }); return; }
    if (!cG && g.state.progress.gold < 500) { bus.emit('toast', { text: 'A banquet costs 500 gold.' }); return; }
    if (!cG) g.state.progress.gold -= 500;
    F.banquetT = this.d.clock;
    for (let i = 0; i < guests.length; i++) for (let j = i + 1; j < guests.length; j++) this.addFam(guests[i], guests[j], 15);
    for (const k of guests) this.mod(k, { aff: 3, jeal: -25, pur: 2 });
    if (!F.reconciled && guests.includes('lilith') && guests.includes('valeria') && this.fam('lilith', 'valeria') >= 60) {
      F.reconciled = true; this.mod('lilith', { pur: 10 }); this.mod('valeria', { pur: 12 });
      this.ep('Holy Knight and Demon Princess Share a Table', ARCS.heroine, 'Valeria and Lilith reconcile — the Church\'s blade and the Abyss\'s heir raise a toast.');
    }
    if (!F.banquetEp) { F.banquetEp = true; this.ep('Banquet of Rivals', ARCS.heroine, `${guests.map((k) => HEROINES[k].name).join(', ')} share one long, awkward, wonderful table.`); }
    g.audio.play('coin'); bus.emit('toast', { text: `🍷 Banquet held! Familiarity +15 between ${guests.length} heroines.`, cls: 'levelup' });
    this.ui.refreshIfOpen();
  }

  // ---------------------------------------------------------------------------------------------
  // Corruption → Yandere boss betrayals (one, two or many at once)
  checkCorruption(now = false) {
    const g = this.game;
    if (!g.player.alive || g.dungeon.active || this.exp.realms.inRealm?.() || this.godEnts.some((e) => e.alive)) return;
    const trig = CORE8.filter((k) => { const s = this.d.h[k]; return s.rec && !s.boss && s.aff >= 50 && s.pur <= -60; });
    if (!trig.length) return;
    if (!now && Math.random() < 0.5) return;
    const group = new Set(trig);
    for (const k of CORE8) { const s = this.d.h[k]; if (s.rec && !s.boss && s.aff >= 50 && s.pur <= -35) group.add(k); }
    this.corrupt([...group]);
  }
  corrupt(list) {
    const g = this.game;
    this.anchor('before_betrayal', 'Before the Yandere Betrayal');
    list.forEach((k, i) => {
      const s = this.d.h[k]; s.boss = 'active'; this.bench(k);
      this.spawnHeroineBoss(k, (i - (list.length - 1) / 2) * 0.9);
    });
    const names = list.map((k) => HEROINES[k].name);
    this.exp.banner(list.length > 1 ? '💔 MULTI-HEROINE YANDERE BETRAYAL' : `💔 ${names[0].toUpperCase()} HAS FALLEN`, list.map((k) => HEROINES[k].boss.name).join(' × ').toUpperCase(), '#ff3060');
    this.ep(list.length > 1 ? `${names.join(' & ')}: The Day Their Smiles Broke` : `${names[0]}'s Smile Breaks — ${HEROINES[list[0]].boss.name}`, ARCS.yandere, list.map((k) => this.fmt(HEROINES[k].bossLine)).join(' '));
    g.ui.dialog.show({ name: names.join(' & '), sub: 'Corrupted Heroine Boss', icon: '💔' }, list.map((k) => `<b style="color:${HEROINES[k].color}">${HEROINES[k].name}:</b> ${this.fmt(HEROINES[k].bossLine)}`).join('<br><br>'), [{ label: '⚔ Face her', cls: 'danger', fn: () => g.ui.closeAll() }]);
    g.state.save();
  }
  spawnHeroineBoss(k, ang = 0) {
    const H = HEROINES[k], g = this.game;
    const def = this.bossDef('hb_' + k, H.boss.name, `${H.name.toUpperCase()} · ${k === 'celestia' ? 'FALLEN GODDESS' : 'CORRUPTED HEROINE'} BOSS`, H.boss.skills, H.boss.transform, k === 'celestia' ? 2 : 1.2);
    const e = this.spawnNear('hb_' + k, def, { kind: 'heroine', k }, 18, ang);
    if (!e) return;
    // she hunts her least-familiar rival in the party, or the hero
    let rival = null, low = 999;
    for (const o of CORE8) { const re = g.party.ents.get(keyOf(o)); if (re?.alive && o !== k && this.fam(k, o) < low) { low = this.fam(k, o); rival = re; } }
    if (rival && k !== 'celestia') e.target = rival;
    this.bossEnts.set(k, e);
    bus.emit('bossIntro', { name: H.boss.name, title: def.title, color: H.color });
    g.fx.pillar(e.pos, 0xff2060, 4, 60, 1.4); g.rig.addShake(0.5); g.audio.play('roar', { pos: e.pos, big: true });
  }
  bossDefeated(k, tag) {
    const g = this.game, H = HEROINES[k], s = this.d.h[k];
    this.bossEnts.delete(k); s.boss = 'defeated';
    this.ep(`Defeat of ${H.boss.name}`, k === 'celestia' ? ARCS.goddess : ARCS.yandere, `{hero} overcomes ${H.name}'s dark form.`);
    const opts = [{ label: '💞 Embrace her (Redeem)', cls: 'gold', fn: () => {
      s.boss = 'redeemed'; s.pur = 25; s.jeal = 0; s.aff = Math.max(s.aff, 60);
      if (!H.goddess && s.rec) { const P = g.party; if (P.d.active.length < 3) P.setActive(keyOf(k), true); }
      if (k === 'lilith') this.d.flags.lilithEmpress = true;
      if (k === 'astrea') this.d.flags.astreaBlack = true;
      if (H.goddess) this.d.route.goddess = this.d.route.goddess || 'reconciled';
      this.ep(`Return from Despair: ${H.name}`, k === 'celestia' ? ARCS.goddess : ARCS.yandere, this.fmt(H.redeemLine));
      g.ui.dialog.show({ name: H.name, sub: 'Redeemed', icon: H.icon }, this.fmt(H.redeemLine), []);
    } }];
    if (tag?.usurp) opts.push({ label: '👑 Take her throne (Divine Usurpation)', cls: 'danger', fn: () => { s.boss = 'usurped'; this.d.flags.godThrone = true; g.player.recalc(false); this.setRoute('goddess', 'usurp'); } });
    else opts.push({ label: '🕊 Let her go', cls: 'danger', fn: () => {
      s.boss = 'lost'; if (s.rec) { s.rec = false; this.unrecruit(k); } this.d.pledged = this.d.pledged.filter((x) => x !== k);
      if (H.goddess) this.setRoute('goddess', 'betrayal');
      this.ep(`Farewell, ${H.name}`, ARCS.yandere, `${H.name} vanishes from this timeline.`); g.ui.closeAll();
    } });
    setTimeout(() => g.ui.dialog.show({ name: H.name, sub: H.boss.name + ' — defeated', icon: '💔' }, `${H.name}'s dark form crumbles. She kneels, trembling, looking up at you.`, opts), 1500);
  }
  goddessFight(kind) {
    const s = this.d.h.celestia;
    if (s.boss === 'active') return;
    this.anchor('before_goddess', 'Before Defying the Goddess');
    s.boss = 'active';
    this.spawnHeroineBoss('celestia');
    const e = this.bossEnts.get('celestia'); if (e) e.fateTag = { kind: 'heroine', k: 'celestia', usurp: kind === 'usurp' };
    this.ep(kind === 'usurp' ? 'Divine Usurpation: {hero} Versus Heaven' : 'The Goddess Weeps', ARCS.goddess, this.fmt(HEROINES.celestia.bossLine));
  }

  // ---------------------------------------------------------------------------------------------
  // Demon King & Dragon Lord confrontations, Four Gods war
  demonDialog(n, prev) {
    const g = this.game, D = g.ui.dialog, R = this.d.route, L = this.d.h.lilith, cG = this.creative;
    const who = { name: 'Demon King Vaelthrax', sub: 'Sovereign of Netheris · Endgame Confrontation', icon: '😈' };
    if (R.demon) return D.show(who, R.demon === 'ally' ? `Son-in-law. Hah! Do not make my daughter cry, ${this.heroName()}.` : 'Only ashes and an echo remain on this throne.', [{ label: '📜 His old decree', fn: () => prev(n) }]);
    const allyOk = cG || (L.rec && L.aff >= 80) || this.d.flags.lilithEmpress;
    const opts = [
      { label: allyOk ? '🤝 Ally with the Demon King & marry Lilith' : '🤝 Ally & marry Lilith (needs Lilith ❤ 80 in your party)', cls: 'gold', disabled: !allyOk, fn: () => { this.anchor('before_demon', 'Before the Demon King'); g.ui.closeAll(); this.setRoute('demon', 'ally'); if (!this.d.pledged.includes('lilith')) this.pledge('lilith', true); } },
      { label: g.player.level >= reqFor(LORE_LEVELS.wb_demonlord) || cG ? `⚔ Slay him as the Hero (Lv ${LORE_LEVELS.wb_demonlord})` : `🔒 Slay him — Demon King Lv ${LORE_LEVELS.wb_demonlord}, needs Lv ${reqFor(LORE_LEVELS.wb_demonlord)} (50%)`, cls: 'danger', disabled: !(g.player.level >= reqFor(LORE_LEVELS.wb_demonlord) || cG), fn: () => {
        this.anchor('before_demon', 'Before the Demon King'); g.ui.closeAll();
        const e = g.bosses.summonWorldBoss('wb_demonlord'); if (e) e.fateTag = { kind: 'demon' };
        this.ep('The Demon King\'s Throne Room', ARCS.demon, '{hero} draws steel against Vaelthrax.');
      } },
      { label: '📜 Hear his decree', fn: () => prev(n) },
    ];
    D.show(who, `So the summoned hero ${this.heroName()} stands before my throne.${L.met ? ` My daughter Lilith speaks of you… ${L.aff >= 60 ? 'far too often' : 'with contempt'}.` : ''}<br><br>Choose: kneel beside my bloodline, or try to take my head — and perhaps my <b>Demon Core</b> with it.`, opts);
  }
  dragonDialog(orig) {
    const g = this.game, D = g.ui.dialog, R = this.d.route, A = this.d.h.astrea, cG = this.creative;
    const who = { name: 'Aethelgard, the Eternal Dragon Lord', sub: 'Endgame Confrontation', icon: '🐉' };
    const gift = this.heirloomOpt();
    if (R.dragon) return D.show(who, R.dragon === 'ally' ? `My daughter chose you, ${this.heroName()}. ${R.gods ? 'The gods have answered.' : 'The Four Gods will not forgive this.'}` : 'Only the wind remembers the Dragon Lord now.', [...(R.dragon === 'ally' && gift ? [gift] : []), { label: '📜 Ancient counsel', fn: () => orig() }]);
    const allyOk = cG || (A.rec && A.aff >= 80) || this.d.flags.astreaBlack;
    D.show(who, `Little ${this.heroName()}. ${A.met ? `Astrea ${A.aff >= 60 ? 'will not stop talking about you — in private' : 'finds you tolerable'}.` : 'My daughter Astrea waits on the archipelago.'}<br><br>Stand with my bloodline and the Four Gods will descend to end us both. Or raise your blade against me — and claim the <b>Dragon Core</b> if you can.`, [
      { label: allyOk ? '🐉 Ally with the Dragon Lord & marry Astrea' : '🐉 Ally & marry Astrea (needs Astrea ❤ 80 in your party)', cls: 'gold', disabled: !allyOk, fn: () => {
        this.anchor('before_dragon', 'Before the Dragon Lord'); g.ui.closeAll(); this.setRoute('dragon', 'ally'); if (!this.d.pledged.includes('astrea')) this.pledge('astrea', true);
        setTimeout(() => this.startGods(), 2500);
      } },
      { label: g.player.level >= reqFor(LORE_LEVELS.fate_dragonlord) || cG ? `⚔ Slay the Dragon Lord (Lv ${LORE_LEVELS.fate_dragonlord})` : `🔒 Slay him — Dragon Lord Lv ${LORE_LEVELS.fate_dragonlord}, needs Lv ${reqFor(LORE_LEVELS.fate_dragonlord)} (50%)`, cls: 'danger', disabled: !(g.player.level >= reqFor(LORE_LEVELS.fate_dragonlord) || cG), fn: () => {
        this.anchor('before_dragon', 'Before the Dragon Lord'); g.ui.closeAll();
        const def = this.bossDef('fate_dragonlord', 'Aethelgard, the Eternal Dragon Lord', 'PRIMORDIAL ASTRAL DRAGON · FATE BOSS', [['lightning:beam:colossal', 'holy:meteor:multicast'], ['holy:nova:colossal', 'lightning:chain:multicast'], ['u_starlight_cascade', 'u_ragnarok', 'u_frost_dragon']], 'holy', 6, 1.6);
        def.phaseNames = ['Astral Wings', 'Sky-Splitting Roar', 'Primordial Form'];
        const e = this.spawnNear('dragon', def, { kind: 'dragon' }, 30); if (e) bus.emit('bossIntro', { name: def.name, title: def.title, color: '#9ae8ff' });
        this.ep('Wings Over the Sea of Clouds: {hero} vs. the Dragon Lord', ARCS.dragon);
      } },
      ...(gift ? [gift] : []),
      { label: '📜 Ancient counsel', fn: () => orig() },
    ]);
  }
  // Path A — trust: Astrea ❤ DRAGON_TRUST in your party. The same unique artifact a victory over him grants (Path B).
  heirloomOpt() {
    const g = this.game, A = this.d.h.astrea, Ar = this.exp.artifacts;
    if (!Ar || Ar.d.owned.includes(HEIRLOOM) || ['hero', 'usurp'].includes(this.d.route.dragon)) return null;
    const ok = this.creative || (A.rec && A.aff >= DRAGON_TRUST);
    return { label: ok ? '💠 Receive the Dragon Lord\'s Heirloom (he trusts you)' : `🔒 Dragon Lord's Heirloom — his trust: Astrea ❤ ${Math.floor(A.aff)}/${DRAGON_TRUST}${A.rec ? '' : ', recruit her'}`, cls: 'gold', disabled: !ok,
      fn: () => { g.ui.closeAll(); if (Ar.onSource('fate', 'dragon')) { this.d.flags.dragonGift = true; this.ep('The Dragon Lord\'s Heirloom', ARCS.dragon, 'Aethelgard entrusts {hero} with a relic of his hoard — no blood spilled.'); } } };
  }
  // ---- Task 6.1 · Trial of the Four Gods (Divine Pantheon). Open to every hero on every route; no story consequences.
  trialDialog() {
    const g = this.game, U = this.exp.unlocks, c = g.player.profile.classId, n = U?.godsSlain(c) || 0;
    const busy = this.trial || this.d.flags.gods;
    g.ui.dialog.show({ name: 'Trial of the Four Gods', sub: 'Divine Pantheon · ✦✦✦ Eternal', icon: '⚡' },
      `Solaria, Kragmor, Sylvaine and Morthis will test you themselves — ${g.edition?.key === 'mobile' ? 'one at a time' : 'two at a time'}, until all four fall or you do.<br><br>As a <b>${g.player.cls?.name || c}</b> you have defeated <b>${n}/4</b> of them. Defeating all four as one class is required for <b>Tier 6</b> evolution. The Dragon Lord is optional.<br><span class="muted">Leaving the Pantheon or falling ends the trial; gods already defeated stay recorded.</span>`,
      [{ label: busy ? 'The gods are already here' : '⚡ Begin the Trial', cls: 'danger', disabled: !!busy, fn: () => { g.ui.closeAll(); this.startTrial(); } }]);
  }
  startTrial() {
    const g = this.game; if (this.trial || this.d.flags.gods) return;
    this.trial = { slain: [], at: g.player.pos.clone() }; this.trialEnts = [];
    this.exp.banner('⚡ TRIAL OF THE FOUR GODS ⚡', 'SOLARIA · KRAGMOR · SYLVAINE · MORTHIS', '#ffd36a'); g.rig.addShake(0.6);
    this.spawnTrialWave();
  }
  spawnTrialWave() {
    const T = this.trial; if (!T) return;
    const pend = FOUR_GODS.filter((x) => !T.slain.includes(x.key)).slice(0, this.game.edition?.key === 'mobile' ? 1 : 2);
    this.trialEnts = pend.map((x, i) => {
      const def = this.bossDef('fate_' + x.key, x.name, x.title, x.skills, x.el, 2, 1); def.phaseNames = ['Divine Descent', 'Wrath of Heaven'];
      const e = this.spawnNear(x.key, def, { kind: 'godTrial', key: x.key }, 22, i ? 0.8 : -0.8);
      if (e) bus.emit('bossIntro', { name: x.name, title: x.title, color: '#ffd36a' });
      return e;
    }).filter(Boolean);
  }
  endTrial(won) {
    for (const e of this.trialEnts || []) if (e.alive) { e.alive = false; e.removeMe = true; }
    this.trial = null; this.trialEnts = [];
    if (won) { this.d.flags.godTrial = (this.d.flags.godTrial || 0) + 1; this.exp.banner('✦ THE PANTHEON BOWS ✦', 'ALL FOUR WORLD GODS DEFEATED', '#ffd36a'); this.ep('Trial of the Four Gods: {hero} Stands Above Heaven', ARCS.gods); }
    else bus.emit('toast', { text: '⚡ The gods withdraw. Defeated gods stay recorded — return to the Pantheon to finish the trial.', color: '#ffd36a' });
    this.game.state.save();
  }
  startGods() {
    const g = this.game;
    this.anchor('before_gods', 'Before the Four Gods');
    this.d.flags.gods = { wave: 0, slain: [], arts: this.exp.artifacts?.d.owned.length || 0 };   // artifacts carried INTO the battle
    this.exp.banner('⚡ THE FOUR GODS DESCEND ⚡', 'SOLARIA · KRAGMOR · SYLVAINE · MORTHIS', '#ffd36a');
    this.ep('The Pantheon Falls Upon Astraea', ARCS.gods, 'For siding with the Dragon Lord, the Four World Gods descend to erase {hero}.');
    g.rig.addShake(0.8); this.spawnGodWave();
  }
  spawnGodWave() {
    const G = this.d.flags.gods; if (!G) return;
    const pend = FOUR_GODS.filter((x) => !G.slain.includes(x.key)).slice(0, this.game.edition?.key === 'mobile' ? 1 : 2);   // Mobile Lite: one god at a time
    this.godEnts = pend.map((x, i) => {
      const def = this.bossDef('fate_' + x.key, x.name, x.title, x.skills, x.el, 2, 1);
      def.phaseNames = ['Divine Descent', 'Wrath of Heaven'];
      const e = this.spawnNear(x.key, def, { kind: 'god', key: x.key }, 26, i ? 0.8 : -0.8);
      if (e) bus.emit('bossIntro', { name: x.name, title: x.title, color: '#ffd36a' });
      return e;
    }).filter(Boolean);
  }
  resolveGods() {
    const g = this.game, M = this.d.h.morgana, arts = this.d.flags.gods?.arts ?? 0;
    const ok = this.creative || (M.rec && M.aff >= 70 && M.stage >= 3 && arts >= 3);
    this.d.flags.gods = null; this.godEnts = [];
    if (ok) {
      this.setRoute('gods', 'survival');
      this.exp.banner('🌍 WORLD SURVIVAL', 'MORGANA\'S SEAL AND THE ARTIFACTS CONTAIN THE MANA SURGE', '#9a7aff');
    } else {
      this.d.flags.worldBroken = true; this.setRoute('gods', 'destruction');
      this.exp.banner('☄ WORLD DESTRUCTION', 'THE MANA SURGE TEARS ASTRAEA APART', '#ff3040');
      g.rig.addShake(1.2); g.fx.slowMo(0.3, 1.5);
      bus.emit('toast', { text: `Morgana (❤70, story 3/4, in your roster) and 3+ artifacts (you have ${arts}) could have sealed the surge. Celestia can rewind time.`, color: '#ff8080' });
    }
  }
  coreChoice(kind) {
    const g = this.game, isD = kind === 'demon';
    setTimeout(() => g.ui.dialog.show({ name: isD ? 'The Demon Core' : 'The Dragon Core', sub: 'A pulsing heart of power', icon: isD ? '🩸' : '💠' },
      `The ${isD ? 'Demon King' : 'Dragon Lord'} falls. His core floats before you, whispering your name — ${this.heroName()}.`, [
        { label: '✨ Seal it — remain the Hero', cls: 'gold', fn: () => { g.ui.closeAll(); this.setRoute(kind, 'hero'); } },
        { label: isD ? '🩸 Absorb it — become the New Demon King' : '💠 Absorb it — become the Dragon Sovereign', cls: 'danger', fn: () => { g.ui.closeAll(); this.d.flags[isD ? 'demonCore' : 'dragonCore'] = true; g.player.recalc(false); this.setRoute(kind, 'usurp'); } },
      ]), 1500);
  }
  setRoute(kind, val) {
    const g = this.game;
    this.d.route[kind] = val;
    const R = REACTIONS[`${kind}_${val}`] || {}, lines = [];
    for (const [k, [a, p, line]] of Object.entries(R)) { const s = this.d.h[k]; if (!s.met && !s.rec) continue; this.mod(k, { aff: a, pur: p }); lines.push(`<b style="color:${HEROINES[k].color}">${HEROINES[k].icon} ${HEROINES[k].name}</b> <span class="muted">(❤${a >= 0 ? '+' : ''}${a})</span> — ${this.fmt(line)}`); }
    const T = { demon_ally: ['The Demon King\'s Son-in-Law', ARCS.demon], demon_hero: ['The Hero Who Slew the Demon King', ARCS.demon], demon_usurp: ['Rise of the New Demon King, {hero}', ARCS.demon], dragon_ally: ['Pact of the Dragon Bride', ARCS.dragon], dragon_hero: ['Dragonslayer', ARCS.dragon], dragon_usurp: ['The Dragon Sovereign Ascends', ARCS.dragon], gods_survival: ['The World That Refused to Die', ARCS.gods], gods_destruction: ['Requiem for Astraea', ARCS.gods], goddess_romance: ['A Goddess in Love', ARCS.goddess], goddess_betrayal: ['The Goddess Who Was Left Behind', ARCS.goddess], goddess_usurp: ['{hero}, the New God', ARCS.goddess] }[`${kind}_${val}`];
    if (T) this.ep(T[0], T[1]);
    this.exp.banner(`🌳 FATE: ${this.fmt(T?.[0] || val).toUpperCase()}`, 'A NEW BRANCH ON THE TREE OF FATES', '#7affc8');
    if (lines.length) setTimeout(() => g.ui.dialog.show({ name: 'Heroine Reactions', sub: this.fmt(T?.[0] || ''), icon: '💞' }, lines.join('<br><br>'), []), 400);
    this.checkCorruption(true); g.state.save();
  }

  // ---------------------------------------------------------------------------------------------
  onKill(e) {
    const T = e.fateTag;
    if (T?.kind === 'heroine') { setTimeout(() => { e.removeMe = true; }, 4000); return this.bossDefeated(T.k, T); }   // her dark shell fades away
    if (T?.kind === 'godTrial') {
      const X = this.trial; if (!X) return;
      X.slain.push(T.key);
      if (X.slain.length >= 4) setTimeout(() => this.endTrial(true), 1500);
      else if (!this.trialEnts.some((x) => x.alive && x !== e)) setTimeout(() => this.spawnTrialWave(), 3000);
      return;
    }
    if (T?.kind === 'god') {
      const G = this.d.flags.gods; if (!G) return;
      G.slain.push(T.key); this.ep(`Fall of ${ENEMY_TYPES[T.key].name}`, ARCS.gods);
      if (G.slain.length >= 4) this.resolveGods(); else if (!this.godEnts.some((x) => x.alive && x !== e)) setTimeout(() => this.spawnGodWave(), 3000);
      return;
    }
    if (T?.kind === 'dragon' && !this.d.route.dragon) return this.coreChoice('dragon');
    if ((T?.kind === 'demon' || e.worldBoss?.id === 'wb_demonlord') && !this.d.route.demon && e.lastHitBy?.team === 'player') return this.coreChoice('demon');
    if (e.lastHitBy?.team !== 'player') return;
    if (e.worldBoss && !T && !this.d.flags['wb_' + e.worldBoss.id]) { this.d.flags['wb_' + e.worldBoss.id] = true; this.ep(`Clash with ${e.name}`, 'Adventure Arc'); }
    const act = CORE8.filter((k) => this.active(k));
    for (const k of act) { const s = this.d.h[k]; s.kills++; this.mod(k, { aff: 0.12 }); }
    for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) this.addFam(act[i], act[j], 0.3);
    if (!e.isBoss) this.d.h.celestia.kills++;
  }
  onCast(sk) {
    const E = this.d.h.elara;
    if (!sk || !['void', 'chaos', 'blood'].includes(sk.element) || !E.met || E.boss) return;
    this.d.flags.forbidden = (this.d.flags.forbidden || 0) + 1;
    this.mod('elara', { pur: E.rec ? -1.5 : -0.5 });
    if (this.d.flags.forbidden === 1 || this.d.flags.forbidden % 25 === 0) bus.emit('toast', { text: '🌿 Elara flinches — forbidden magic wounds the World Tree.', color: '#a0ff60' });
  }

  // ---------------------------------------------------------------------------------------------
  // 10-second simulation tick: party time, familiarity, jealousy, neglect, corruption
  simulate() {
    const g = this.game, H = this.d.h, act = CORE8.filter((k) => this.active(k)), C = this.d.clock, F = this.d.flags;
    for (const k of act) { const s = H[k]; s.partyT += 10 / 60; this.mod(k, { aff: 0.35 }); s.lastSeen = C; }
    for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) this.addFam(act[i], act[j], 0.6);
    for (const k of CORE8) {
      const s = H[k]; if (!s.rec || s.boss === 'active') continue;
      const sens = HEROINES[k].jealousy; let press = 0;
      for (const r of act) if (r !== k && this.fam(k, r) < 40) press += this.active(k) ? 0.25 : 0.6;
      for (const r of this.d.pledged) if (r !== k && r !== 'celestia' && !this.d.pledged.includes(k) && this.fam(k, r) < 60 && s.aff >= 60) press += 0.3;
      if (s.aff >= 50) s.jeal += press * sens;
      if (!this.active(k) && s.aff >= 60 && C - s.lastSeen > 480) s.jeal += 0.4 * sens;   // neglect
      if (k === 'valeria' && !F.reconciled && (act.includes('lilith') || this.d.pledged.includes('lilith')) && this.fam('valeria', 'lilith') < 60) { s.jeal += 0.6; if (act.includes('valeria') && act.includes('lilith')) s.pur -= 0.8; }
      s.jeal -= this.active(k) && press === 0 ? 1.5 : 0.2;
      s.jeal = clamp(s.jeal, 0, 100);
      if (s.jeal > 60) s.pur -= 0.6 * sens; else if (s.jeal < 20 && s.pur < 40) s.pur += 0.25;
      if (k === 'morgana' && s.aff >= 95 && s.pur < 10) s.pur -= 0.3;
      s.pur = clamp(s.pur, -100, 100);
      if (s.pur < 0 && s.warned < 1) { s.warned = 1; bus.emit('toast', { text: `💢 ${HEROINES[k].name}'s smile looks strained lately…`, color: '#ff8090' }); }
      if (s.pur < -30 && s.warned < 2) { s.warned = 2; bus.emit('toast', { text: `⚠ ${HEROINES[k].name} is close to breaking. Spend time with her, or host a banquet to build familiarity.`, color: '#ff4060' }); this.ep(`${HEROINES[k].name}'s Ominous Smile`, ARCS.yandere); }
      if (s.pur > 10 && s.warned) s.warned = 0;
    }
    // milestones for the Episode Log
    const lv = g.player.level;
    for (const m of [5, 10, 25, 50, 100]) if (lv >= m && !F['lv' + m]) { F['lv' + m] = true; this.ep({ 5: 'My Status Screen Is Finally Growing!?', 10: 'From Zero to Adventurer: Level 10', 25: 'The Rumors of {hero} Reach the Capital', 50: 'Half a Hundred Levels of Legend', 100: 'Level 100: Beyond Mortal Limits' }[m], 'Adventure Arc'); }
    // heroine bosses that wandered off or despawned come back for you
    for (const [k, e] of this.bossEnts) if (!e.alive || e.removeMe) { if (!e.alive && e.hp <= 0) continue; this.bossEnts.delete(k); }
    for (const k of HEROINE_KEYS) if (H[k].boss === 'active' && !this.bossEnts.has(k) && g.player.alive && !g.dungeon.active && Math.random() < 0.3) { this.spawnHeroineBoss(k); bus.emit('toast', { text: `💔 ${HEROINES[k].name} found you again…`, color: '#ff3060' }); }
    if (F.gods && !this.godEnts.some((e) => e.alive && !e.removeMe) && g.player.alive && Math.random() < 0.3) this.spawnGodWave();
    this.checkCorruption();
    this.discover();
  }
  update(dt) {
    const g = this.game;
    if (this.trial && (!g.player.alive || g.player.pos.distanceTo(this.trial.at) > 160)) this.endTrial(false);   // Task 6.1: fall or leave → the gods withdraw
    if (g.mode !== 'play') return;
    this.d.clock += dt;
    if (!this.meta.epN) { this.ep('I Was Summoned to Another World as {hero}!?', ARCS.summon, `{hero} awakens in Astraea, drawn across the void by the Summoning Goddess.`); this.anchor('summon', 'Summoning Day'); }
    this.t -= dt; if (this.t <= 0) { this.t = 1; this.updateNpcs(); if (++this.tick % 10 === 0) this.simulate(); }
    if (this.d.flags.worldBroken) g.renderer.scene.fog?.color.lerp(_red, 0.35);
  }

  // ---------------------------------------------------------------------------------------------
  // Anime Episode Log
  ep(title, arc, desc = '') {
    const M = this.meta; M.epN = (M.epN || 0) + 1;
    // titles keep the {hero} placeholder so a renamed protagonist shows up across the whole log
    const e = { n: M.epN, loop: M.loop, arc: arc || ARCS.summon, title: String(title), desc: String(desc), lv: this.game.player.level, at: Date.now() };
    M.episodes.push(e); if (M.episodes.length > 300) M.episodes.shift();
    if (M.epN > 1) bus.emit('toast', { text: `📺 Episode ${e.n}: 「${this.fmt(e.title)}」`, color: '#ff9ad0' });
    this.discover();
    this.ui?.refreshIfOpen();
  }

  // ---------------------------------------------------------------------------------------------
  // Tree of Fates nodes. on = reached in this timeline; discovered = reached in ANY timeline.
  nodes() {
    const H = this.d.h, R = this.d.route, P = this.d.pledged, M = this.meta, out = [];
    out.push({ id: 'origin', g: 'origin', label: 'Summoned to Astraea', on: true, hint: '' });
    for (const k of HEROINE_KEYS) {
      const s = H[k], X = HEROINES[k];
      out.push({ id: `${k}:met`, g: k, label: `Meet ${X.name}`, on: s.met, hint: X.place });
      out.push({ id: `${k}:story`, g: k, label: 'Backstory complete', on: s.stage >= 4, hint: '4-part questline' });
      out.push({ id: `${k}:persona`, g: k, label: `Secret: ${this.fmt(X.secret).split(' ').slice(0, 4).join(' ')}…`, on: s.persona, hint: 'Max trust · private scene' });
      out.push({ id: `${k}:boss`, g: k, label: X.boss.name.split(', ')[1] || X.boss.name, on: !!s.boss, hint: 'Corruption / betrayal' });
      out.push({ id: `${k}:redeem`, g: k, label: 'Redeemed', on: s.boss === 'redeemed', hint: 'Defeat & embrace her dark form' });
      out.push({ id: `${k}:pledge`, g: k, label: X.goddess ? 'Goddess Romance' : 'Pledged', on: P.includes(k), hint: X.goddess ? 'Persona + a regression loop' : '❤ 80 · story 3/4' });
    }
    const add = (id, g, label, on, hint) => out.push({ id, g, label, on, hint });
    add('demon:ally', 'demon', 'Ally & Marry Lilith', R.demon === 'ally', 'Lilith ❤80'); add('demon:hero', 'demon', 'Slay as Hero', R.demon === 'hero', 'Demon King Lv 820 · needs Lv 410'); add('demon:usurp', 'demon', 'New Demon King', R.demon === 'usurp', 'Absorb the core');
    add('dragon:ally', 'dragon', 'Ally & Marry Astrea', R.dragon === 'ally', 'Astrea ❤80'); add('dragon:hero', 'dragon', 'Dragonslayer', R.dragon === 'hero', 'Dragon Lord Lv 960 · needs Lv 480'); add('dragon:usurp', 'dragon', 'Dragon Sovereign', R.dragon === 'usurp', 'Absorb the core');
    add('gods:survival', 'gods', 'World Survival', R.gods === 'survival', 'Morgana + 3 artifacts'); add('gods:destruction', 'gods', 'World Destruction', R.gods === 'destruction', 'Overwhelming power');
    add('goddess:romance', 'goddess', 'Goddess Romance', R.goddess === 'romance' || P.includes('celestia'), 'Loop ≥1'); add('goddess:betrayal', 'goddess', 'Goddess Betrayal', R.goddess === 'betrayal', 'Reject her'); add('goddess:usurp', 'goddess', 'Divine Usurpation', R.goddess === 'usurp', 'Absorb a core first');
    const core = P.filter((k) => k !== 'celestia').length;
    add('romance:one', 'romance', 'Loyal to One', core === 1, '1 pledge'); add('romance:two', 'romance', 'Loyal to Two', core === 2, '2 pledges who accept each other'); add('romance:harem', 'romance', 'Harem', core >= 3, '3+ pledges, all familiar');
    add('loop:1', 'loop', 'First Regression', M.loop >= 1, 'Reach an ending'); add('loop:3', 'loop', 'Third Loop', M.loop >= 3, 'Keep returning');
    for (const e of M.endings) add('end:' + e.id, 'ending', e.title, true, '');
    return out;
  }
  discover() { for (const n of this.nodes()) if (n.on && !this.meta.discovered[n.id]) this.meta.discovered[n.id] = this.meta.loop + 1; }

  // ---------------------------------------------------------------------------------------------
  // Endings & composite epilogue
  canConclude() {
    const R = this.d.route;
    return this.creative || !!(R.demon || R.dragon || R.gods || R.goddess) || (this.d.pledged.length && this.game.player.level >= 20) || HEROINE_KEYS.some((k) => this.d.h[k].boss === 'lost');
  }
  epilogue() {
    const g = this.game, R = this.d.route, H = this.d.h, P = this.d.pledged, n = this.heroName(), K = g.kingdom;
    const title = R.goddess === 'usurp' ? 'The New God of Astraea' : R.demon === 'usurp' && R.dragon === 'usurp' ? 'Sovereign of Demons and Dragons' : R.demon === 'usurp' ? 'The New Demon King' : R.dragon === 'usurp' ? 'The Dragon Sovereign'
      : R.gods === 'destruction' ? 'The World-Ender' : R.gods === 'survival' ? 'Savior Who Defied the Four Gods' : R.goddess === 'betrayal' ? 'The Heretic Who Turned from Heaven' : (R.demon === 'hero' || R.dragon === 'hero') ? 'Hero of Legend'
      : R.demon === 'ally' ? 'Prince Consort of the Demon Realm' : R.dragon === 'ally' ? 'Consort of the Dragon Throne' : R.goddess === 'romance' || P.includes('celestia') ? 'Consort of the Goddess'
      : K?.founded ? `Sovereign of ${K.d.name}` : 'The Wandering Otherworlder';
    const core = P.filter((k) => k !== 'celestia'), allOk = core.every((a) => core.every((b) => a === b || this.fam(a, b) >= 60));
    const romance = !core.length ? 'Solitary Path' : core.length === 1 ? `Loyal to One — ${HEROINES[core[0]].name}` : core.length === 2 ? `Loyal to Two — ${core.map((k) => HEROINES[k].name).join(' & ')}${allOk ? '' : ' (an uneasy truce)'}` : `${allOk ? 'Harem' : 'Fractured Harem'} — ${core.map((k) => HEROINES[k].name).join(', ')}`;
    const ruined = R.gods === 'destruction';
    const kingdoms = [
      ['Aurelia', ruined ? 'lies in ashes beneath a torn sky.' : H.seraphina.boss === 'lost' ? 'marches under the banners of a Tyrant Empress who never forgave you.' : P.includes('seraphina') ? `crowns Seraphina queen, with ${n} at her side.` : 'endures under King Aldric\'s careful peace.'],
      ['Sylvanor', ruined ? 'is a forest of glass and cinders.' : H.elara.boss === 'lost' ? 'is strangled by a cursed World Tree.' : H.elara.persona ? 'blooms — and its princess now hunts dragons for fun.' : 'sings quietly beneath the World Tree.'],
      ['Valkorath', ruined ? 'forges fall silent forever.' : H.freya.boss === 'lost' ? 'mourns a princess who died for a broken vow.' : P.includes('freya') ? 'toasts the union of its princess with a 300-cask feast.' : 'hammers on, loud and proud.'],
      ['Netheris', R.demon === 'ally' ? `is bound to the hero by Lilith's marriage.` : R.demon === 'usurp' ? `kneels before its new Demon King, ${n}.` : R.demon === 'hero' ? 'is leaderless, its legions scattered.' : 'still waits beneath the Blood Moon.'],
      ['The Frontier', K?.founded ? `thrives as ${K.d.name}${H.valeria.boss === 'lost' ? ', haunted by a fallen seraphim' : ''}.` : H.valeria.persona ? 'is patrolled by a knight who sneaks out for street food.' : 'remains unclaimed and wild.'],
    ];
    const fateOf = (k) => {
      const s = H[k], X = HEROINES[k];
      if (!s.met) return 'never crossed your path in this timeline.';
      if (s.boss === 'usurped') return 'lost her throne of heaven to you, and watches every timeline in silence.';
      if (s.boss === 'lost') return `was lost as ${X.boss.name}.`;
      if (s.boss === 'active') return `still hunts you as ${X.boss.name}.`;
      if (P.includes(k)) return `${X.goddess ? 'stepped down from heaven to share eternity' : 'shares your life'}${s.persona ? ` — and only you know she is secretly ${this.fmt(X.secret).toLowerCase()}` : ''}.`;
      if (s.boss === 'redeemed') return `returned from her dark form and stays close, ${s.aff >= 70 ? 'hopelessly in love' : 'wary but loyal'}.`;
      if (s.aff >= 70) return 'remains a cherished companion, heart unspoken.';
      if (s.rec) return 'fought beside you, then returned to her people.';
      return 'remembers you as a passing legend.';
    };
    const id = `${title.replace(/\W+/g, '_').toLowerCase()}__${core.length}`;
    return { id, title, romance, ruined, kingdoms, heroines: HEROINE_KEYS.map((k) => [k, fateOf(k)]), name: n };
  }
  conclude() {
    const E = this.epilogue(), M = this.meta;
    if (!M.endings.some((e) => e.id === E.id && e.loop === M.loop)) M.endings.push({ id: E.id, title: E.title, romance: E.romance, loop: M.loop, at: Date.now() });
    this.ep(`Final Episode: ${E.title}`, ARCS.finale, E.romance);
    this.exp.banner(`🎬 ENDING · ${E.title.toUpperCase()}`, E.romance.toUpperCase(), '#ffd36a');
    this.discover(); this.game.state.save();
    return E;
  }

  // ---------------------------------------------------------------------------------------------
  // Chrono Regression via Celestia: return to a timeline anchor, keep all discoveries.
  anchor(id, label) {
    const core = {}; for (const f of CORE_FIELDS) core[f] = this.d[f];
    const p = this.game.player.pos;
    this.meta.anchors[id] = { id, label, loop: this.meta.loop, at: Date.now(), pos: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)], state: JSON.stringify(core), royal: this.exp.royal?.snapshot() };
  }
  regressMenu() {
    const g = this.game, A = Object.values(this.meta.anchors).sort((a, b) => a.at - b.at);
    g.ui.dialog.show({ name: 'Celestia', sub: 'Chrono Regression · Return to the Past', icon: '⏳' }, this.fmt(`Choose a moment on your timeline, {hero}. Your strength, items and every discovery on the Tree of Fates will cross over with you. Their hearts, however, will forget.`),
      A.map((a) => ({ label: `⏳ ${a.label}`, fn: () => this.regress(a.id) })));
  }
  regress(id) {
    const g = this.game, A = this.meta.anchors[id]; if (!A) return;
    g.ui.closeAll(); this.discover();
    for (const e of [...this.bossEnts.values(), ...this.godEnts]) if (e) { e.alive = false; e.removeMe = true; }
    this.bossEnts.clear(); this.godEnts = [];
    for (const n of this.npcs.values()) n.removeMe = true; this.npcs.clear();
    const core = JSON.parse(A.state), wasRec = CORE8.filter((k) => this.d.h[k].rec);
    for (const f of CORE_FIELDS) this.d[f] = core[f];
    for (const k of HEROINE_KEYS) this.d.h[k] = Object.assign(freshHeroine(), this.d.h[k] || {});
    for (const k of wasRec) if (!this.d.h[k].rec) this.unrecruit(k);
    this.exp.royal?.rewind(A);
    for (const k of CORE8) if (this.d.h[k].rec && !g.party.isRecruited(keyOf(k))) { this.d.h[k].rec = false; this.recruit(k); }
    this.meta.loop++;
    const pl = g.player; pl.pos.set(A.pos[0], A.pos[1] + 0.5, A.pos[2]); pl.vel?.set(0, 0, 0); g.party.teleportAll(pl.pos); g.rig.snapBehind(pl.facing);
    pl.recalc(true);
    if (!this.exp.flash) { this.exp.flash = document.createElement('div'); this.exp.flash.className = 'chrono-flash'; document.body.appendChild(this.exp.flash); }
    this.exp.flash.classList.add('on'); setTimeout(() => this.exp.flash.classList.remove('on'), 1200);
    g.audio?.play('domain', { element: 'time', dur: 2 });
    this.exp.banner(`⏳ CHRONO REGRESSION · LOOP ${this.meta.loop}`, A.label.toUpperCase(), '#9adfff');
    this.ep(`Return by the Goddess's Hand — Loop ${this.meta.loop}`, ARCS.regression, `{hero} wakes again at "${A.label}", remembering every fate.`);
    this.discover(); g.state.save();
  }
}
const _red = new THREE.Color(0.85, 0.25, 0.2);

// ================================================================================================
// UI — Heroines · Bonds Matrix · Tree of Fates · Episode Log · Epilogue & Chrono
// ================================================================================================
export class FateUI extends Window {
  constructor(game, F) {
    super(game, '💞 Heroines & Fates', [['heroines', '💞 Heroines'], ['bonds', '🔗 Bonds'], ['tree', '🌳 Tree of Fates'], ['log', '📺 Anime Episode Log'], ['end', '🎬 Epilogue & ⏳']]);
    this.F = F;
  }
  bar(v, min, max, col, label) { const p = (v - min) / (max - min) * 100; return `<div class="bar fate-bar"><i style="width:${clamp(p, 0, 100)}%;background:${col}"></i><span>${label}</span></div>`; }
  renderBody(B) {
    const F = this.F, d = F.d, M = F.meta;
    this.extra.innerHTML = `<span class="muted">Loop ${M.loop} · ${Object.keys(M.discovered).length} fates discovered · ${M.endings.length} endings</span>`;
    if (this.tab === 'heroines') return this.heroines(B);
    if (this.tab === 'bonds') return this.bonds(B);
    if (this.tab === 'tree') return this.tree(B);
    if (this.tab === 'log') return this.log(B);
    return this.end(B);
    void d;
  }
  heroines(B) {
    const F = this.F, g = this.game;
    B.innerHTML = `<div class="row" style="margin-bottom:8px"><span>✒ Protagonist name:</span><input type="text" maxlength="18" data-name value="${F.heroName().replace(/"/g, '')}" style="flex:1;min-width:120px"><button class="btn small primary" data-setname>Save name</button></div>
      <div class="muted" style="font-size:12px;margin-bottom:6px">Your name is woven into every dialogue, branch, episode and ending. Hidden meters: ❤ Affection · ✦ Purity↔Corruption · ⚑ Ambition · 💢 Jealousy.</div>
      <div class="cards">${HEROINE_KEYS.map((k) => {
        const H = HEROINES[k], s = F.d.h[k], near = F.npcs.has(k) && F.npcs.get(k).pos.distanceTo(g.player.pos) < 8;
        const st = s.boss === 'active' ? '<b style="color:#ff3060">💔 CORRUPTED — BOSS</b>' : s.boss === 'lost' ? '<b style="color:#ff6080">Lost in this timeline</b>' : s.boss === 'redeemed' ? '<b style="color:#7affc8">Redeemed</b>' : s.rec ? (F.active(k) ? '⚔ In party' : '🏕 In roster') : s.met ? 'Met' : 'Unmet';
        const canTalk = s.met && (s.rec || near || g.state.creative || H.goddess) && s.boss !== 'active' && s.boss !== 'lost';
        return `<div class="card" style="border-color:${s.met ? H.color : ''}"><div class="t" style="color:${H.color}">${H.icon} ${s.met ? H.full : H.name}${F.d.pledged.includes(k) ? ' 💍' : ''}</div>
          <div class="s">${H.title} · 📍 ${H.place}<br>${st} · Story ${s.stage}/4</div>
          ${s.met ? this.bar(s.aff, 0, 100, '#ff70a0', `❤ ${Math.floor(s.aff)}`) + this.bar(s.pur, -100, 100, s.pur >= 0 ? '#9adfff' : '#a02040', `✦ ${s.pur >= 0 ? 'Purity' : 'Corruption'} ${Math.abs(Math.floor(s.pur))}`) + this.bar(s.amb, 0, 100, '#ffd36a', `⚑ ${Math.floor(s.amb)}`) + (s.jeal > 1 ? this.bar(s.jeal, 0, 100, '#ff3060', `💢 ${Math.floor(s.jeal)}`) : '') : ''}
          <div class="s">🎭 <b>Surface:</b> ${F.fmt(H.surface)}<br>🌙 <b>Secret:</b> ${s.persona ? F.fmt(H.secret) : '??? (max trust)'}<br>💀 <b>Dark form:</b> ${s.boss || F.meta.discovered[`${k}:boss`] ? H.boss.name : '???'}</div>
          ${s.met && s.stage < 4 ? `<div class="s">Next: ${F.needText(k)}</div>` : ''}
          <div class="row">${canTalk ? `<button class="btn small primary" data-talk="${k}">💬 Talk</button>` : ''}<button class="btn small" data-track="${k}">📍 Track</button></div></div>`;
      }).join('')}</div>`;
    this.on('[data-setname]', 'click', () => { F.setName(B.querySelector('[data-name]').value); this.render(); });
    this.on('[data-talk]', 'click', (n) => { F.talk(n.dataset.talk); });
    this.on('[data-track]', 'click', (n) => { const k = n.dataset.track, e = F.bossEnts.get(k), p = e?.alive ? e.pos : F.spot(k); F.track = { x: p.x, z: p.z }; bus.emit('toast', { text: `📍 Tracking ${HEROINES[k].name} on your minimap.` }); });
  }
  bonds(B) {
    const F = this.F, ks = CORE8, R = 120, cx = 160, cy = 150;
    const pos = ks.map((k, i) => { const a = i / ks.length * Math.PI * 2 - Math.PI / 2; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R]; });
    let lines = '';
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
      const f = F.fam(ks[i], ks[j]), a = F.d.h[ks[i]], b = F.d.h[ks[j]], clash = (a.jeal > 40 || b.jeal > 40) && f < 40 && (a.rec && b.rec);
      if (f < 1 && !clash) continue;
      lines += `<line x1="${pos[i][0]}" y1="${pos[i][1]}" x2="${pos[j][0]}" y2="${pos[j][1]}" stroke="${clash ? '#ff3060' : f >= 60 ? '#7affc8' : '#9a8aff'}" stroke-width="${clash ? 2.5 : 1 + f / 25}" ${clash ? 'stroke-dasharray="5 4"' : ''} opacity="${clash ? 0.95 : 0.35 + f / 160}"/>`;
    }
    const dots = ks.map((k, i) => { const H = HEROINES[k], s = F.d.h[k]; return `<g><circle cx="${pos[i][0]}" cy="${pos[i][1]}" r="17" fill="#1a1430" stroke="${s.met ? H.color : '#444'}" stroke-width="2.5"/><text x="${pos[i][0]}" y="${pos[i][1] + 6}" text-anchor="middle" font-size="16">${H.icon}</text><text x="${pos[i][0]}" y="${pos[i][1] + 32}" text-anchor="middle" font-size="10" fill="${s.met ? H.color : '#777'}">${H.name}</text></g>`; }).join('');
    const table = `<table class="fate-matrix"><tr><th></th>${ks.map((k) => `<th title="${HEROINES[k].name}">${HEROINES[k].icon}</th>`).join('')}</tr>${ks.map((a) => `<tr><th>${HEROINES[a].icon}</th>${ks.map((b) => a === b ? '<td>—</td>' : `<td style="color:${F.fam(a, b) >= 60 ? '#7affc8' : F.fam(a, b) >= 30 ? '#cfc4ff' : '#887'}">${Math.floor(F.fam(a, b))}</td>`).join('')}</tr>`).join('')}</table>`;
    B.innerHTML = `<div class="row" style="align-items:flex-start;gap:12px"><svg viewBox="0 0 320 310" style="width:320px;max-width:100%;flex:none">${lines}${dots}</svg>
      <div style="flex:1;min-width:220px"><div class="h2">Familiarity Matrix</div>${table}
      <div class="muted" style="font-size:12px;margin:6px 0">Green links (60+) = they accept each other — required for <b>Loyal to Two</b> and <b>Harem</b> endings. Red dashed = jealous clash: a heroine with high affection forced to share you with an unfamiliar rival will corrupt into a boss.</div>
      <div class="muted" style="font-size:12px">Raise familiarity by keeping heroines in the active party together, fighting side by side, and hosting banquets.</div>
      <button class="btn gold" data-banquet style="margin-top:8px">🍷 Host a Banquet (500 gold · +15 familiarity for every pair in your roster)</button>
      ${F.d.flags.reconciled ? '<div class="muted" style="margin-top:6px">✝🤝😈 Valeria and Lilith have reconciled.</div>' : ''}</div></div>`;
    this.on('[data-banquet]', 'click', () => F.banquet());
  }
  tree(B) {
    const F = this.F, N = F.nodes(), D = F.meta.discovered, cols = HEROINE_KEYS.length, W = 96, top = 70;
    const byG = (g) => N.filter((n) => n.g === g);
    const node = (n, x, y, color) => {
      const on = n.on, past = !on && D[n.id], lab = on || past ? n.label : '🔒 ???', fill = on ? color : past ? '#23304a' : '#15121f', st = on ? '#fff' : past ? '#6a8acf' : '#3a3450';
      return `<g><rect x="${x - 44}" y="${y - 13}" width="88" height="26" rx="7" fill="${fill}" fill-opacity="${on ? 0.85 : 1}" stroke="${st}" stroke-width="1.2"/><text x="${x}" y="${y + 3}" text-anchor="middle" font-size="8.5" fill="${on ? '#120c1c' : past ? '#9ab8ff' : '#6a6480'}"><title>${(n.hint || '') + (past ? ' · discovered in a past timeline' : '')}</title>${F.fmt(lab).slice(0, 22)}</text></g>`;
    };
    let svg = '', links = '';
    const ox = 50, rootX = ox + (cols - 1) * W / 2;
    svg += `<g><rect x="${rootX - 80}" y="8" width="160" height="28" rx="9" fill="#ffd36a"/><text x="${rootX}" y="27" text-anchor="middle" font-size="11" font-weight="700" fill="#120c1c">✦ ${F.fmt('{hero}').slice(0, 18)} · Summoned ✦</text></g>`;
    HEROINE_KEYS.forEach((k, i) => {
      const x = ox + i * W, H = HEROINES[k];
      links += `<path d="M${rootX} 36 C ${rootX} 52, ${x} 46, ${x} ${top - 13}" stroke="${H.color}" stroke-opacity=".5" fill="none"/>`;
      byG(k).forEach((n, j) => { const y = top + j * 34; if (j) links += `<line x1="${x}" y1="${y - 21}" x2="${x}" y2="${y - 13}" stroke="${n.on ? H.color : '#3a3450'}"/>`; svg += node(n, x, y, H.color); });
    });
    // jealousy / compatibility arcs between heroine columns
    for (let i = 0; i < CORE8.length; i++) for (let j = i + 1; j < CORE8.length; j++) {
      const a = CORE8[i], b = CORE8[j], f = F.fam(a, b), sa = F.d.h[a], sb = F.d.h[b], clash = sa.rec && sb.rec && f < 40 && (sa.jeal > 40 || sb.jeal > 40);
      if (f < 60 && !clash) continue;
      const x1 = ox + HEROINE_KEYS.indexOf(a) * W, x2 = ox + HEROINE_KEYS.indexOf(b) * W, y = top + 6 * 34 - 8;
      links += `<path d="M${x1} ${y} Q ${(x1 + x2) / 2} ${y + 28 + Math.abs(x2 - x1) / 8} ${x2} ${y}" fill="none" stroke="${clash ? '#ff3060' : '#7affc8'}" stroke-width="1.6" ${clash ? 'stroke-dasharray="4 3"' : ''}/>`;
    }
    const groups = [['demon', '😈 Demon King', '#c060ff'], ['dragon', '🐉 Dragon Lord', '#9ae8ff'], ['gods', '⚡ Four Gods', '#ffd36a'], ['goddess', '✨ Celestia', '#ffffff'], ['romance', '💍 Romance', '#ff70a0'], ['academy', '🏫 Academy', '#7ab8ff'], ['loop', '⏳ Regression', '#9adfff'], ['ending', '🎬 Endings', '#ffb060']];
    const y0 = top + 6 * 34 + 56, gw = (cols * W) / groups.length;
    groups.forEach(([gk, label, col], i) => {
      const x = ox - W / 2 + gw * (i + 0.5), ns = byG(gk);
      svg += `<text x="${x}" y="${y0}" text-anchor="middle" font-size="11" font-weight="700" fill="${col}">${label}</text>`;
      (ns.length ? ns : [{ id: 'none_' + gk, label: '—', on: false }]).slice(0, 10).forEach((n, j) => { svg += node(n, x, y0 + 22 + j * 32, col); });
    });
    const Hh = y0 + 22 + Math.max(6, ...groups.map(([gk]) => Math.min(10, byG(gk).length))) * 32;
    B.innerHTML = `<div class="muted" style="font-size:12px;margin-bottom:4px">Gold = reached in this timeline · Blue = discovered in a past timeline (kept through Chrono Regression) · 🔒 = undiscovered. Green arcs = heroines who accept each other · red dashed = jealousy. Hover/tap a node for its hint.</div>
      <div style="overflow:auto;max-height:70vh"><svg viewBox="0 0 ${ox * 2 + (cols - 1) * W} ${Hh}" style="min-width:820px;width:100%">${links}${svg}</svg></div>`;
  }
  log(B) {
    const F = this.F, E = F.meta.episodes.slice().reverse();
    B.innerHTML = `<div class="muted" style="font-size:12px;margin-bottom:6px">Every milestone, betrayal and boss battle becomes an episode of <b>${F.fmt('"{hero}: Chronicles of Another World"')}</b>.</div>` +
      (E.length ? E.map((e) => `<div class="card" style="margin-bottom:6px"><div class="t">📺 EP ${String(e.n).padStart(2, '0')} · <span style="color:#ff9ad0">${F.fmt(e.title)}</span></div><div class="s">〈${e.arc}〉 · Loop ${e.loop} · Lv ${e.lv}${e.desc ? `<br>${F.fmt(e.desc)}` : ''}</div></div>`).join('') : '<div class="muted">No episodes yet.</div>');
  }
  end(B) {
    const F = this.F, g = this.game, M = F.meta, can = F.canConclude();
    const A = Object.values(M.anchors).sort((a, b) => a.at - b.at);
    const show = this.lastEnding;
    B.innerHTML = `<div class="h2">🎬 Conclude the Chronicle</div>
      <div class="muted" style="font-size:12px">Composite epilogue: your title, the 5 Kingdoms and the fate of all 8 heroines + Celestia. Available after a major route (Demon King, Dragon Lord, Four Gods, Celestia), a romance pledge at Lv 20+, or losing a heroine.</div>
      <button class="btn gold" data-conclude ${can ? '' : 'disabled'} style="margin:6px 0">${can ? '🎬 Write the Epilogue (reach an ending)' : '🔒 No ending reached yet'}</button>
      ${show ? `<div class="card" style="border-color:#ffd36a"><div class="t" style="color:#ffd36a">✦ ${show.name}, ${show.title} ✦</div><div class="s">💍 ${show.romance}${show.ruined ? ' · ☄ The world was destroyed.' : ''}</div>
        <div class="s"><b>The Five Kingdoms</b><br>${show.kingdoms.map(([k, t]) => `• <b>${k}</b> ${t}`).join('<br>')}</div>
        <div class="s"><b>The Heroines</b><br>${show.heroines.map(([k, t]) => `${HEROINES[k].icon} <b style="color:${HEROINES[k].color}">${HEROINES[k].name}</b> ${t}`).join('<br>')}</div></div>` : ''}
      <div class="h2" style="margin-top:10px">⏳ Chrono Regression · Return to the Past</div>
      <div class="muted" style="font-size:12px">Celestia can return you to a timeline anchor after an ending. Level, items and every Tree of Fates discovery are kept; heroines' hearts reset.</div>
      <div class="row" style="margin-top:6px">${A.map((a) => `<button class="btn small" data-reg="${a.id}" ${M.endings.length || g.state.creative ? '' : 'disabled'}>⏳ ${a.label}</button>`).join('') || '<span class="muted">No anchors yet.</span>'}</div>
      <div class="h2" style="margin-top:10px">🏆 Endings Reached</div>
      <div class="s">${M.endings.map((e) => `• Loop ${e.loop}: <b>${e.title}</b> — ${e.romance}`).join('<br>') || '<span class="muted">None yet.</span>'}</div>`;
    this.on('[data-conclude]', 'click', () => { this.lastEnding = F.conclude(); this.render(); });
    this.on('[data-reg]', 'click', (n) => F.regress(n.dataset.reg));
  }
}
