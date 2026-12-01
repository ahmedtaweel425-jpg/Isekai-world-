import { bus } from '../core/EventBus.js';
import { CLASSES } from '../character/CharacterData.js';
import { ELEMENTS } from '../skills/Elements.js';
import { fusionName } from '../character/ClassSystem.js';
import { TIER_LV, TIER_MUL, TIER_NAMES, TIER_LABEL } from './EvolutionData.js';

// ================================================================================================
// Expansion Update 8 · 6-tier evolution runtime: stat multipliers, tier passives, the Mythic
// "Sovereign Resonance" nova, the Transcendent "Godhood" (lethal-blow save, regen, damage) and a
// permanent divine aura. Tier = unlocked trials in locked Story worlds, else level thresholds.
// ================================================================================================
export class Evolution6 {
  constructor(game, exp) {
    this.game = game; this.exp = exp; this.U = exp.unlocks; this.hits = 0; this.saveCd = 0; this.t = 0;
    const g = game, pl = g.player, C = exp.classes;
    if (C) C.title = () => { const base = TIER_NAMES[C.cls]?.[this.tier()] || CLASSES[C.cls]?.name; return C.d.fusion ? `${base} · ${fusionName(C.cls, C.d.fusion)}` : base; };
    const rc = pl.recalc.bind(pl);
    pl.recalc = (fill) => {
      rc(fill);
      const t = this.tier(), m = TIER_MUL[t], P = pl.passive, el = pl.cls?.element;
      pl.maxHp = Math.round(pl.maxHp * m); pl.maxMp = Math.round(pl.maxMp * m); pl.atk *= m * (t >= 5 ? 1.25 : 1); pl.def *= m;
      if (t >= 1) P.crit = (P.crit || 0) + 0.08;
      if (t >= 2) { if (el) P.elem[el] = (P.elem[el] || 0) + 0.15; P.cdr = Math.min(0.6, (P.cdr || 0) + 0.1); }
      if (t >= 3) { P.lifesteal = (P.lifesteal || 0) + 0.08; P.defMul = Math.min(0.7, (P.defMul || 0) + 0.15); }
      if (t >= 5) P.hpRegen = (P.hpRegen || 0) + 0.02;
      if (fill) { pl.hp = pl.maxHp; pl.mp = pl.maxMp; }
    };
    // Mythic Sovereign: every 12th hit releases a free nova
    const W = g.world, dmg = W.damage.bind(W);
    W.damage = (target, amount, o = {}) => {
      const r = dmg(target, amount, o);
      if (o.source === pl && target.team === 'enemy' && !o.resonance && this.tier() >= 4 && ++this.hits % 12 === 0) this.nova(target);
      return r;
    };
    // Transcendent: survive a lethal blow once every 90 s
    const death = exp.onPlayerDeath.bind(exp);
    exp.onPlayerDeath = (p) => {
      if (this.tier() >= 5 && this.saveCd <= 0) { this.saveCd = 90; p.hp = p.maxHp * 0.5; p.invuln = 3; g.fx.pillar(p.pos, 0xffffff, 3, 60, 1.5); exp.banner('✦ TRANSCENDENCE ✦', 'A GOD DOES NOT FALL SO EASILY', '#ffffff'); return true; }
      return death(p);
    };
    this.U.onEvolve = (cls, tier) => { pl.recalc(false); g.fx.pillar(pl.pos, tier === 5 ? 0xffffff : 0xffd36a, 3, 80, 2); g.rig.addShake(0.4); bus.emit('toast', { text: `⚔ ${TIER_LABEL[tier]} tier: ×${TIER_MUL[tier]} stats — check ⚔ Classes in the Quest Tome (J).`, cls: 'levelup' }); };
    pl.recalc(false);
  }
  tier(cls = this.exp.classes?.cls) {
    if (this.U.locked) return this.U.d.evo[cls] || 0;
    const L = this.game.player.level; return TIER_LV.filter((v) => L >= v).length - 1;
  }
  nova(t) {
    const g = this.game, pl = g.player, el = pl.cls?.element || 'holy', c = ELEMENTS[el]?.color || 0xffd36a;
    for (const e of g.world.hostilesOf('player')) if (e.pos.distanceTo(t.pos) < 7) g.world.damage(e, pl.atk * 3, { source: pl, element: el, resonance: true, knockDir: e.pos.clone().sub(t.pos).setY(0.5).normalize(), knock: 8 });
    g.fx.ring(t.pos, c, 7, 0.5); g.fx.flash(t.pos.clone().setY(t.pos.y + 1), c, 4, 0.25);
  }
  update(dt) {
    this.saveCd -= dt;
    const g = this.game, pl = g.player, t = this.tier();
    if (t < 3 || g.mode !== 'play' || !pl.alive) return;
    this.t -= dt; if (this.t > 0) return; this.t = t >= 5 ? 0.12 : 0.3;
    // Grandmaster+ aura upgrade; Transcendent: permanent golden halo of light
    const a = performance.now() / 400, r = 1.1;
    g.particles.burst({ pos: pl.pos.clone().set(pl.pos.x + Math.cos(a) * r, pl.pos.y + 1 + Math.sin(a * 1.7) * 0.6, pl.pos.z + Math.sin(a) * r), count: t >= 5 ? 2 : 1, color: t >= 5 ? 0xffffff : 0xffd36a, color2: 0xffd36a, speed: 0.4, up: 1, life: 0.7, size: t >= 5 ? 0.55 : 0.4, shape: 1 });
  }
}
