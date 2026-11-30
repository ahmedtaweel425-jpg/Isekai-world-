import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { straitMask } from './Geography.js';
import { ELEMENTS } from '../skills/Elements.js';

// ================================================================================================
// Anime combat feel:
//   • Beam & Skill Clash — a player beam/volley meeting a boss's spell triggers a shockwave clash
//     with hitstop and a button-mash struggle; win to blast the boss, lose and eat the blast.
//   • Boss shield gauges — world bosses and mini-bosses raise destructible shields on every phase;
//     breaking one staggers the boss and opens a damage window.
//   • Siege safety — legion battles started inside a city deploy to the nearest open War Plains.
// ================================================================================================
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const CLASH_FORMS = new Set(['beam', 'barrage', 'chain', 'meteor', 'arc']);

export class CombatFeel {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    this.lastPlayer = null; this.lastBoss = null; this.cd = 0; this.clash = null;
    this.buildClashUI();
    const C = game.caster, cast = C.cast.bind(C);
    C.cast = (skill, caster, o = {}) => {
      const form = String(skill.id).split(':')[1], now = game.elapsed;
      if (caster === game.player && (CLASH_FORMS.has(form) || skill.unique)) { this.lastPlayer = { t: now, skill }; if (this.lastBoss && now - this.lastBoss.t < 1.4) { this.startClash(this.lastBoss.boss, skill); return; } }
      if (caster?.isBoss && caster.team === 'enemy' && caster.pos.distanceTo(game.player.pos) < 45) {
        if (this.clash) return;                                   // the boss is locked in the clash
        this.lastBoss = { t: now, boss: caster };
        if (this.lastPlayer && now - this.lastPlayer.t < 1.4) { this.startClash(caster, this.lastPlayer.skill); return; }
      }
      return cast(skill, caster, o);
    };
    // shields on every boss phase
    const BD = game.bosses, np = BD.nextPhase.bind(BD);
    BD.nextPhase = (e) => { np(e); this.raiseShield(e, 0.12 + e.phase * 0.03); };
    bus.on('bossIntro', () => {});
    this.shieldBar();
    // siege safety
    const L = exp.legion, start = L.start.bind(L);
    L.start = (opts = {}) => { if (!L.active && this.inSettlement()) this.deployToPlains(); start(opts); };
  }
  // ---------------------------------------------------------------------------------------------
  buildClashUI() {
    const el = document.createElement('div'); el.className = 'clash-ui hidden';
    el.innerHTML = '<div class="cl-title">⚡ SKILL CLASH! ⚡</div><div class="cl-track"><i class="cl-p"></i></div><button class="btn gold cl-btn">TAP! TAP! TAP!</button><div class="cl-hint">Tap the button / mash SPACE or ATK to overpower the blast</div>';
    document.getElementById('ui-root').appendChild(el);
    const push = (e) => { e?.preventDefault?.(); e?.stopPropagation?.(); if (this.clash) this.clash.p = Math.min(100, this.clash.p + 7.5); };
    el.querySelector('.cl-btn').addEventListener('touchstart', push, { passive: false });
    el.querySelector('.cl-btn').addEventListener('mousedown', push);
    window.addEventListener('keydown', (e) => { if (this.clash && (e.code === 'Space' || e.code === 'KeyF')) push(e); });
    this.cui = el;
  }
  startClash(boss, skill) {
    if (this.clash || this.cd > 0 || !boss?.alive) return;
    const g = this.game, pl = g.player;
    this.cd = 22;
    const a = pl.pos.clone().setY(pl.pos.y + 1.3), b = boss.pos.clone().setY(boss.pos.y + boss.height * 0.5);
    const mid = a.clone().lerp(b, 0.5);
    const beam = (from, to, color) => { const len = from.distanceTo(to); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, len, 10, 1, true).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.position.copy(from).lerp(to, 0.5); m.lookAt(to); g.renderer.scene.add(m); return m; };
    const pc = ELEMENTS[skill.element]?.color ?? 0x9ae8ff;
    this.clash = { boss, skill, p: 50, t: 3.2, a, b, mid, beams: [beam(a, mid, pc), beam(b, mid, 0xff3050)], ring: 0 };
    g.fx.hitStop(0.28, 0.02); g.fx.slowMo(0.45, 3.2); g.rig.addShake(0.5); g.rig.kickFov?.(10);
    g.audio?.play('domain', { element: 'chaos', dur: 2 });
    this.cui.querySelector('.cl-title').textContent = `⚡ ${skill.name || 'CLASH'} vs ${boss.name} ⚡`;
    this.cui.classList.remove('hidden');
  }
  updateClash(dt) {
    const C = this.clash, g = this.game; if (!C) return;
    if (C.p >= 100) { this.endClash(true); return; }   // fully overpowered
    if (!C.boss.alive || C.boss.removeMe) { this.endClash(true); return; }
    C.t -= dt; C.p -= dt * 16 * (1 + (C.boss.phase || 1) * 0.15);        // the boss pushes back
    const k = Math.max(0.05, Math.min(0.95, C.p / 100));
    const contact = C.a.clone().lerp(C.b, k);
    const place = (m, from, to) => { const len = Math.max(0.1, from.distanceTo(to)); m.scale.set(1, 1, len / m.geometry.parameters.height); m.position.copy(from).lerp(to, 0.5); m.lookAt(to); };
    place(C.beams[0], C.a, contact); place(C.beams[1], C.b, contact);
    C.ring -= dt; if (C.ring <= 0) { C.ring = 0.18; g.fx.ring(contact.clone().setY(contact.y - 1), 0xffffff, 4, 0.3); g.particles.burst({ pos: contact, count: 14, color: 0xffffff, color2: 0xffd36a, speed: 10, life: 0.35, size: 0.6 }); g.rig.addShake(0.08); }
    this.cui.querySelector('.cl-p').style.width = C.p + '%';
    if (C.p >= 100 || C.p <= 0 || C.t <= 0) this.endClash(C.p >= 50);
  }
  endClash(win) {
    const C = this.clash, g = this.game, pl = g.player; if (!C) return;
    this.clash = null; this.cui.classList.add('hidden');
    for (const m of C.beams) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); }
    g.fx.hitStop(0.2, 0.02); g.rig.addShake(0.6);
    if (win && C.boss.alive) {
      const dmg = pl.atk * 22 * (this.exp.classes?.spellPower() || 1);
      C.boss.shield = 0;
      g.world.damage(C.boss, dmg, { source: pl, element: C.skill.element || 'holy', color: '#ffd36a' });
      g.fx.pillar(C.boss.pos, 0xffd36a, 4, 50, 1); g.particles.burst({ pos: C.b, count: 60, color: 0xffd36a, color2: 0xffffff, speed: 16, up: 6, life: 0.8, size: 0.8 });
      this.stagger(C.boss, 2.5);
      g.expansion?.banner('💥 CLASH WON!', 'YOUR BLAST OVERPOWERS THE BOSS', '#ffd36a');
    } else {
      g.world.damage(pl, pl.maxHp * 0.22, { element: 'chaos' });
      g.particles.burst({ pos: C.a, count: 40, color: 0xff3050, color2: 0x200008, speed: 12, life: 0.6, size: 0.7 });
      g.expansion?.banner('💢 CLASH LOST', 'THE BOSS\'S MAGIC BREAKS THROUGH', '#ff6070');
    }
  }
  stagger(e, s) { e.localTime = 0.05; e.staggered = true; setTimeout(() => { e.localTime = 1; e.staggered = false; }, s * 1000); }
  // ---------------------------------------------------------------------------------------------
  raiseShield(e, frac) {
    if (!e.alive) return;
    e.shield = Math.round(e.maxHp * frac); e.shieldMax = e.shield; e.shieldWas = true;
    this.game.fx.ring(e.pos, 0x9ae8ff, 10, 0.8);
    bus.emit('toast', { text: `🛡 ${e.name} raises a mana shield! Break it to stagger them.`, color: '#9ae8ff' });
  }
  shieldBar() {
    const el = document.createElement('div'); el.className = 'boss-shield hidden'; el.innerHTML = '<span>🛡 SHIELD</span><div><i></i></div>';
    document.getElementById('ui-root').appendChild(el); this.sbar = el;
  }
  updateShields() {
    const g = this.game, pl = g.player;
    let shown = null;
    for (const e of g.world.hostilesOf('player')) {
      if (!e.shieldMax) continue;
      if (e.shieldWas && e.shield <= 0 && e.alive) {
        e.shieldWas = false; e.shieldMax = 0;
        g.fx.hitStop(0.15, 0.02); g.rig.addShake(0.45); g.fx.ring(e.pos, 0xffffff, 12, 0.6);
        g.particles.burst({ pos: e.pos.clone().setY(e.pos.y + e.height * 0.6), count: 50, color: 0x9ae8ff, color2: 0xffffff, speed: 14, life: 0.7, size: 0.7 });
        this.stagger(e, 3); e.vulnMul = 1.5; setTimeout(() => { e.vulnMul = 1; }, 6000);
        g.expansion?.banner('💠 SHIELD BROKEN!', `${e.name.toUpperCase()} IS STAGGERED · +50% DAMAGE TAKEN`, '#9ae8ff');
      } else if (e.shield > 0 && e.pos.distanceToSquared(pl.pos) < 80 * 80) shown = e;
    }
    // enraged world bosses also gain a shield once as their final form begins
    this.sbar.classList.toggle('hidden', !shown);
    if (shown) this.sbar.querySelector('i').style.width = (shown.shield / shown.shieldMax * 100) + '%';
  }
  // ---------------------------------------------------------------------------------------------
  inSettlement() {
    const g = this.game, p = g.player.pos;
    if (g.kingdom?.inDomain?.(p.x, p.z)) return true;
    for (const P of this.exp.cities?.plans || []) if (Math.hypot(p.x - P.x, p.z - P.z) < P.r1 + 45) return true;
    for (const T of this.exp.residents?.towns || []) if (Math.hypot(p.x - T.x, p.z - T.z) < 90) return true;
    return false;
  }
  deployToPlains() {
    const g = this.game, pl = g.player, T = g.terrain, placed = g.builder.placed;
    let best = null;
    for (let r = 160; r <= 520 && !best; r += 30) for (let a = 0; a < Math.PI * 2 && !best; a += Math.PI / 12) {
      const x = pl.pos.x + Math.cos(a) * r, z = pl.pos.z + Math.sin(a) * r, h = T.getHeight(x, z);
      if (h < 2 || straitMask(x, z) > 0.01) continue;
      let flat = true; for (const [ox, oz] of [[30, 0], [-30, 0], [0, 30], [0, -30], [0, 60]]) if (Math.abs(T.getHeight(x + ox, z + oz) - h) > 6 || T.getHeight(x + ox, z + oz) < 1.5) flat = false;
      if (!flat) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < 75)) continue;
      const save = pl.pos.clone(); pl.pos.set(x, h, z); const bad = this.inSettlement(); pl.pos.copy(save);
      if (!bad) best = V3(x, h, z);
    }
    if (!best) return;
    pl.pos.copy(best); pl.facing = Math.atan2(-best.x, -best.z); g.rig.snapBehind(pl.facing);
    g.party?.teleportAll?.(best);
    bus.emit('toast', { text: '🏕 Too many civilians here — the legions deploy to the open War Plains outside the walls.', cls: 'levelup' });
  }
  update(dt) {
    this.cd -= dt;
    this.updateClash(dt);
    this.updateShields();
  }
}
