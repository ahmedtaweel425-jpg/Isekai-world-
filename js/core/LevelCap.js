import * as THREE from 'three';
import { bus } from './EventBus.js';

// ================================================================================================
// Expansion Update 4.5 — Level 1000 world cap, level-1000 stat scaling and the 50% Boss Level Gate.
//   • Nobody in history has reached Lv 1000: XP stops there.
//   • Every level-up adds HP / ATK / DEF / MP / Speed on a rising curve (shown in a level-up toast).
//   • Apex bosses keep their true lore levels: Demon King Lv 820, Dragon Lord Lv 960.
//   • Bosses and mini-bosses below Lv 100 can be fought at any time. From Lv 100 up, a boss stays
//     sealed until the hero reaches at least 50% of its level (Lv 820 → 410, Lv 960 → 480).
// Hooks: state.xpToNext, player.addXp, player.recalc, spawner.spawnEnemy, bosses.spawnWorldBoss.
// ================================================================================================
export const MAX_LEVEL = 1000;
export const LORE_LEVELS = { wb_demonlord: 820, fate_dragonlord: 960 };
export const LORE_HP = 1.6;                                   // HP multiplier for lore-level apex bosses
export const reqFor = (lv) => (lv < 100 ? 1 : Math.ceil(lv / 2));
export const gateText = (name, lv, pl) => `🔒 ${name} is Lv ${lv}. Bosses of Lv 100+ are sealed until you reach 50% of their level: <b>Lv ${reqFor(lv)}</b> required (you are Lv ${pl}).`;

export class LevelSystem {
  constructor(game, exp) {
    this.game = game; this.exp = exp;
    this.seals = new Map(); this.promptT = 0; this.t = 0;
    const g = game, st = g.state, pl = g.player;
    // 1. hard cap
    const xpn = st.xpToNext.bind(st);
    st.xpToNext = (level = st.progress.level) => (level >= MAX_LEVEL ? Infinity : xpn(level));
    if (st.progress.level > MAX_LEVEL) st.progress.level = MAX_LEVEL;
    // 2. level-up stat report + cap episode
    const add = pl.addXp.bind(pl);
    pl.addXp = (v) => {
      if (st.progress.level >= MAX_LEVEL) { st.progress.xp = 0; return; }
      const L0 = st.progress.level, b = this.snap();
      add(v);
      if (st.progress.level > L0) {
        const a = this.snap(), f = (k, n) => `${n} +${Math.round(a[k] - b[k])}`;
        bus.emit('toast', { text: `📈 Lv ${L0} → ${st.progress.level}: ${f('hp', 'HP')} · ${f('atk', 'ATK')} · ${f('def', 'DEF')} · ${f('mp', 'MP')} · SPD +${((a.spd / b.spd - 1) * 100).toFixed(1)}%`, color: '#ffd36a' });
        if (st.progress.level >= MAX_LEVEL) { st.progress.xp = 0; exp.banner('✦ LEVEL 1000 ✦', 'THE UNREACHABLE LEGEND — NO ONE IN HISTORY HAS STOOD HERE', '#ffd36a'); exp.fates?.ep('Level 1000: The Legend No One Reached', 'Adventure Arc'); }
      }
    };
    // 3. stat curve on top of the base formulas (applied after every other system)
    const rc = pl.recalc.bind(pl);
    pl.recalc = (fill) => {
      const hf = pl.maxHp ? pl.hp / pl.maxHp : 1, mf = pl.maxMp ? pl.mp / pl.maxMp : 1;
      rc(fill);
      const L = Math.min(MAX_LEVEL, pl.level);
      pl.maxHp = Math.round(pl.maxHp + L * 10 + 0.02 * L * L);
      pl.maxMp = Math.round(pl.maxMp + L * 4 + 0.006 * L * L);
      pl.atk *= 1 + L * 0.006;
      pl.def += L * 0.8 + 0.0008 * L * L;
      pl.speed *= 1 + Math.min(0.35, L * 0.00035);
      if (fill) { pl.hp = pl.maxHp; pl.mp = pl.maxMp; } else { pl.hp = Math.min(pl.maxHp, Math.round(pl.maxHp * hf)); pl.mp = pl.maxMp * mf; }
    };
    pl.recalc(false);
    // 4. lore levels + 50% gate on every boss / mini-boss spawn (dungeons are gated at their entrance)
    const sp = g.spawner, spawn = sp.spawnEnemy.bind(sp);
    sp.spawnEnemy = (type, pos, level, opts = {}) => {
      const def = opts.worldBoss || opts.elite;
      if (def && LORE_LEVELS[def.id]) { level = LORE_LEVELS[def.id]; if (opts.worldBoss) opts = { ...opts, worldBoss: { ...def, hp: LORE_HP } }; }
      if ((def || opts.boss) && !g.dungeon.active && this.locked(level ?? 1)) { this.prompt(def?.name || type, level); return null; }
      return spawn(type, pos, level, opts);
    };
    // the Demon King spawns at Lv 820 in Netheris: show his seal instead of a boss when under-levelled
    const B = g.bosses;
    for (const w of B.worlds) if (LORE_LEVELS[w.id]) this.buildSeal(w);
  }
  snap() { const p = this.game.player; return { hp: p.maxHp, atk: p.atk, def: p.def, mp: p.maxMp, spd: p.speed || 1 }; }
  locked(lv) { return !this.game.state.creative && lv >= 100 && this.game.player.level < reqFor(lv); }
  prompt(name, lv) {
    if (this.promptT > 0) return; this.promptT = 10;
    const pl = this.game.player.level;
    this.exp.banner(`🔒 SEALED · ${String(name).split(',')[0].toUpperCase()} · LV ${lv}`, `REQUIRES LV ${reqFor(lv)} (50% OF ITS LEVEL) · YOU ARE LV ${pl}`, '#ff6080');
    bus.emit('toast', { text: gateText(String(name).split(',')[0], lv, pl).replace(/<\/?b>/g, ''), color: '#ff8090' });
  }
  buildSeal(w) {
    const g = this.game, y = g.world.getHeight(w.x, w.z);
    const grp = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(9, 0.35, 6, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3060, transparent: true, opacity: 0.8 }));
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.5, 40, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xff3060, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    pil.position.y = 20; ring.position.y = 0.4; grp.add(ring, pil); grp.position.set(w.x, y, w.z);
    g.renderer.scene.add(grp); this.seals.set(w.id, { grp, w });
  }
  update(dt) {
    this.promptT -= dt; this.t -= dt; if (this.t > 0) return; this.t = 1;
    const g = this.game, p = g.player.pos;
    for (const { grp, w } of this.seals.values()) {
      const lv = LORE_LEVELS[w.id], lock = this.locked(lv), d = Math.hypot(p.x - w.x, p.z - w.z);
      grp.visible = lock && d < 260 && !g.dungeon.active;
      if (lock && d < 120) this.prompt(w.name, lv);
    }
  }
}
