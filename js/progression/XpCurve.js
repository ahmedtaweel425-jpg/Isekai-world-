import { bus } from '../core/EventBus.js';

// ================================================================================================
// Task 6.1 — Leveling & XP curve, Lv 1 → 1000.
// Everything is measured in "kill-equivalents" (KE): the XP of one standard monster (base 30 XP,
// e.g. an Orc) of a given level. A monster of level L is worth unit(L) = 24 + 6·L XP, exactly what
// Enemy.js already pays for an Orc-class monster, so monster XP itself is unchanged.
//   • A level needs  unit(L) × KPL(L)  XP, KPL = min(4 + 0.6·L, 10 + 0.11·L) standard kills per level:
//     ~5 at Lv 1, 10 at Lv 10, 21 at Lv 100, 63 at Lv 480, 120 at Lv 999 (old curve: 4 / 27 / 102 / 213 / 297).
//     Lv 1 → 1000 totals ≈ 65,000 KE (old curve ≈ 244,000 KE at-level, ≈ 310,000–434,000 real kills).
//   • Monsters above you pay up to +40%; monsters far below you (under ~50% of your level) pay
//     progressively less, down to 20% — farming trivial enemies is never efficient.
//   • Bosses pay by rank, dungeons pay a clear bonus per floor, quests and exploration scale with level.
// Saves keep their level and current XP; only the size of future levels changes.
// ================================================================================================
export const xpUnit = (L) => 24 + 6 * Math.max(1, L);
export const killsPerLevel = (L) => Math.min(4 + 0.6 * L, 10 + 0.11 * L);
export const xpNeed = (L) => Math.round(xpUnit(L) * killsPerLevel(Math.max(1, L)));
export function levelMul(mobL, plL) {
  if (mobL >= plL) return 1 + Math.min(0.4, 0.04 * (mobL - plL));
  if (plL < 20) return 1;
  const r = mobL / plL; return Math.max(0.2, Math.min(1, (r - 0.2) / 0.3));
}
// boss XP by rank (Ferocious → Eternal), in KE of the boss's level: every victory / first-victory bonus
export const BOSS_KE = [12, 20, 32, 50, 75, 110];
export const FIRST_KE = [20, 35, 60, 100, 150, 220];
export const DUNGEON_KE_PER_FLOOR = 15;       // clear bonus (×2 on the first clear of that dungeon)
export const GUILD_KE = 25, TOME_KE = 2, TOME_MAIN_KE = 20, FOG_KE_PER_PCT = 10;
export const SRC_NAME = { kill: '⚔ Monsters', boss: '👑 Bosses', dungeon: '⛩ Dungeons', quest: '📜 Quests', explore: '🧭 Exploration', event: '🎪 Events', other: '✦ Other' };

export class XpSystem {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    exp.d.xpx = exp.d.xpx || { src: {}, fog: null };
    this.d = exp.d.xpx; this.t = 0;
    const G = game.guild, dc = G.onDungeonCleared.bind(G);
    G.onDungeonCleared = (id) => { this.dungeonBonus(id); dc(id); };
  }
  // outermost addXp wrapper: (v, src) — inner layers ignore the source; we only keep a breakdown
  wrap() {
    const pl = this.game.player, inner = pl.addXp.bind(pl);
    pl.addXp = (v, src = 'other') => {
      const n = Math.max(0, Math.round(+v || 0)); if (!n) return;
      if (pl.level < 1000) { const S = this.d.src; S[src] = (S[src] || 0) + n; }
      inner(n);
    };
  }
  grant(ke, L, src) { const v = Math.round(xpUnit(L) * ke); this.game.player.addXp(v, src); return v; }
  dungeonBonus(id) {
    const g = this.game, D = g.dungeon?.active; if (!D) return;
    const first = (g.state.dungeons?.cleared?.[id] || 0) <= 1;   // the clear was just counted
    const ke = DUNGEON_KE_PER_FLOOR * (D.floors || 1) * (first && id !== 'redgate' ? 2 : 1) * levelMul(D.level, g.player.level);
    const v = this.grant(ke, D.level, 'dungeon');
    bus.emit('toast', { text: `⛩ Dungeon cleared: +${v.toLocaleString()} XP${first && id !== 'redgate' ? ' (first clear ×2)' : ''}`, cls: 'levelup' });
  }
  update(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = 2;
    const F = this.exp.rules?.fog; if (!F || !F.count) return;
    const tenth = Math.floor(F.count / (140 * 140) * 1000);            // 0.1 % steps of the explored map
    if (this.d.fog == null || this.d.fog > tenth) { this.d.fog = tenth; return; }   // first run: no retroactive dump
    if (tenth > this.d.fog) { const n = tenth - this.d.fog; this.d.fog = tenth; this.grant(n * FOG_KE_PER_PCT / 10, this.game.player.level, 'explore'); }
  }
}
